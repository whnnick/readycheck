"use strict";
const {app,BrowserWindow,powerMonitor}=require("electron");
const fs=require("node:fs"), path=require("node:path"),assert=require("node:assert/strict");
const {setTimeout:wait}=require("node:timers/promises");
const {PrefsStore}=require("../src/services/prefs-store");
const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"readycheck-shell-"));
const prefs=new PrefsStore(dir);
prefs.save({autoUpdates:false,widgetDisplayMode:"compact",snoozeUntil:Date.now()+60000});
app.setPath("userData",dir);
app.commandLine.appendSwitch("disable-gpu");
const windows=process.platform==="win32";
if(windows)process.argv.push("--readycheck-login");
const errors=[];
app.on("web-contents-created",(_,web)=>web.on("preload-error",(_e,_path,error)=>errors.push(error.message)));
require("../src/main");
async function until(test){
  for(let i=0;i<150;i++){
    const result=await test();
    if(result)return result;
    await wait(100);
  }
  throw Error("Timeout: "+String(test));
}
const find=file=>BrowserWindow.getAllWindows().find(win=>win.webContents.getURL().endsWith(file)&&!win.webContents.isLoadingMainFrame());
app.whenReady().then(async()=>{
  const widget=await until(()=>find("widget.html"));
  if(windows){
    assert.equal(find("renderer.html"),undefined);
    assert.equal(BrowserWindow.getAllWindows().length,2);
    app.emit("second-instance",{},[],dir,{});
  }
  const main=await until(()=>find("renderer.html"));
  await until(()=>main.isVisible());
  const run=code=>main.webContents.executeJavaScript(code);
  await until(()=>run("typeof currentState!=='undefined' && !!currentState"));
  assert(!widget.isVisible());
  assert(await run("currentState.snoozed && !currentState.connected"));
  assert.equal(await run("currentState.automation.enabled"),false);
  await run("window.readyCheck.updatePrefs({widgetVisible:true})");
  await until(()=>widget.isVisible());
  assert.equal(prefs.load().snoozeUntil,0);
  await run('window.readyCheck.updatePrefs({widgetDisplayMode:"capsule"})');
  await until(()=>!widget.isVisible());
  assert.equal(prefs.load().widgetDisplayMode,"capsule");
  const now=Date.now;
  const deadline=now()+60000;
  await run(`window.readyCheck.updatePrefs({snoozeUntil:${deadline}})`);
  powerMonitor.emit("resume");
  assert.equal(prefs.load().snoozeUntil,deadline);
  await until(()=>run("currentState.lastAttemptAt").then(Boolean));
  const first=await run("currentState.lastAttemptAt");
  try {
    Date.now=()=>now()+120000;
    powerMonitor.emit("resume");
  } finally {Date.now=now;}
  assert.equal(prefs.load().snoozeUntil,0);
  await until(()=>run("currentState.lastAttemptAt").then(value=>value&&value!==first));
  await run('go({page:"alerts"})');
  assert(await run('byID("alerts").open'));
  await run('window.readyCheck.updatePrefs({recovery:false,expiryHours:[12]})');
  assert.equal(prefs.load().recovery,false);
  assert.deepEqual(prefs.load().expiryHours,[12]);
  if(windows&&process.env.GITHUB_ACTIONS==="true"&&process.env.RUNNER_ENVIRONMENT==="github-hosted"){
    const initial=await run("window.readyCheck.getState().then(s=>s.loginItem)");
    assert.equal(initial,false);
    try{
      await run('window.readyCheck.updatePrefs({loginItem:true})');
      assert.equal(await run("window.readyCheck.getState().then(s=>s.loginItem)"),true);
    }finally{await run('window.readyCheck.updatePrefs({loginItem:false})');}
    assert.equal(await run("window.readyCheck.getState().then(s=>s.loginItem)"),false);
    console.log("Login registration round trip passed on disposable runner");
  }
  if(windows){
    const {Taskbar,orderProbe}=require("../src/taskbar");
    // Exercise native stacking with two independent windows, without touching Explorer.
    const box={x:30,y:30,width:90,height:48,show:false,frame:false,skipTaskbar:true,alwaysOnTop:true};
    const strip=new BrowserWindow(box),cover=new BrowserWindow(box);
    const hwnd=win=>win.getNativeWindowHandle().readBigUInt64LE().toString();
    const shell=path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
    const exec=require("node:util").promisify(require("node:child_process").execFile);
    const covered=async()=>{
      const code=orderProbe+"\nif (!$canCheckOrder) {exit 1}\n[StripOrder]::Covered([IntPtr]::new([long]"+hwnd(strip)+"),[IntPtr]::new([long]"+hwnd(cover)+"))";
      const result=await exec(shell,["-NoProfile","-NonInteractive","-Command",code],{windowsHide:true,timeout:10000});
      return result.stdout.trim();
    };
    try{
      strip.showInactive();
      cover.showInactive();
      cover.moveTop();
      assert.equal(await covered(),"True");
      const controller=new Taskbar(strip,()=>{});
      controller.width=76;
      const focused=BrowserWindow.getFocusedWindow();
      controller.raise();
      assert.equal(await covered(),"False");
      assert.equal(BrowserWindow.getFocusedWindow(),focused);
      console.log("Native strip stacking and focus passed");
    }finally{cover.destroy();strip.destroy();}
    const raise=Taskbar.prototype.raise;
    let restored=false;
    Taskbar.prototype.raise=function(){restored=true;return raise.call(this);};
    try{
      main.close();
      await until(()=>main.isDestroyed());
      assert(restored,"main window close must request strip recovery");
      assert(!widget.isVisible());
    }finally{Taskbar.prototype.raise=raise;}
  }
  assert.deepEqual(errors,[]);
  console.log("Native shell passed",process.platform,"startup, resume, snooze restore, hidden disconnected capsule, alert preferences");
  app.quit();
}).catch(error=>{console.error(error);app.exit(1);});
setTimeout(()=>app.exit(1),60000).unref();
