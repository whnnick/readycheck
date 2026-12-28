"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("readyCheck", {
  capsule: action => ipcRenderer.send("readycheck:capsule",action),
  onLayout: callback => ipcRenderer.on("readycheck:layout",(_event,layout)=>callback(layout)),
  service: (id,action,value) => ipcRenderer.invoke("readycheck:service",id,action,value),
  autoReset: on=>ipcRenderer.invoke("readycheck:auto-reset",on),
  getState: () => ipcRenderer.invoke("readycheck:get-state"),
  refresh: () => ipcRenderer.invoke("readycheck:refresh"),
  beginOAuth: () => ipcRenderer.invoke("readycheck:begin-oauth"),
  disconnect: () => ipcRenderer.invoke("readycheck:disconnect"),
  updatePrefs: (prefs) => ipcRenderer.invoke("readycheck:update-prefs", prefs),
  showMainWindow: (page,id) => ipcRenderer.invoke("readycheck:show-main-window",page,id),
  onNavigate: fn=>ipcRenderer.on("readycheck:navigate",(_event,route)=>fn(route)),
  oauthResult: value=>ipcRenderer.invoke("readycheck:oauth-result",value),
  billing:()=>ipcRenderer.invoke("readycheck:billing"),
  update:action=>ipcRenderer.invoke("readycheck:update",action),
  resetWidgetPosition: () => ipcRenderer.invoke("readycheck:reset-widget-position"),
  testNotification: () => ipcRenderer.invoke("readycheck:test-notification"),
  openNotificationSettings: () => ipcRenderer.invoke("readycheck:open-notification-settings"),
  openReleasePage: () => ipcRenderer.invoke("readycheck:open-release-page"),
  onState: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("readycheck:state", listener);
    return () => ipcRenderer.removeListener("readycheck:state", listener);
  }
});
