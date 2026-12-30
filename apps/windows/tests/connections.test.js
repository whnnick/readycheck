"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(),"readycheck-connections-"));
const net = {};
const {EventEmitter} = require("node:events");
let cleared;
const session={fromPartition:id=>({clearStorageData:async()=>{cleared=id;}})};
class BrowserWindow extends EventEmitter {
  constructor({webPreferences}){
    super();
    assert.equal(webPreferences.sandbox,true);
    if(webPreferences.partition==="persist:readycheck-muse"){
      this.webContents=Object.assign(new EventEmitter(),{
        session:{flushStorageData(){},cookies:{flushStore:async()=>{this.flushed=true;}}},
        setWindowOpenHandler(){},isLoadingMainFrame:()=>this.loading,
        getURL:()=>"https://muse.ai/",
        executeJavaScript:async()=>JSON.stringify({actionID:"a".repeat(40),flight:'1:{"subscription":{"usage":{"percentUsed":30}}}'})
      });
      this.loadURL=async()=>{this.loading=true;};
      return;
    }
    assert.equal(webPreferences.partition,"persist:readycheck-tripo-studio");
    this.webContents=Object.assign(new EventEmitter(),{
      session:{setPermissionRequestHandler(){}},setWindowOpenHandler(){},
      getURL:()=>"https://studio.tripo3d.ai/",
      loadURL:async url=>this.webContents.emit("did-start-navigation",{},url+"/",false,true),
      executeJavaScriptInIsolatedWorld:async()=>({value:0})
    });
  }
  isVisible(){return this.visible;}
  show(){this.visible=true;}
  hide(){this.visible=false;}
  destroy(){this.hide();}
}
const electron = require.resolve("electron");
require.cache[electron] = {loaded:true,exports:{net,BrowserWindow,session,safeStorage:{
  encryptString:text=>Buffer.from(text,"utf8"),decryptString:data=>data.toString()
}}};
const {Connections} = require("../src/services/connections");
const service = new Connections(dir,{},()=>{});
delete require.cache[electron];
async function check() {
  const restored=new Connections(dir,{museEnabled:true},()=>{});
  restored.openMuse(false);
  const win=restored.museWindow;
  restored.refresh();
  assert.equal(restored.data.muse?.error,undefined,"loading must not be treated as signed out");
  win.loading=false;
  win.webContents.emit("did-fail-load",{},-106,"offline","https://muse.ai/",true);
  restored.refresh();
  assert(win.loading,"failed startup must reload once online");
  win.loading=false;
  win.webContents.emit("did-stop-loading");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(restored.data.muse.windows[0].remainingRatio,.7);
  assert(win.flushed);
  win.webContents.executeJavaScript=async()=>JSON.stringify({error:"loginRequired"});
  await restored.read("muse");
  assert.equal(restored.data.muse.error,"login");
  await restored.act("muse","disconnect");
  assert.equal(cleared,"persist:readycheck-muse");
  assert.equal(restored.data.muse,undefined);
  const cold=new Connections(dir,{tripoEnabled:true},()=>{});
  cold.refresh();
  const studio=cold.studio.window;
  const page=studio.webContents;
  assert(!studio.isVisible(),"restart must not open a sign-in window");
  page.emit("did-fail-load",{},-106,"offline","https://studio.tripo3d.ai/",true);
  assert.equal(cold.data.tripo.error,"failed","offline is not an expired login");
  cold.refresh();
  page.emit("did-finish-load");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(cold.data.tripo.balances[0].value,"0");
  await cold.studio.stop(false);
  assert.equal(cleared,"persist:readycheck-muse","quitting must retain the Studio profile");
  await service.act("tripo","connect");
  const web=service.studio.window.webContents;
  web.emit("did-finish-load");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(service.data.tripo.balances[0].value,"0");
  service.refresh();
  assert.equal(service.data.tripo.connected,true);
  web.emit("did-start-navigation",{},"https://example.org/",false,true);
  assert.equal(service.data.tripo.connected,undefined);
  let finish;
  web.executeJavaScriptInIsolatedWorld=()=>new Promise(resolve=>{finish=resolve;});
  web.emit("did-finish-load");
  await service.act("tripo","disconnect");
  finish({value:12});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(service.data.tripo,undefined);
  assert.equal(cleared,"persist:readycheck-tripo-studio");
  net.fetch=async (url,options)=>{
    assert.equal(url,"https://api.deepseek.com/user/balance");
    assert.equal(options.redirect,"error");
    assert.equal(options.credentials,"omit");
    return {ok:true,json:async()=>({balance_infos:[{currency:"USD",total_balance:"42.1234"}]})};
  };
  await service.act("deepseek","connect","synthetic");
  assert.equal(service.data.deepseek.balances[0].value,"42.12");
  assert.equal(JSON.stringify(service.data).includes("synthetic"),false);
  net.fetch=async()=>({ok:false,status:401});
  await service.act("deepseek","connect","rejected");
  assert.equal(fs.readFileSync(service.file,"utf8"),"synthetic");
  let complete;
  net.fetch=()=>new Promise(resolve=>{complete=resolve;});
  const pending=service.read("deepseek");
  await service.act("deepseek","disconnect");
  complete({ok:true,json:async()=>({balance_infos:[{currency:"USD",total_balance:"20"}]})});
  await pending;
  assert.equal(service.data.deepseek,undefined);
  assert.equal(fs.existsSync(service.file),false);
  service.enabled.muse=true;
  service.museWindow={hide(){},webContents:{
    session:{flushStorageData(){},cookies:{flushStore:async()=>{}}},
    isLoadingMainFrame:()=>false,getURL:()=>"https://muse.ai/",
    executeJavaScript:async script=>{
      new Function("return "+script);
      return JSON.stringify({actionID:"a".repeat(40),flight:"1:"+JSON.stringify({subscription:{usage:{percentUsed:67}}})});
    }
  }};
  await service.read("muse");
  assert.equal(Math.round(service.data.muse.windows[0].remainingRatio*100),33);
  service.museWindow.webContents.getURL=()=>"https://example.org/";
  await service.read("muse");
  assert.equal(service.data.muse.connected,undefined);
  service.status=async()=>"A";
  await service.read("claude");
  service.directory=fs.mkdtempSync(path.join(dir,"session-"));
  fs.writeFileSync(path.join(service.directory,"usage.json"),JSON.stringify({five_hour:{
    used_percentage:30,resets_at:Math.floor(Date.now()/1000)+600}}));
  await service.read("claude");
  assert.equal(service.data.claude.windows[0].remainingRatio,.7);
  service.status=async()=>"B";
  await service.read("claude");
  assert.deepEqual(service.data.claude,{connected:true});
  service.status=async()=>null;
  await service.read("claude");
  assert.equal(service.data.claude.connected,undefined);
  console.log("Provider login, read, replacement and disconnect tests passed");
}
check().finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
