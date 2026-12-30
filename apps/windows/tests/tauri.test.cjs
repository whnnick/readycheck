"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {migrate}=require("../host/migrate.cjs");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"readycheck-bridge-"));
const old=path.join(tmp,"ReadyCheck"),directory=path.join(tmp,"next");
const prefs="readycheck-windows-preferences.json";
fs.mkdirSync(old);
fs.writeFileSync(path.join(old,prefs),JSON.stringify({language:"en",position:{x:10,y:25},autoUpdates:false,museEnabled:true,tripoEnabled:true,hiddenServices:["muse"]}));
fs.writeFileSync(path.join(old,"deepseek.bin"),"fixture");
fs.writeFileSync(path.join(old,"reset-automation.json"),JSON.stringify({owner:"fixture",oauth:true,attempts:[{}]}));
fs.writeFileSync(path.join(old,"quota-history.json"),"{");
migrate(tmp,directory);
assert(!fs.existsSync(path.join(directory,"quota-history.json")));
assert(!fs.existsSync(path.join(directory,"deepseek.bin")));
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory,"reset-automation.json"))),{owner:null,oauth:false,attempts:[{}]});
assert(fs.readFileSync(path.join(directory,prefs)).equals(fs.readFileSync(path.join(old,prefs))));
fs.writeFileSync(path.join(old,prefs),"{}");
migrate(tmp,directory);
assert.equal(JSON.parse(fs.readFileSync(path.join(directory,prefs))).language,"en");
for(const f of ["renderer.js","capsule.js","dashboard.js","styles.css","language.js","capsule-model.js"]){
 assert(fs.readFileSync("src/"+f).equals(fs.readFileSync("tauri-ui/"+f)));
}
const child=require("node:child_process").spawn(process.execPath,["host/transport.cjs"],{
 stdio:["pipe","pipe","inherit"],env:{...process.env,HOME:tmp,USERPROFILE:tmp,PATH:"",APPDATA:tmp,LOCALAPPDATA:tmp}
});
const push=msg=>child.stdin.write(JSON.stringify(msg)+"\n");
const lines=require("node:readline").createInterface({input:child.stdout});
let done=false,updated=false,requested=false;
const navigated=new Set();
const timeout=setTimeout(()=>child.kill(),15000);
lines.on("line",line=>{
 const {method,args,id,sync}=JSON.parse(line);
 const area={x:0,y:0,width:1920,height:1080};
 const result={paths:{base:tmp,directory},display:{scaleFactor:1,bounds:area,workArea:area},create:"42",login:false};
 if(method==="navigate")navigated.add(args[0]);
 if(method==="clear")assert.equal(args[0],"muse");
 if(id)push({reply:id,sync,value:result[method],error:method==="clear"});
 if(method==="create"&&args[0]==="main"){
  push({event:"ready",label:"main"});
  push({event:"invoke",channel:"readycheck:get-state",args:[],id:101,label:"main"});
 }
 if(method==="result"&&args[0]===101){
  assert.equal(args[1].prefs.language,"en");
  assert.deepEqual(args[1].prefs.hiddenServices,["muse"]);
  assert.equal(args[1].connected,false);
  push({event:"invoke",channel:"readycheck:update-prefs",args:[{language:"zh-CN"}],id:102,label:"main"});
 }
 if(method==="result"&&args[0]===102){
  assert.equal(JSON.parse(fs.readFileSync(path.join(directory,prefs))).language,"zh-CN");
  updated=true;
 }
 if(updated && !requested && navigated.has("muse") && navigated.has("tripo")){
  requested=true;
  push({event:"invoke",channel:"readycheck:service",args:["muse","disconnect"],id:103,label:"main"});
 }
 if(method==="result"&&args[0]===103){
  assert.equal(args[2],true,"a failed clear must be reported");
  const saved=JSON.parse(fs.readFileSync(path.join(directory,prefs)));
  assert.equal(saved.museEnabled,false);
  assert.equal(saved.tripoEnabled,true);
  done=true;child.stdin.end();
 }
});
child.once("exit",()=>{
 clearTimeout(timeout);fs.rmSync(tmp,{recursive:true,force:true});assert(done,"sidecar must process state and update requests");
 console.log("Independent state, migration, shared UI, service bridge and preference persistence passed");
});
