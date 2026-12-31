"use strict";
const {BrowserWindow,session}=require("../platform");
const fs=require("node:fs");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../TripoStudio.js"),"utf8");
const origin="https://studio.tripo3d.ai";
const partition="persist:readycheck-tripo-studio";
class Studio {
  constructor(change){this.change=change;this.epoch=0;}
  open(show){
    if(!this.window){
      let win;
      try{
        win=this.window=new BrowserWindow({width:1180,height:800,show:false,autoHideMenuBar:true,
          webPreferences:{partition,contextIsolation:true,sandbox:true,nodeIntegration:false}});
      }catch{this.change({error:"failed"});return;}
      const web=win.webContents;
      web.session.setPermissionRequestHandler((_wc,_p,callback)=>callback(false));
      web.setWindowOpenHandler(({url})=>{
        if(url.startsWith("https://")) web.loadURL(url).catch(()=>{});
        return {action:"deny"};
      });
      web.on("will-navigate",e=>{if(!e.url.startsWith("https://"))e.preventDefault();});
      web.on("did-start-navigation",(_event,_url,_inPage,main)=>{
        if(main){
          this.epoch++;
          if(win.isVisible()||_inPage||!_url.startsWith(origin+"/"))this.change(null);
        }
      });
      web.on("did-fail-load",(_e,code,_desc,_url,main)=>{
        if(main && code!==-3 && this.window===win){this.epoch++;this.change({error:"failed"});}
      });
      web.on("did-finish-load",()=>this.observe());
      web.on("did-navigate-in-page",()=>this.observe());
      win.on("close",e=>{if(this.window){e.preventDefault();win.hide();this.observe();}});
      this.navigate(win);
    }
    if(show){this.window.show();this.observe();}
  }
  navigate(win){
    const epoch=this.epoch;
    win.webContents.loadURL(origin,{extraHeaders:"Cache-Control: no-cache\n"}).catch(()=>{
      if(win===this.window && epoch===this.epoch)this.change({error:"failed"});
    });
  }
  refresh(){
    if(!this.window)return this.open(false);
    if(this.window.isVisible())this.observe();
    else this.navigate(this.window);
  }
  observe(){
    const epoch=++this.epoch;
    clearTimeout(this.timer);
    const poll=async remaining=>{
      const win=this.window;
      if(!win||epoch!==this.epoch)return;
      const web=win.webContents;
      let result;
      if(web.getURL().startsWith(origin+"/")){
        const code="globalThis.__rcStudioSaved="+JSON.stringify(this.selector||"")+";"+source;
        try{result=await web.executeJavaScriptInIsolatedWorld(1001,[{code}]);}catch{}
      }
      if(epoch!==this.epoch)return;
      if(result && Number.isFinite(result.value)){
        this.selector=result.selector;
        this.change({connected:true,at:Date.now(),balances:[{value:String(result.value),unit:"pts"}]});
        if(win.isVisible())win.hide();
      }else if(remaining>0||win.isVisible()){
        this.timer=setTimeout(()=>poll(remaining-1),1200);
      }else this.change(null);
    };
    poll(12);
  }
  async stop(clear){
    this.epoch++;
    clearTimeout(this.timer);
    const old=this.window;
    this.window=null;
    this.selector=null;
    try{if(clear)await session.fromPartition(partition).clearStorageData();}finally{old?.destroy();}
  }
}
module.exports={Studio};
