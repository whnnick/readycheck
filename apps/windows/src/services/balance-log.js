"use strict";
const fs=require("node:fs");
const path=require("node:path");

class BalanceLog {
  constructor(directory){this.file=path.join(directory,"deepseek-history.json");}
  load(){
    try{return JSON.parse(fs.readFileSync(this.file,"utf8")).filter(s=>s.at>Date.now()-31*86400000);}
    catch{return [];}
  }
  clear(){fs.rmSync(this.file,{force:true});}
  record(sample,replace=false){
    const list=replace?[]:this.load();
    list.push(sample);
    fs.writeFileSync(this.file+".tmp",JSON.stringify(list.slice(-50000)),{mode:0o600});
    fs.renameSync(this.file+".tmp",this.file);
    return list;
  }
}

// Attribute only observed decreases across adjacent readings with no intervening top-up.
function trend(list,unit,days,end=Date.now()){
  const count=days===1?24:days;
  const start=end-days*86400000;
  const bins=Array(count).fill(null);
  let prev;
  for(const sample of list){
    const row=sample.balances.find(b=>b.unit===unit);
    if(!row)continue;
    const point={at:sample.at,values:[row.total,row.paid,row.granted].map(n=>n==null||n===""?NaN:Math.round(Number(n)*1e8))};
    if(prev&&point.at>start&&point.at<=end&&point.at>prev.at&&point.at-prev.at<=600000&&
      point.values.every((n,i)=>Number.isSafeInteger(n)&&Number.isSafeInteger(prev.values[i])&&n<=prev.values[i])){
      const index=Math.ceil((point.at-start)*count/(end-start))-1;
      bins[index]=(bins[index]||0)+(prev.values[0]-point.values[0]);
    }
    prev=point;
  }
  return bins.map(n=>n===null?null:n/1e8);
}
module.exports={BalanceLog,trend};
