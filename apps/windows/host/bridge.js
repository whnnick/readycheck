"use strict";
(()=>{
  const invoke=(channel,...args)=>window.__TAURI_INTERNALS__.invoke("bridge",{channel,args});
  const listeners=new Map();
  const ipcRenderer={
    invoke,send:invoke,
    on(channel,fn){
      if(!listeners.has(channel))listeners.set(channel,new Set());
      listeners.get(channel).add(fn);
    },
    removeListener(channel,fn){listeners.get(channel)?.delete(fn);}
  };
  window.__readyReceive=(channel,value)=>{
    for(const fn of listeners.get(channel)||[])fn(null,value);
  };
  window.addEventListener("DOMContentLoaded",()=>{
    invoke("ready");
    document.addEventListener("mousedown",e=>{
      if(e.button===0 && e.target.closest(".widget-header")&&!e.target.closest("button"))invoke("drag");
    });
  },{once:true});
  const contextBridge={exposeInMainWorld(name,value){Object.defineProperty(window,name,{value:Object.freeze(value)});}};
  // SHARED_API
})();
