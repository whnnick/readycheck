"use strict";

const capsuleModel = (() => {
  const names = {codex:"Codex", claude:"Claude Code", muse:"Muse", deepseek:"DeepSeek",tripo:"Tripo Studio"};
  function deepSeek(payload, at = Date.now()) {
    const balances = payload.balance_infos.map(item => {
      if (!["CNY","USD"].includes(item.currency) ||
          !/^-?\d+(\.\d+)?$/.test(item.total_balance) || !Number.isFinite(Number(item.total_balance))) throw Error("balance");
      return {unit:item.currency, total:Number(item.total_balance), value:Number(item.total_balance).toFixed(2),
        granted:item.granted_balance, paid:item.topped_up_balance};
    });
    if (!balances.length) throw Error("balance");
    return {connected:true, at, balances};
  }

  function muse(sub, at = Date.now()) {
    const {percentUsed, resetsAt} = sub.usage;
    if (!Number.isFinite(percentUsed) || percentUsed < 0 || percentUsed > 100) throw Error("usage");
    return {connected:true, at, plan:sub.tier?.name, windows:[
      {unit:"7d", remainingRatio:(100-percentUsed)/100, resetAt:resetsAt ? resetsAt*1000 : null}
    ]};
  }

  function claude(limits, at) {
    const windows = [];
    for (const [key, unit] of [["five_hour","5h"],["seven_day","7d"]]) {
      const item = limits?.[key];
      if (Number.isFinite(item?.used_percentage) && item.used_percentage >= 0 && item.used_percentage <= 100 &&
          Number.isSafeInteger(item.resets_at) && item.resets_at*1000 > at) {
        windows.push({unit, remainingRatio:(100-item.used_percentage)/100, resetAt:item.resets_at*1000});
      }
    }
    return {connected:true, at, windows};
  }

  function rows(state, now = Date.now(), all = false) {
    const result = [];
    for (const [id,name] of Object.entries(names)) {
      const service = id === "codex" ? {...state.quota,connected:state.connected,at:state.lastRefreshAt} : state.services?.[id];
      if (!service?.connected || (!all && state.prefs.hiddenServices?.includes(id))) continue;
      const stale = service.at && now - new Date(service.at).getTime() >= 300000;
      const items = stale ? [] : service.balances || (service.windows || []).map(w => {
        const unit = w.unit !== "percent" && w.unit || w.labelKey?.match(/(5h|7d)$/)?.[0] || w.displayLabel || "—";
        const ratio = w.resetAt && new Date(w.resetAt).getTime() <= now ? null : w.remainingRatio;
        return {windowID:w.id,unit,ratio,value:Number.isFinite(ratio) ? Math.round(100*ratio)+"%" : "—",resetAt:w.resetAt};
      });
      const first = items.find(w=>w.unit===(id==="codex" ? state.prefs.codexPeriod : "5h") && w.value!=="—") || items.find(w=>w.value!=="—") || items[0];
      result.push({id,name,items,at:service.at,plan:service.plan,value:"—",unit:"—",...first});
    }
    return result;
  }

  function height(count) { return 30 + count*58; }
  function place(point,count,area,snap=false) {
    const right = area.x+area.width-48;
    let x = Math.max(area.x,Math.min(point.x,right));
    if (snap && x-area.x < 16) x=area.x;
    if (snap && right-x < 16) x=right;
    return {x,y:Math.max(area.y,Math.min(point.y,area.y+area.height-height(count)))};
  }
  function hourlyUsage(history,windowID,now=Date.now()){
    const start=now-3600000;
    const bins=Array(12).fill(null);
    let previous;
    for(const sample of history){
      const time=new Date(sample.recordedAt).getTime();
      if(!(time>=start && time<=now))continue;
      const value=sample.values.find(item=>item.windowID===windowID);
      if(!Number.isFinite(value?.remainingRatio)||value.remainingRatio<0||value.remainingRatio>1){
        previous=null;
        continue;
      }
      if(previous && time>previous.time && time-previous.time<=600000 && value.resetAt===previous.resetAt){
        const index=Math.min(11,Math.floor((time-start)/300000));
        bins[index]=(bins[index]??0)+Math.max(0,previous.ratio-value.remainingRatio);
      }
      previous={time,ratio:value.remainingRatio,resetAt:value.resetAt};
    }
    return bins;
  }
  return {rows,names,place,height,deepSeek,muse,claude,hourlyUsage};
})();
if (typeof module !== "undefined") module.exports = capsuleModel;
