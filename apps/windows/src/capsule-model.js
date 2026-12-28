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
      const explicit=id==="codex" && ["5h","7d"].includes(state.prefs.codexPeriod);
      const first=explicit ? items.find(w=>w.unit===state.prefs.codexPeriod)||{unit:state.prefs.codexPeriod} :
        id==="codex" ? items.find(w=>w.unit==="5h")||items.find(w=>w.unit==="7d") :
        items.find(w=>w.unit==="5h" && w.value!=="—") || items.find(w=>w.value!=="—") || items[0];
      result.push({id,name,items,at:service.at,plan:service.plan,value:"—",unit:"—",...first});
    }
    return result;
  }

  function desktopRows(state){
    const list=rows(state);
    if(state.prefs.widgetDisplayMode!=="solo"||!list.length)return list;
    return [list.find(item=>item.id===state.prefs.soloService)||list[0]];
  }
  function height(count) { return 30 + count*58; }
  function place(point,count,area,snap=false) {
    const right = area.x+area.width-48;
    let x = Math.max(area.x,Math.min(point.x,right));
    if (snap && x-area.x < 16) x=area.x;
    if (snap && right-x < 16) x=right;
    return {x,y:Math.max(area.y,Math.min(point.y,area.y+area.height-height(count)))};
  }
  function decrease(a,b,start,end,gap=600000){
    if(!(a.timestamp>=start && b.timestamp<=end && b.timestamp>a.timestamp && b.timestamp-a.timestamp<=gap) ||
       a.resetAt!==b.resetAt || (b.index!=null && b.index!==a.index+1) ||
       ![a.ratio,b.ratio].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return null;
    return Math.max(0,a.ratio-b.ratio);
  }
  function comparisons(buckets,now=Date.now()){
    const map=new Map();
    for(const {startDate,tokens} of buckets)
      map.set(startDate,map.has(startDate)||!Number.isSafeInteger(tokens)||tokens<0?null:tokens);
    function sum(offset,count){
      let total=0;
      for(let i=offset;i<offset+count;i++){
        const n=map.get(new Date(now-i*86400000).toISOString().slice(0,10));
        if(n==null||!Number.isSafeInteger(total+=n))return null;
      }
      return total;
    }
    return [[sum(0,1),sum(1,1)],[sum(1,7),sum(8,7)]];
  }
  function pace(state,now=Date.now()){
    const last=Date.parse(state.lastRefreshAt), threshold=state.prefs.lowPercent||10;
    const w=state.quota?.windows?.find(v=>v.labelKey?.endsWith(".5h"));
    const reset=Date.parse(w?.resetAt);
    if(state.status!=="available"||state.quota.allowed!==true||!(last<=now&&last>=now-120000&&reset>now&&reset<=now+18005000)
       || !Number.isFinite(w.remainingRatio))return null;
    if(w.remainingRatio*100<=threshold)return {threshold,minutes:0};
    const points=[];
    for(const s of [...state.quotaHistory].reverse()){
      const t=Date.parse(s.recordedAt), v=s.values.find(x=>x.windowID===w.id);
      if(t<Math.max(now-3600000,reset-18000000)||t>last||!Number.isFinite(v?.remainingRatio)||
         !(Math.abs(Date.parse(v.resetAt)-reset)<=5000))break;
      const next=points.at(-1);
      if(next ? next.t<=t||next.t-t>600000||next.r>v.remainingRatio :
        t!==last||Math.abs(v.remainingRatio-w.remainingRatio)>1e-6)break;
      points.push({t,r:v.remainingRatio});
    }
    if(points.length<7||last-points.at(-1).t<1800000)return null;
    const rate=(a,b)=>(b.r-a.r)*360000000/(a.t-b.t);
    const a=points[0],b=points[Math.floor(points.length/2)],c=points.at(-1);
    const x=rate(a,b),y=rate(b,c),speed=rate(a,c);
    if(speed<=1e-6||Math.max(x,y)>Math.max(1,3*Math.min(x,y)))return null;
    const minutes=(a.r*100-threshold)*60/speed;
    return {threshold,speed,minutes:Math.ceil(minutes),safe:minutes*60000>=reset-now};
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
      const point={timestamp:time,ratio:value.remainingRatio,resetAt:value.resetAt};
      const delta=previous && decrease(previous,point,start,now);
      if(delta!=null){
        const index=Math.min(11,Math.floor((time-start)/300000));
        bins[index]=(bins[index]??0)+delta;
      }
      previous=point;
    }
    return bins;
  }
  return {desktopRows,decrease,comparisons,pace,rows,names,place,height,deepSeek,muse,claude,hourlyUsage};
})();
if (typeof module !== "undefined") module.exports = capsuleModel;
