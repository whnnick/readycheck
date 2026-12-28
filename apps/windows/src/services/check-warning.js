"use strict";
const fs=require("node:fs");
const path=require("node:path");

// Warnings are scoped to the hashed account. Never persist an access token or credit ID.
class CheckWarning{
  constructor(directory){
    this.file=path.join(directory,"reset-checks.json");
    try{this.data=JSON.parse(fs.readFileSync(this.file,"utf8"));}catch{this.data={};}
  }
  history(owner){return this.data[owner]?.history||[];}
  save(){
    try{
      fs.writeFileSync(this.file+".tmp",JSON.stringify(this.data));
      fs.renameSync(this.file+".tmp",this.file);
    }catch{ /* in-memory history remains visible */ }
  }
  async observe(owner,status,deliver,withdraw,now=Date.now()){
    if(!owner)return;
    const info=this.data[owner]||={history:[]};
    const urgent=["verify","storage","pending"].includes(status);
    const reason=urgent?status:status==="unavailable"?"unavailable":null;
    if(info.issue!==reason){
      if(info.sent){
        withdraw(owner);
        const last=info.history.find(r=>r.status==="delivered");
        if(last)last.status="withdrawn";
      }
      Object.assign(info,{issue:reason,since:now,count:0,sent:false});
    }
    if(!reason||info.sent){this.save();return;}
    info.count++;
    if(urgent||info.count>=3&&now-info.since>=120000){
      info.sent=await deliver(reason);
      info.history.unshift({kind:"resetCheck",unit:reason,status:info.sent?"delivered":"failed",
        lastAttemptAt:new Date(now).toISOString(),attemptCount:info.count});
      info.history.length=Math.min(50,info.history.length);
    }
    this.save();
  }
}
module.exports={CheckWarning};
