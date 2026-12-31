"use strict";

const http = require("node:http");
const path = require("node:path");
const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage, net, shell } = require("./platform");
const { CodexOAuthClient } = require("./services/oauth");
const { PrefsStore } = require("./services/prefs-store");
const { QuotaHistoryStore } = require("./services/history-store");
const { QuotaReminderStore } = require("./services/reminder-store");
const { ReadyCheckState } = require("./services/app-state");
const { EncryptedTokenStore } = require("./services/token-store");
const { CodexUsageClient } = require("./services/usage-client");
const { CodexAppServerClient, CodexAppServerRateLimitMonitor } = require("./services/codex-app-server");

const {Connections} = require("./services/connections");
const {CapsuleWindow} = require("./capsule-window");
const {ReadingAlerts} = require("./services/reading-alerts");
const model = require("./capsule-model");
let connections, capsule, readingAlerts, taskbar;
const loginArgs=["--readycheck-login"];
function atLogin(){
  if(!isWindows)return false;
  const info=app.getLoginItemSettings({path:process.execPath,args:loginArgs});
  return info.executableWillLaunchAtLogin ?? info.openAtLogin;
}
function checkAlerts(id) {
  const snapshot = snapshotWithReminderHistory();
  const owner=readyState.owner;
  const rows = model.rows(snapshot,Date.now(),true).filter(row=>row.id===id);
  readingAlerts.check(rows,snapshot.prefs,readyState.owner,async event=>{
    if(id==="codex"&&owner!==readyState.owner)return false;
    const delivered = await deliverReminderNotifications([event],snapshot.prefs.language);
    return delivered.length>0;
  }).then(broadcastState).catch(()=>{});
}
let automation,checkWarning,refreshing=false,queuedRefresh;
const warnings=new Map();
async function observeCheck(status){
  const owner=readyState.owner;
  await checkWarning.observe(owner,status,async reason=>{
    const events=await deliverReminderNotifications([{type:"resetCheck",unit:reason,owner}],readyState.prefs.language);
    return events.length>0;
  },key=>{
    warnings.get(key)?.close();
    warnings.delete(key);
  });
}
let quitting = false;
let mainWindow = null;
let widgetWindow = null;
let tray = null;
let prefsStore = null;
let readyState = null;
let reminderStore = null;
let refreshTimer = null;
let rateLimitEventTimer = null;
let rateLimitMonitor = null;
let oauthCallbackServer = null;

const AUTO_REFRESH_INTERVAL_MS = 60_000;
const isWindows = process.platform === "win32";
const WIDGET_BOUNDS = {
  minimal: { width: 330, height: 220 },
  detailed: { width: 350, height: 360 }
};

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 980,
    height: 680,
    minWidth: 850,
    minHeight: 580,
    title: "ReadyCheck",
    icon: path.join(__dirname,"readycheck.ico"),
    show: false,
    autoHideMenuBar:true,
    backgroundColor: "#212121",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.on("focus",()=>{if(readyState)mainWindow.webContents.send("readycheck:state",snapshotWithReminderHistory());});
  mainWindow.loadFile(path.join(__dirname, "renderer.html"));
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
    if(!quitting)taskbar?.raise();
  });
}

function componentWindow(options){
  return BrowserWindow.component?BrowserWindow.component(options):new BrowserWindow(options);
}

async function createWidgetWindow() {
  if (widgetWindow) {
    return;
  }

  const bounds = widgetBoundsForMode(readyState.prefs.widgetDisplayMode);
  widgetWindow = await componentWindow({
    width: bounds.width,
    height: bounds.height,
    frame: false,
    resizable: false,
    transparent: true,
    alwaysOnTop: readyState.prefs.widgetAlwaysOnTop,
    skipTaskbar: true,
    title: "ReadyCheck Widget",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if(!widgetWindow||quitting)return;
  capsule = new CapsuleWindow(widgetWindow, position => {
    readyState.updatePrefs(prefsStore.save({...readyState.prefs,position}));
  });
  widgetWindow.loadFile(path.join(__dirname, "widget.html"));
  widgetWindow.once("ready-to-show", () => {
    capsule.sync(snapshotWithReminderHistory());
    if (capsule.active) return;
    restoreDetailed();
    if (readyState.prefs.widgetVisible&&!snapshotWithReminderHistory().snoozed) {
      widgetWindow.showInactive();
    }
  });
  widgetWindow.on("moved",()=>{
    if(!["compact","detailed"].includes(readyState.prefs.widgetDisplayMode)||capsule.active)return;
    const [x,y]=widgetWindow.getPosition();
    readyState.updatePrefs(prefsStore.save({...readyState.prefs,detailedPosition:{x,y}}));
  });
  widgetWindow.on("close",event=>{
    if (quitting) return;
    event.preventDefault();
    updatePrefs({widgetVisible:false});
  });
  widgetWindow.on("closed", () => {
    widgetWindow = null;
    capsule = null;
  });
}

function restoreDetailed(){
  const pos=readyState.prefs.detailedPosition;
  if(!pos)return placeWidgetNearBottomRight();
  widgetWindow.setPosition(pos.x,pos.y);
  clampWidgetToWorkArea();
}
function placeWidgetNearBottomRight() {
  taskbar?.raise();
  if (capsule?.active&&["capsule","solo"].includes(readyState.prefs.widgetDisplayMode)) return capsule.handle("reset");
  if (!widgetWindow) {
    return;
  }

  const { screen } = require("./platform");
  const display = screen.getPrimaryDisplay();
  const bounds = display.workArea;
  const size = widgetWindow.getBounds();
  const marginRight = 28;
  const marginBottom = 64;
  const x = Math.max(bounds.x, bounds.x + bounds.width - size.width - marginRight);
  const y = Math.max(bounds.y, bounds.y + bounds.height - size.height - marginBottom);
  widgetWindow.setPosition(Math.round(x), Math.round(y), false);
}

function widgetBoundsForMode(mode) {
  return mode === "detailed" ? WIDGET_BOUNDS.detailed : WIDGET_BOUNDS.minimal;
}

function resizeWidgetForMode(mode) {
  if (!widgetWindow) {
    return;
  }

  const bounds = widgetBoundsForMode(mode);
  widgetWindow.setSize(bounds.width, bounds.height, false);
  clampWidgetToWorkArea();
}

function clampWidgetToWorkArea() {
  if (!widgetWindow) {
    return;
  }

  const { screen } = require("./platform");
  const display = screen.getDisplayMatching(widgetWindow.getBounds());
  const workArea = display.workArea;
  const bounds = widgetWindow.getBounds();
  const x = Math.min(Math.max(bounds.x, workArea.x), workArea.x + workArea.width - bounds.width);
  const y = Math.min(Math.max(bounds.y, workArea.y), workArea.y + workArea.height - bounds.height);
  widgetWindow.setPosition(Math.round(x), Math.round(y), false);
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname,"readycheck.png")).resize({width:32,height:32});
  tray = new Tray(icon);
  tray.setToolTip("ReadyCheck");
  tray.setContextMenu(buildTrayMenu());
  tray.on("click", () => showMainWindow());
}

async function createTaskbar(){
  const win=await componentWindow({width:76,height:48,show:false,frame:false,transparent:true,
    resizable:false,skipTaskbar:true,alwaysOnTop:true,hasShadow:false,
    webPreferences:{preload:path.join(__dirname,"preload.js"),sandbox:true,contextIsolation:true,nodeIntegration:false}});
  if(!win||quitting)return;
  win.setAlwaysOnTop(true,"pop-up-menu");
  taskbar=new (require("./taskbar").Taskbar)(win,()=>{
    mainWindow?.webContents.send("readycheck:state",snapshotWithReminderHistory());
  });
  win.on("close",event=>{
    if(!quitting){event.preventDefault();updatePrefs({taskbarVisible:false});}
  });
  win.once("ready-to-show",()=>taskbar.sync(snapshotWithReminderHistory()));
  win.loadFile(path.join(__dirname,"widget.html"),{query:{placement:"bottom"}});
}

let updateNotice,checking,watcher,fullscreen=false;
async function checkVersion(manual=false){
  if(checking)return;
  checking=true;
  try{
    const tag=await require("./services/updates").check(net.fetch,require("../package.json").version);
    updateNotice=manual?tag||"current":tag!==readyState.prefs.skippedVersion?tag:null;
  }catch{if(manual)updateNotice="error";}
  finally{checking=false;broadcastState();}
}
function navigate(page,id){
  showMainWindow();
  if(!mainWindow)return;
  const web=mainWindow.webContents;
  const send=()=>web.send("readycheck:navigate",{page,id});
  if(web.isLoadingMainFrame())web.once("did-finish-load",send);else send();
}
function scheduleSnooze(){
  clearTimeout(snoozeTimer);
  const delay=readyState.prefs.snoozeUntil-Date.now();
  snoozeTimer=delay>0?setTimeout(()=>updatePrefs({snoozeUntil:0}),delay):null;
}
function snoozeMenu(en){
  return {label:en?"Snooze":"稍后显示",submenu:[15,30,60].map(m=>({
    label:m+(en?" min":" 分钟"),click:()=>updatePrefs({snoozeUntil:Date.now()+m*60000})
  }))};
}
const recoveries=new Map();
let snoozeTimer;
function capsuleMenu(){
  const en=readyState.prefs.language==="en";
  Menu.buildFromTemplate([
    {label:en?"Open ReadyCheck":"打开主窗口",click:showMainWindow},
    {label:en?"Widget style":"组件样式",submenu:[["capsule",en?"Aggregate capsule":"聚合胶囊"],["solo",en?"Floating widget":"悬浮胶囊"],
      ["compact",en?"Compact card":"精简卡片"],["detailed",en?"Detailed card":"详细卡片"]].map(([mode,label])=>({
      label,type:"radio",checked:readyState.prefs.widgetDisplayMode===mode,click:()=>updatePrefs({widgetDisplayMode:mode})}))},
    {label:en?"Quick Display":"快捷显示",submenu:Object.entries(model.names).map(([id,label])=>({
      label,type:"checkbox",checked:!readyState.prefs.hiddenServices.includes(id),
      click:item=>{
        const hidden=new Set(readyState.prefs.hiddenServices);
        if(item.checked)hidden.delete(id);else hidden.add(id);
        updatePrefs({hiddenServices:[...hidden]});
      }
    }))},
    {label:en?"Reset position":"重置位置",click:placeWidgetNearBottomRight},
    snoozeMenu(en),
    {label:en?"Hide widget":"隐藏组件",click:()=>updatePrefs({widgetVisible:false})}
  ]).popup({window:widgetWindow});
}
function buildTrayMenu() {
  const en=readyState.prefs.language==="en";
  return Menu.buildFromTemplate([
    { label: "ReadyCheck", enabled: false },
    ...model.rows(snapshotWithReminderHistory()).map(row=>({label:row.name+"   "+row.value+" "+row.unit,click:()=>navigate("overview",row.id)})),
    ...[["notifications",en?"Notifications":"通知记录"],["settings",en?"Settings":"设置"],["about",en?"About":"关于"]]
      .map(([page,label])=>({label,click:()=>navigate(page)})),
    snoozeMenu(en),
    { type: "separator" },
    { label: (en?"Open":"打开"), click: () => showMainWindow() },
    { label: (en?"Refresh":"刷新"), click: () => refreshQuota({ forceSupplemental: true }) },
    {
      label: readyState.prefs.widgetVisible && !snoozeTimer ? (en?"Hide widget":"隐藏组件") : (en?"Show widget":"显示组件"),
      click: () => updatePrefs({ widgetVisible: Boolean(snoozeTimer)||!readyState.prefs.widgetVisible })
    },
    { label: en?"Taskbar strip":"底部任务栏", type:"checkbox", checked:readyState.prefs.taskbarVisible,
      click:item=>updatePrefs({taskbarVisible:item.checked}) },
    { label: (en?"Reset widget position":"重置组件位置"), click: () => placeWidgetNearBottomRight() },
    { type: "separator" },
    { label: (en?"Quit":"退出"), click: () => app.quit() }
  ]);
}

let mainRetry;
function showMainWindow() {
  if(quitting)return;
  clearTimeout(mainRetry);
  if (!mainWindow) {
    try{createMainWindow();}
    catch{mainRetry=setTimeout(showMainWindow,5000);}
  } else {
    mainWindow.show();
    mainWindow.focus();
  }
}

function broadcastState() {
  const snapshot = snapshotWithReminderHistory();
  capsule?.sync(snapshot);
  if(widgetWindow&&!capsule.active){
    if(snapshot.snoozed||!snapshot.prefs.widgetVisible)widgetWindow.hide();
    else if(!widgetWindow.isVisible()&&!widgetWindow.webContents.isLoadingMainFrame())widgetWindow.showInactive();
  }
  taskbar?.sync(snapshot);
  snapshot.taskbarReason=taskbar?.reason;
  for (const window of [mainWindow,widgetWindow,taskbar?.win]) {
    if (!window || window.isDestroyed()) continue;
    window.webContents.send("readycheck:state", snapshot);
  }
  if (tray) {
    tray.setContextMenu(buildTrayMenu());
  }
}

function snapshotWithReminderHistory() {
  for(const [unit,entry] of recoveries){
    if(entry.owner!==readyState.owner||!readyState.prefs.recovery){
      entry.notification.close();
      recoveries.delete(unit);
    }
  }
  reminderStore?.selectAccount(readyState.owner);
  const records = [
    ...checkWarning.history(readyState.owner),
    ...readingAlerts.history.filter(r=>r.kind==="balance"||r.owner===readyState.owner),
    ...(reminderStore && readyState.owner ? reminderStore.history() : [])
  ];
  return {
    ...readyState.snapshot(),
    loginItem: atLogin(),
    taskbarReason: taskbar?.reason,
    automation: automation.view(readyState.resetAccount),
    updateNotice,snoozed:Boolean(snoozeTimer)||fullscreen&&readyState.prefs.hideFullscreen,
    services: connections.data,
    enabled: connections.enabled,
    legacyHistory:readyState.owner?[...reminderStore.legacyHistory(),...readingAlerts.history.filter(r=>r.kind!=="balance"&&!r.owner)]:[],
    reminderHistory: records.sort((a,b)=>new Date(b.lastAttemptAt)-new Date(a.lastAttemptAt)).slice(0,50)
  };
}

function updatePrefs(partial) {
  if (isWindows && typeof partial.loginItem==="boolean") {
    app.setLoginItemSettings({openAtLogin:partial.loginItem,path:process.execPath,args:loginArgs});
  }
  if(Object.hasOwn(partial,"widgetVisible")){
    partial.snoozeUntil=0;
    clearTimeout(snoozeTimer);
    snoozeTimer=null;

  }
  const previousPrefs = readyState.prefs;
  const prefs = prefsStore.save({ ...readyState.prefs, ...partial,customCLI:connections.customCLI });
  readyState.updatePrefs(prefs);
  scheduleSnooze();

  if (widgetWindow) {
    if (previousPrefs.widgetDisplayMode !== prefs.widgetDisplayMode) {
      resizeWidgetForMode(prefs.widgetDisplayMode);
    }

    if (previousPrefs.widgetAlwaysOnTop !== prefs.widgetAlwaysOnTop) {
      widgetWindow.setAlwaysOnTop(prefs.widgetAlwaysOnTop, prefs.widgetAlwaysOnTop ? "floating" : "normal");
      widgetWindow.setVisibleOnAllWorkspaces(false);
    }

    if (["compact","detailed"].includes(prefs.widgetDisplayMode) && !snoozeTimer && (previousPrefs.widgetDisplayMode!==prefs.widgetDisplayMode || !previousPrefs.widgetVisible && prefs.widgetVisible) && prefs.widgetVisible) {
      resizeWidgetForMode(prefs.widgetDisplayMode);
      restoreDetailed();
      widgetWindow.showInactive();
    } else if (previousPrefs.widgetVisible && !prefs.widgetVisible) {
      widgetWindow.hide();
    }
  }

  broadcastState();
  return snapshotWithReminderHistory();
}

async function refreshQuota(options = {}){
  if(refreshing){
    if(options.forceSupplemental)queuedRefresh={forceSupplemental:true,eventOnly:!!options.eventOnly&&(queuedRefresh?.eventOnly??true)};
    return snapshotWithReminderHistory();
  }
  refreshing=true;
  try{return await performRefresh(options);}
  finally{
    refreshing=false;
    const next=queuedRefresh;
    queuedRefresh=null;
    if(next&&!quitting)queueMicrotask(()=>refreshQuota(next).catch(()=>{}));
  }
}
async function performRefresh(options) {
  if (!options.eventOnly) connections.refresh();
  if (readyState.isRefreshing) return snapshotWithReminderHistory();
  readyState.isRefreshing = true;
  broadcastState();
  let snapshot;
  try {
    snapshot = await readyState.refresh(options);
  } catch {
    readyState.isRefreshing = false;
    readyState.status = "usageUnavailable";
    broadcastState();
    return readyState.snapshot();
  }
  if(snapshot.status!=="available"&&!options.eventOnly&&automation.view(readyState.resetAccount).enabled)
    await observeCheck("unavailable");
  if (snapshot.status === "available" && reminderStore) {
    reminderStore.selectAccount(readyState.owner);
    snapshot = readyState.preserveKnownManualResetExpirations(
      reminderStore.knownManualResetExpirations()
    );
    const account=readyState.resetAccount,owner=readyState.owner;
    const reminderBatch = reminderStore.prepare(snapshot.quota,new Date(),snapshot.prefs.expiryEnabled?snapshot.prefs.expiryHours:[]);
    const deliveredEvents = await deliverReminderNotifications(reminderBatch.events, snapshot.prefs.language,owner);
    if (account !== readyState.resetAccount||owner!==readyState.owner) return readyState.snapshot();
    reminderStore.commit(reminderBatch, deliveredEvents);
    for(const item of model.rows(snapshot,Date.now(),true).find(r=>r.id==="codex")?.items||[]){
      if(Number.isFinite(item.ratio)&&item.ratio<recoveries.get(item.unit)?.ratio-1e-6){
        recoveries.get(item.unit).notification.close();recoveries.delete(item.unit);
        const record=readingAlerts.history.find(r=>r.owner===readyState.owner&&r.kind==="recovered"&&r.unit===item.unit&&r.status==="delivered");
        if(record){record.status="withdrawn";readingAlerts.save();}
      }
    }
    checkAlerts("codex");
    if (!options.eventOnly && automation.view(account).enabled) {
      const success=await automation.tick(account,()=>!quitting&&readyState.resetAccount===account,async()=>{
        const token=await readyState.tokenStore.loadToken();
        return token && {...token,account:token.accountID||require("./services/oauth").accountIDFromToken(token.accessToken)};
      });
      const autoStatus=automation.view(account).status;
      if(account===readyState.resetAccount)await observeCheck(autoStatus);
      if(success && account===readyState.resetAccount){
        if(Notification.isSupported()) new Notification({title:"ReadyCheck",body:snapshot.prefs.language==="en"?"Codex reset credit redeemed":"Codex 重置卡已使用"}).show();
        scheduleRateLimitEventRefresh();
      }
    }
  }
  broadcastState();
  return readyState.snapshot();
}

async function deliverReminderNotifications(events, language,owner) {
  if (!Notification.isSupported()) {
    return [];
  }

  const deliveredEvents = [];
  for (const event of events) {
    if(owner&&owner!==readyState.owner)break;
    if(event.type==="manualResetExpiring"&&(!readyState.prefs.expiryEnabled||!readyState.prefs.expiryHours.includes(event.leadHours)))continue;
    const delivered = await new Promise((resolve) => {
      const notification = new Notification(reminderCopy(event, language));
      let settled = false;
      const finish = (value) => {
        if (settled) {
          return;
        }
        settled = true;
        resolve(value);
      };
      notification.on("click", () => navigate(event.type==="resetCheck"?"settings":"notifications"));
      if(event.type==="resetCheck")warnings.set(event.owner,notification);
      if(event.type==="recovered")recoveries.set(event.unit,{notification,ratio:event.ratio,owner:readyState.owner});
      notification.once("show", () => finish(true));
      notification.once("failed", () => finish(false));
      try {
        notification.show();
      } catch {
        finish(false);
      }
      setTimeout(() => finish(false), 3000);
    });
    if (delivered) {
      deliveredEvents.push(event);
    }
  }
  return deliveredEvents;
}

async function deliverTestNotification(language) {
  if (!Notification.isSupported()) {
    return { delivered: false, supported: false };
  }
  const isEnglish = language === "en";
  const delivered = await new Promise((resolve) => {
    const notification = new Notification(isEnglish
      ? { title: "ReadyCheck test notification", body: "If you can see this alert, desktop notifications are visible." }
      : { title: "ReadyCheck 测试通知", body: "看到这条提醒，表示桌面通知可以显示。" });
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    notification.on("click", () => navigate("notifications"));
    notification.once("show", () => finish(true));
    notification.once("failed", () => finish(false));
    try {
      notification.show();
    } catch {
      finish(false);
    }
    setTimeout(() => finish(false), 3000);
  });
  return { delivered, supported: true };
}

function reminderCopy(event, language) {
  const isEnglish = language === "en";
  if(event.type==="resetCheck")return {title:"ReadyCheck · Codex",body:isEnglish?
    "Check reset credit status in Settings.":"请在设置中核对重置卡执行状态。"};
  if (["balance","low","recovered"].includes(event.type)) {
    const title = {
      balance:isEnglish?"DeepSeek balance low":"DeepSeek 余额不足",
      low:isEnglish?"Codex quota low":"Codex 额度即将用完",
      recovered:isEnglish?"Codex quota recovered":"Codex 额度已恢复"
    }[event.type];
    return {title, body:event.unit+" · "+event.value};
  }
  if (event.type === "manualResetExpiring") {
    const expiresAt = new Intl.DateTimeFormat(isEnglish ? "en-US" : "zh-CN", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(new Date(event.expiresAt));
    return isEnglish
      ? { title: "Reset credit expires soon", body: `Reset ${event.index} expires within ${event.leadHours} hours: ${expiresAt}` }
      : { title: "重置卡即将到期", body: `第 ${event.index} 次重置额度将在 ${event.leadHours} 小时内到期：${expiresAt}` };
  }
  return isEnglish
    ? { title: "Codex Credits are now in use", body: "Your Codex quota is exhausted. Current usage is now consuming Credits." }
    : { title: "已开始使用 Codex Credits", body: "Codex 额度已用尽，当前使用已开始消耗 Credits。" };
}

async function beginOAuth() {
  await startOAuthCallbackServer().catch(()=>{});
  try {
    const { authorizationURL, snapshot } = readyState.beginOAuth();
    broadcastState();
    await shell.openExternal(authorizationURL);
    return snapshot;
  } catch (error) {
    stopOAuthCallbackServer();
    throw error;
  }
}

async function disconnectAccount() {
  const snapshot = await readyState.disconnect();
  for(const entry of recoveries.values())entry.notification.close();
  recoveries.clear();
  stopOAuthCallbackServer();
  broadcastState();
  return snapshot;
}

function startOAuthCallbackServer() {
  if (oauthCallbackServer) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (request, response) => {
      const requestURL = new URL(request.url, "http://localhost:1455");
      if (requestURL.pathname !== "/auth/callback") {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Not found");
        return;
      }

      try {
        await readyState.completeOAuth(requestURL.toString());
        broadcastState();
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(buildOAuthResultPage(readyState.prefs.language==="en"?"Authorization complete. Return to ReadyCheck.":"ReadyCheck 授权完成，可以回到应用。"));
        refreshQuota({forceSupplemental:true}).catch(()=>{});
      } catch (error) {
        readyState.status = "authorizationFailed";
        broadcastState();
        response.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        response.end(buildOAuthResultPage(readyState.prefs.language==="en"?"Authorization failed. Try again in ReadyCheck.":"授权失败，请返回 ReadyCheck 重试。"));
      } finally {
        stopOAuthCallbackServer();
      }
    });

    server.once("error", reject);
    server.listen(1455, "localhost", () => {
      oauthCallbackServer = server;
      resolve();
    });
  });
}

function stopOAuthCallbackServer() {
  if (!oauthCallbackServer) {
    return;
  }
  oauthCallbackServer.close();
  oauthCallbackServer = null;
}

function buildOAuthResultPage(message) {
  return `<!doctype html><html lang="${readyState.prefs.language}"><meta charset="utf-8"><title>ReadyCheck</title><body style="font-family:system-ui;padding:32px;background:#111827;color:#f9fafb"><h1>ReadyCheck</h1><p>${message}</p></body></html>`;
}

function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


function scheduleRefresh() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
  }

  refreshTimer = setInterval(() => {
    if (!readyState.isRefreshing) refreshQuota().catch(() => {});
  }, AUTO_REFRESH_INTERVAL_MS);
}

function scheduleRateLimitEventRefresh() {
  if (rateLimitEventTimer) {
    clearTimeout(rateLimitEventTimer);
  }
  rateLimitEventTimer = setTimeout(() => {
    rateLimitEventTimer = null;
    if (!readyState) return;
    if (readyState.isRefreshing) {
      scheduleRateLimitEventRefresh();
      return;
    }
    refreshQuota({ forceSupplemental: true, eventOnly:true }).catch(() => {});
  }, 350);
}

function registerIpc() {
  ipcMain.handle("readycheck:oauth-result",async(event,url)=>{
    if(event.sender!==mainWindow?.webContents||!readyState.oauthSession)return false;
    if(url===null){
      readyState.oauthSession=null;
      readyState.status=readyState.connected?"connected":"notConnected";
      stopOAuthCallbackServer();broadcastState();return true;
    }
    try{
      const target=new URL(url);
      if(target.origin!=="http://localhost:1455"||target.pathname!=="/auth/callback")return false;
      await readyState.completeOAuth(target.href);
      stopOAuthCallbackServer();broadcastState();
      refreshQuota({forceSupplemental:true}).catch(()=>{});
      return true;
    }catch{return false;}
  });
  ipcMain.handle("readycheck:update",(_event,action)=>{
    if(action==="check")return checkVersion(true);
    if(action==="skip"&&updateNotice?.startsWith("v"))updatePrefs({skippedVersion:updateNotice});
    updateNotice=null;broadcastState();
  });
  ipcMain.handle("readycheck:billing",()=>shell.openExternal("https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform"));

  ipcMain.on("readycheck:capsule", (event,action)=>{
    if(event.sender===taskbar?.win.webContents)return taskbar.handle(action);
    if (event.sender === widgetWindow?.webContents) action==="menu"?capsuleMenu():capsule.handle(action);
  });
  ipcMain.handle("readycheck:service", async (event,id,action,value)=>{
    if(action==="refresh"&&[widgetWindow?.webContents,taskbar?.win.webContents].includes(event.sender))
      return connections.act(id,action);
    if (event.sender !== mainWindow?.webContents) return;
    try {
      await connections.act(id,action,value);
    } finally {
      // A failed profile clear must not re-enable the disconnected service on restart.
      updatePrefs({customCLI:connections.customCLI,tripoEnabled:connections.enabled.tripo,museEnabled:connections.enabled.muse,claudeEnabled:connections.enabled.claude});
    }
  });
  ipcMain.handle("readycheck:auto-reset", async (event,on)=>{
    const account=readyState.resetAccount;
    if(!account||event.sender!==mainWindow?.webContents||typeof on!=="boolean")return;
    let oauth=false;
    if(on){
      const en=readyState.prefs.language==="en";
      const answer=await require("./platform").dialog.showMessageBox(mainWindow,{
        type:"warning",buttons:en?["Cancel","Local CLI","ReadyCheck OAuth"]:["取消","本机 CLI","ReadyCheck OAuth"],defaultId:0,cancelId:0,
        message:en?"Allow automatic use of expiring reset credits?":"允许自动使用即将到期的重置卡？",
        detail:en?"ReadyCheck can spend a real reset credit in its last hour on the current Codex account, even if quota remains. This cannot be undone.":"ReadyCheck 会在当前 Codex 账号的重置卡到期前一小时内自动用卡，即使尚有额度。操作无法撤销。"
      });
      if(![1,2].includes(answer.response)||readyState.resetAccount!==account)return;
      oauth=answer.response===2;
    }
    try{automation.enable(account,on,oauth);if(!on)await observeCheck("off");}finally{broadcastState();}
  });
  ipcMain.handle("readycheck:get-state", () => snapshotWithReminderHistory());
  ipcMain.handle("readycheck:refresh", () => refreshQuota({ forceSupplemental: true }));
  ipcMain.handle("readycheck:begin-oauth", () => beginOAuth());
  ipcMain.handle("readycheck:disconnect", () => disconnectAccount());
  ipcMain.handle("readycheck:update-prefs", (_event, partial) => updatePrefs(partial));
  ipcMain.handle("readycheck:show-main-window", (_event,page,id) => navigate(page||"overview",id));
  ipcMain.handle("readycheck:reset-widget-position", () => placeWidgetNearBottomRight());
  ipcMain.handle("readycheck:test-notification", () => deliverTestNotification(readyState.prefs.language));
  ipcMain.handle("readycheck:open-notification-settings", () => {
    shell.openExternal("ms-settings:notifications");
  });
  ipcMain.handle("readycheck:open-release-page", () => {
    shell.openExternal("https://github.com/whnnick/readycheck/releases/latest");
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(async () => {
  app.on("second-instance",showMainWindow);
  if(isWindows)app.setAppUserModelId("com.readycheck.app");
  if (!isWindows) {
    console.warn("ReadyCheck Windows preview is intended to run on Windows.");
  }

  const userDataPath = app.getPath("userData");
  prefsStore = new PrefsStore(userDataPath);
  reminderStore = new QuotaReminderStore(userDataPath);
  readyState = new ReadyCheckState(prefsStore.load(), {
    tokenStore: new EncryptedTokenStore(userDataPath),
    oauthClient: new CodexOAuthClient({ fetchImpl: net.fetch }),
    usageClient: new CodexUsageClient({ fetchImpl: net.fetch }),
    appServerClient: new CodexAppServerClient(),
    historyStore: new QuotaHistoryStore(userDataPath)
  });
  checkWarning=new (require("./services/check-warning").CheckWarning)(userDataPath);
  readingAlerts = new ReadingAlerts(userDataPath);
  automation=new (require("./services/automation").Automation)(userDataPath);
  connections = new Connections(userDataPath,readyState.prefs,(id,reset)=>{
    if (reset) {
      readingAlerts.clearBalance();
      updatePrefs({balanceLimits:{}});
    }
    if (id==="deepseek"&&!connections.data[id]?.error) checkAlerts(id);
    broadcastState();
  });
  registerIpc();
  await readyState.reloadConnectionStatus();
  createTray();
  if(!isWindows || !process.argv.includes(loginArgs[0])) showMainWindow();
  scheduleSnooze();
  createWidgetWindow();
  if(isWindows) createTaskbar();
  if (connections.enabled.muse) connections.openMuse(false);
  const {screen} = require("./platform");
  for (const event of ["display-removed","display-metrics-changed"]) {
    screen.on(event,()=>capsule?.active ? capsule.sync(snapshotWithReminderHistory()) : clampWidgetToWorkArea());
  }
  scheduleRefresh();
  if(isWindows){
    watcher=require("./fullscreen").monitor(value=>{
      if(!quitting&&fullscreen!==value){fullscreen=value;broadcastState();}
    });
    if(readyState.prefs.autoUpdates)checkVersion();
    setInterval(()=>{if(readyState.prefs.autoUpdates)checkVersion();},86400000);
  }
  require("./platform").powerMonitor.on("resume",()=>{
    const deadline=readyState.prefs.snoozeUntil;
    if(deadline && deadline<=Date.now())updatePrefs({snoozeUntil:0});
    else if(deadline)scheduleSnooze();
    refreshQuota({forceSupplemental:true}).catch(()=>{});
  });
  rateLimitMonitor = new CodexAppServerRateLimitMonitor();
  rateLimitMonitor.start(scheduleRateLimitEventRefresh);
  refreshQuota({ forceSupplemental: true }).catch(() => {});
});

app.on("window-all-closed", () => {
  // Keep the tray app alive when the main window is closed.
});

app.on("before-quit", () => {
  quitting = true;
  clearTimeout(mainRetry);
  watcher?.kill();
  if (refreshTimer) {
    clearInterval(refreshTimer);
  }
  if (rateLimitEventTimer) {
    clearTimeout(rateLimitEventTimer);
  }
  taskbar?.stop();
  connections?.studio.stop(false);
  connections?.closeMuse();
  connections?.stopSession();
  rateLimitMonitor?.stop();
  stopOAuthCallbackServer();
});
