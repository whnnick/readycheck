"use strict";
const {EventEmitter}=require("node:events");
const {send,sync,call}=require("./transport.cjs");
const windows=new Map(),handlers=new Map(),notifications=new Map(),menus=new Map();
const app=new EventEmitter(),powerMonitor=new EventEmitter(),screen=new EventEmitter();
const ipcMain={handle:(name,fn)=>handlers.set(name,fn),on:(name,fn)=>handlers.set(name,fn)};
const profiles={"persist:readycheck-muse":"muse","persist:readycheck-tripo-studio":"tripo"};
const session={fromPartition:key=>({
  setPermissionRequestHandler(){}, // Denied by WebView2 host policy.
  clearStorageData:()=>call("clear",profiles[key])
})};
let seq=0,tray,login,resumeTimer;
const data=sync("paths");
require("./migrate.cjs").migrate(data.base,data.directory);
const record=require("./startup.cjs").record.bind(null,data.directory);
record("backend","start");
let quitting=false;
app.once("before-quit",()=>{quitting=true;});
Object.assign(app,{
  getPath:()=>data.directory,requestSingleInstanceLock:()=>true,whenReady:()=>Promise.resolve(),
  setAppUserModelId(){},quit(){app.emit("before-quit");send("quit");},
  getLoginItemSettings:()=>{
    // A restricted registry must not prevent the rest of the app from starting.
    try{return {openAtLogin:login??=sync("login")};}
    catch{login=false;return {openAtLogin:false};}
  },
  setLoginItemSettings:({openAtLogin})=>{login=sync("login",openAtLogin);}
});
screen.getPrimaryDisplay=()=>sync("display");
screen.getDisplayNearestPoint=point=>sync("display",point);
screen.getDisplayMatching=({x,y,width,height})=>sync("display",{x:x+width/2,y:y+height/2});
screen.getCursorScreenPoint=()=>sync("cursor");

class BrowserWindow extends EventEmitter{
  static async component(opts){
    const win=new BrowserWindow(opts,true);
    let delay=1000;
    while(!quitting){
      const start=performance.now();
      try{
        win.handle=await call("create",win.label,opts.width,opts.height,!!opts.alwaysOnTop);
        record(win.label,"ready",performance.now()-start);
        return quitting?null:win;
      }catch(error){
        record(win.label,error.message==="Host timeout: create"?"timeout":"failure",performance.now()-start);
        if(quitting)break;
        await new Promise(resolve=>setTimeout(resolve,delay));
        delay=Math.min(delay*2,30000);
      }
    }
    return null;
  }
  constructor(opts,deferred=false){
    super();
    this.label=profiles[opts.webPreferences.partition]||(opts.frame!==false?"main":opts.title?"widget":"strip");
    windows.set(this.label,this);
    this.bounds={x:0,y:0,width:opts.width,height:opts.height};
    this.loading=true;
    this.visible=false;
    const execute=code=>call("read",this.label,code);
    this.webContents=Object.assign(new EventEmitter(),{
      getURL:()=>this.url||"",isLoadingMainFrame:()=>this.loading,
      send:(channel,value)=>send("emit",this.label,channel,value),
      setWindowOpenHandler:fn=>this.popup=fn,
      session:session.fromPartition(opts.webPreferences.partition),
      loadURL:url=>this.loadURL(url),executeJavaScript:execute,
      executeJavaScriptInIsolatedWorld:(_,scripts)=>execute(scripts[0].code)
    });
    if(deferred)return;
    const start=performance.now();
    const category=opts.webPreferences.partition?"profile":this.label;
    try{
      this.handle=sync("create",this.label,opts.width,opts.height,!!opts.alwaysOnTop);
      record(category,"ready",performance.now()-start);
    }catch(error){
      windows.delete(this.label);
      if(category==="profile")send("destroy",this.label);
      record(category,error.message==="Host timeout: create"?"timeout":"failure",performance.now()-start);
      throw error;
    }
  }
  loadFile(){
    // The page can finish before the asynchronous native handle arrives.
    if(!this.loading)queueMicrotask(()=>this.emit("ready-to-show"));
  }
  beginLoad(){
    this.loading=true;
    clearTimeout(this.loadTimer);
    this.loadTimer=setTimeout(()=>{
      if(!this.dead && this.loading)this.failLoad();
    },45000);
  }
  failLoad(){
    clearTimeout(this.loadTimer);
    this.loading=false;
    this.webContents.emit("did-fail-load",{},-1,"",this.url,true);
  }
  async loadURL(url){
    this.beginLoad();
    try{await call("navigate",this.label,url);}
    catch(err){if(!this.dead)this.failLoad();throw err;}
  }
  reload(){send("reload",this.label);}
  getNativeWindowHandle(){const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(this.handle));return b;}
  getBounds(){return this.bounds;}
  getPosition(){return [this.bounds.x,this.bounds.y];}
  setPosition(x,y){this.setBounds({...this.bounds,x,y});}
  setSize(width,height){this.setBounds({...this.bounds,width,height});}
  setBounds(b){this.bounds=b;send("bounds",this.label,b);}
  setShape(shape){send("shape",this.label,shape);}
  moveTop(){send("raise",this.label);}
  setAlwaysOnTop(on){send("top",this.label,on);}
  setVisibleOnAllWorkspaces(){} // Windows uses the current desktop.
  showInactive(){this.visible=true;send("inactive",this.label);}
  show(){this.visible=true;send("show",this.label);}
  focus(){this.show();}
  hide(){this.visible=false;send("hide",this.label);}
  isVisible(){return this.visible;}
  isDestroyed(){return this.dead;}
  destroy(){
    if(this.dead)return;
    clearTimeout(this.loadTimer);this.dead=true;windows.delete(this.label);
    send("destroy",this.label);this.emit("closed");
  }
}
function menu(items,key){
  const functions=new Map();
  function build(list){return list.map(({label,type,checked,enabled,submenu,click})=>{
    const id=key+":"+(++seq);
    if(click)functions.set(id,()=>click({checked:!checked}));
    return {id,label,type,checked,enabled,submenu:submenu&&build(submenu)};
  });}
  const tree=build(items);
  menus.set(key,functions);
  send(key,tree);
}
const Menu={buildFromTemplate:items=>({items,popup:()=>menu(items,"popup")})};
class Tray extends EventEmitter{
  constructor(){super();tray=this;}
  setToolTip(text){send("tooltip",text);}
  setContextMenu(value){menu(value.items,"tray");}
}
class Notification extends EventEmitter{
  static isSupported(){return true;}
  constructor(options){super();this.options=options;this.id=String(++seq);}
  show(){
    notifications.set(this.id,this);
    call("notify",this.id,this.options).then(()=>this.emit("show"),()=>{notifications.delete(this.id);this.emit("failed");});
  }
  close(){notifications.delete(this.id);send("withdraw",this.id);}
}
async function dispatch({event,label,value,id,channel,args}){
  const w=windows.get(label),web=w?.webContents;
  if(event==="invoke"){
    try{
      if(!w||!handlers.has(channel))throw Error("unknown channel");
      send("result",id,await handlers.get(channel)({sender:web},...args));
    }catch{send("result",id,null,true);}
    return;
  }
  if(event==="menu")return menus.get(value.split(":")[0])?.get(value)?.();
  if(event==="trayClick")return tray?.emit("click");
  if(event==="second")return app.emit("second-instance");
  if(event==="resume"){
    clearTimeout(resumeTimer);
    resumeTimer=setTimeout(()=>powerMonitor.emit("resume"),1000);
    return;
  }
  if(event==="display")return screen.emit("display-metrics-changed");
  if(event==="notification"){
    notifications.get(value)?.emit("click");notifications.delete(value);return;
  }
  if(!w)return;
  switch(event){
    case "ready":w.loading=false;web.emit("did-finish-load");w.emit("ready-to-show");break;
    case "focus":w.emit("focus");break;
    case "moved":Object.assign(w.bounds,value);w.emit("moved");break;
    case "close":{
      let cancel=false;w.emit("close",{preventDefault(){cancel=true;}});
      if(!cancel)w.destroy();break;
    }
    case "popup":w.popup?.({url:value});break;
    case "start":w.beginLoad();w.url=value;web.emit("did-start-navigation",{},value,false,true);break;
    case "finish":clearTimeout(w.loadTimer);w.loading=false;w.url=value;web.emit("did-finish-load");web.emit("did-stop-loading");break;
    case "failed":w.failLoad();break;
  }
}
const safeStorage={
  isEncryptionAvailable:()=>true,
  encryptString:text=>Buffer.from(sync("protect",text)),
  decryptString:bytes=>sync("unprotect",Array.from(bytes))
};
const dialog={showOpenDialog:opts=>call("dialog",opts.properties[0]),showMessageBox:(_,opts)=>call("dialog","confirm",opts)};
module.exports={app,screen,powerMonitor,BrowserWindow,ipcMain,Menu,Tray,Notification,session,safeStorage,dialog,dispatch,
  nativeImage:{createFromPath:()=>({resize:()=>null})},net:{fetch:globalThis.fetch},shell:{openExternal:url=>call("open",url)}};
