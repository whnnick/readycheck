"use strict";
const {app,BrowserWindow,ipcMain} = require("electron");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const {normalizePrefs} = require("../src/services/prefs-store");
const {ReadyCheckState} = require("../src/services/app-state");
const model = require("../src/capsule-model");
const source=process.env.READYCHECK_TEST_ASAR || path.resolve(__dirname,"..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(),"readycheck-ui-"));
app.setPath("userData",dir);
app.whenReady().then(async()=>{
  const {CapsuleWindow} = require("../src/capsule-window");
  const state = new ReadyCheckState(normalizePrefs({})).snapshot();
  state.connected=true;
  state.status="available";
  state.recoveryAction="none";
  state.quota.plan="Plus";
  state.lastRefreshAt=new Date().toISOString();
  state.quota.windows=[{labelKey:"quota.window.codex.5h",remainingRatio:.38,resetAt:new Date(Date.now()+7200000).toISOString(),unit:"percent"},
    {labelKey:"quota.window.codex.7d",remainingRatio:.8,resetAt:new Date(Date.now()+360000000).toISOString(),unit:"percent"}];
  state.services={muse:model.muse({usage:{percentUsed:30}}),
    deepseek:model.deepSeek({balance_infos:[{total_balance:"6.72",currency:"CNY"}]})};
  ipcMain.handle("readycheck:get-state",()=>state);
  const options={frame:false,show:false,transparent:true,webPreferences:{
    preload:path.join(source,"src/preload.js"),sandbox:true,contextIsolation:true}};
  const win=new BrowserWindow({...options,width:48,height:204,resizable:false});
  let saved;
  const capsule=new CapsuleWindow(win,position=>{saved=position;});
  ipcMain.on("readycheck:capsule",(_,action)=>capsule.handle(action));
  const main=new BrowserWindow({...options,width:880,height:680});
  const errors=[];
  for (const w of [win,main]) w.webContents.on("console-message",d=>{if(d.level==="error") errors.push(d.message);});
  await main.loadFile(path.join(source,"src/renderer.html"));
  await win.loadFile(path.join(source,"src/widget.html"));
  capsule.sync(state);
  const run=code=>win.webContents.executeJavaScript(code);
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  await wait(400);
  assert.deepEqual(errors,[]);
  assert.equal(await main.webContents.executeJavaScript('document.querySelectorAll(".connection").length'),4);
  assert.deepEqual(await run('[...document.querySelectorAll(".meter strong")].map(b=>b.textContent)'),["38%","70%","6.72"]);
  assert.equal(await run('rail.offsetHeight'),204);
  async function capture(name) {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir,name+".png"),img.toPNG());
  }
  console.log(dir);
  await capture("collapsed");
  for (const [page,selector] of [["usage",".usage-card"],["notifications",".notification-history-card"],["settings",".settings-grid"],["overview","#connections"]]) {
    const visible = await main.webContents.executeJavaScript(`document.querySelector('#side [data-page="${page}"]').click(); document.querySelector('${selector}').offsetHeight>0`);
    assert.equal(visible,true);
  }
  await wait(300);
  assert.equal(await main.webContents.executeJavaScript("document.body.dataset.page"),"overview");
  const mainShot=await main.webContents.capturePage();
  fs.writeFileSync(path.join(dir,"main.png"),mainShot.resize({width:790}).toPNG());
  await run('document.querySelector(".meter").dispatchEvent(new PointerEvent("pointerover",{bubbles:true}))');
  await wait(350);
  assert.equal(win.getBounds().width,376);
  await run('document.querySelector(".meter").click()');
  await wait(100);
  assert.equal(await run('pinned'),true);
  await capture("detail");
  await run('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))');
  await wait(150);
  assert.equal(win.getBounds().width,48);
  capsule.handle("start");
  capsule.handle("end");
  assert.deepEqual(saved,capsule.point);
  const pos={...saved};
  capsule.point=null;
  state.prefs.position=saved;
  capsule.sync(state);
  assert.deepEqual(capsule.point,pos);
  state.prefs.hiddenServices=Object.keys(model.names);
  capsule.sync(state);
  assert.equal(win.isVisible(),false);
  state.prefs.hiddenServices=[];
  capsule.sync(state);
  assert.equal(win.isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log("Capsule UI passed");
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
