"use strict";
const fs = require("node:fs");
const path = require("node:path");

class ReadingAlerts {
  constructor(directory) {
    this.file=path.join(directory,"reading-alerts.json");
    try {
      const data=JSON.parse(fs.readFileSync(this.file,"utf8"));
      this.low=new Set(data.low);
      this.samples=data.samples||{};
      this.history=data.history.filter(item=>["low","recovered","balance"].includes(item.kind));
    } catch {
      this.low=new Set();
      this.samples={};
      this.history=[];
    }
    this.pending=new Set();
  }

  async send(event,owner,notify){
    let ok=false;
    try{ok=await notify(event);}catch{ /* retry on the next qualifying sample */ }
    this.history.unshift({owner,kind:event.type,unit:event.unit,status:ok?"delivered":"failed",
      lastAttemptAt:new Date().toISOString(),attemptCount:1});
    this.history.length=Math.min(this.history.length,50);
    return ok;
  }

  async check(rows,prefs,owner,notify){
    for(const row of rows){
      const balance=row.id==="deepseek";
      if(!balance&&(row.id!=="codex"||!owner))continue;
      const scope=balance?"balance":owner;
      if(this.pending.has(scope))continue;
      this.pending.add(scope);
      try{
        if(balance){
          for(const item of row.items){
            const limit=prefs.balanceLimits[item.unit],value=Number(item.value);
            if(!Number.isFinite(limit)||!Number.isFinite(value))continue;
            const key=["balance",item.unit,limit].join("/");
            if(value>limit)this.low.delete(key);
            else if(!this.low.has(key)&&await this.send({type:"balance",unit:item.unit,value:item.value},null,notify))this.low.add(key);
          }
        }else await this.checkQuota(row,prefs,owner,notify);
        this.save();
      }finally{this.pending.delete(scope);}
    }
  }

  async checkQuota(row,prefs,owner,notify){
    const at=row.at?new Date(row.at).getTime():null;
    const limit=prefs.lowPercent;
    const state=this.samples[owner]||={windows:{}};
    if(at&&state.at>=at)return;
    const valid=row.items.filter(i=>Number.isFinite(i.ratio)&&i.ratio>=0&&i.ratio<=1);
    if(!valid.length)return;
    state.at=at;
    const readings=new Map();
    for(const item of valid){
      const key=item.windowID||item.unit;
      readings.set(key,item);
      const prev=state.windows[key],cycle=item.resetAt??null;
      const sameCycle=prev&&(cycle===prev.cycle||cycle&&prev.cycle&&Math.abs(Date.parse(cycle)-Date.parse(prev.cycle))<=5000);
      const value=item.ratio*100;
      const baseline=!sameCycle||prev.limit!==limit||(!cycle&&prev.value<=limit&&value>limit);
      const next={cycle,limit,value,sent:!baseline&&prev.sent};
      if(!baseline&&limit>0&&!prev.sent&&value<=limit&&(prev.value>limit||prev.pending)){
        next.sent=await this.send({type:"low",unit:item.unit,value:item.value},owner,notify);
        next.pending=!next.sent;
      }
      state.windows[key]=next;
    }
    if(prefs.recovery===false){state.baseline=null;return;}
    if(valid.length!==row.items.length)return;
    const old=Object.entries(state.baseline||{});
    if(old.every(([id])=>readings.has(id))){
      const increased=old.find(([id,n])=>readings.get(id).ratio>n+1e-6);
      if(increased){
        const item=readings.get(increased[0]);
        if(!await this.send({type:"recovered",unit:item.unit,value:item.value,ratio:item.ratio},owner,notify))return;
      }
    }
    state.baseline=valid.some(i=>i.ratio<1)?Object.fromEntries([...readings].map(([key,i])=>[key,i.ratio])):null;
  }

  clearBalance(){
    this.low.clear();
    this.history=this.history.filter(r=>r.kind!=="balance");
    this.save();
  }

  save(){
    try {fs.writeFileSync(this.file,JSON.stringify({samples:this.samples,low:[...this.low],history:this.history}));}
    catch { /* Keep session state if the local store is unavailable. */ }
  }
}
module.exports={ReadingAlerts};
