"use strict";
const fs=require("node:fs"),path=require("node:path");
function migrate(base,dest){
  if(fs.existsSync(dest))return;
  const file="readycheck-windows-preferences.json";
  const old=["ReadyCheck","@readycheck/windows"].map(name=>path.join(base,name))
    .find(dir=>fs.existsSync(path.join(dir,file)));
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  const tmp=fs.mkdtempSync(dest+".import-");
  try{
    if(old)for(const name of fs.readdirSync(old)){
      if(!/^(readycheck-windows-preferences|quota-(history|reminders)(-[a-f0-9]+)?|reading-alerts|reset-checks|reset-automation|deepseek-history)\.json$/.test(name))continue;
      const src=path.join(old,name);
      if(!fs.lstatSync(src).isFile())continue;
      const raw=fs.readFileSync(src,"utf8");
      let data;
      try{data=JSON.parse(raw);}catch{continue;}
      if(!data||typeof data!=="object")continue;
      if(name==="reset-automation.json"){data.owner=null;data.oauth=false;}
      fs.writeFileSync(path.join(tmp,name),JSON.stringify(data));
    }
    fs.renameSync(tmp,dest);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
module.exports={migrate};
