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
  state.quota.windows[0].id="h5";
  state.quotaHistory=[0.52,0.48,0.38].map((remainingRatio,i)=>({
    recordedAt:new Date(Date.now()-(2-i)*300000).toISOString(),values:[{windowID:"h5",remainingRatio}]}));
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
  assert.equal(await main.webContents.executeJavaScript('document.querySelectorAll(".connection").length'),5);
  assert.deepEqual(await run('[...document.querySelectorAll(".meter strong")].map(b=>b.textContent)'),["38%","70%","6.72"]);
  assert.equal(await run('rail.offsetHeight'),204);
  async function capture(name) {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir,name+".png"),img.toPNG());
  }
  console.log(dir);
  await capture("collapsed");
  assert.equal(await run('document.querySelectorAll(".dual").length'),1);
  const inspect=code=>main.webContents.executeJavaScript(code);
  const note=patch=>inspect("render({...currentState,prefs:{...currentState.prefs,taskbarVisible:true},..."+JSON.stringify(patch)+"});byID('taskbarNote').hidden?'':byID('taskbarNote').textContent");
  assert.match(await note({taskbarReason:"probe"}),/重试|Retrying/);
  assert.match(await note({taskbarReason:"space"}),/空位不足|No room/);
  assert.match(await note({taskbarReason:"position"}),/自动隐藏|auto-hide/);
  assert.match(await note({snoozed:true}),/全屏|fullscreen/);
  assert.equal(await note({snoozed:false,taskbarReason:null}),"");
  await inspect('render({...currentState,prefs:{...currentState.prefs,taskbarVisible:false}})');
  assert.equal(await inspect('go({page:"overview",id:"deepseek"});byID("insight").innerText.includes("6.72") && document.querySelector(".quota-card").hidden'),true);
  assert.equal(await inspect('go({page:"alerts"});byID("alerts").open && byID("alertOptions").querySelectorAll("input").length'),6);
  assert.equal(await inspect('go({page:"overview",id:"codex"});document.querySelector(".quota-card").hidden'),false);
  assert.equal(await inspect('consumedPercent(historySeries(currentState.quotaHistory)[0],Date.now()-3600000)'),14);
  assert.equal(await inspect('consumedPercent(historySeries(currentState.quotaHistory.map((s,i)=>({...s,values:[{...s.values[0],resetAt:i}]})))[0],Date.now()-3600000)'),null);
  assert.equal(await inspect('render({...currentState,quota:{...currentState.quota,tokenUsage:{dailyBuckets:[]}}});usageDataMode'),"official");
  assert.equal(await inspect('byID("switchUsage").click();usageDataMode'),"local");
  await inspect('render({...currentState,quota:{...currentState.quota,tokenUsage:null}})');

  await main.webContents.executeJavaScript('render({...currentState,prefs:{...currentState.prefs,language:"en"}})');
  for(const page of ["usage","settings","notifications","overview"]){
    const chinese=await main.webContents.executeJavaScript(`document.querySelector('#side [data-page="${page}"]').click(); document.body.innerText.split("\\n").filter(line=>/[一-鿿]/.test(line)&&line!=="中文")`);
    assert.deepEqual(chinese,[]);
  }
  await main.webContents.executeJavaScript('render({...currentState,prefs:{...currentState.prefs,language:"zh-CN"}})');
  for (const [page,selector] of [["usage",".usage-card"],["notifications",".notification-history-card"],["settings",".settings-grid"],["overview",".quota-card"]]) {
    const visible = await main.webContents.executeJavaScript(`document.querySelector('#side [data-page="${page}"]').click(); document.querySelector('${selector}').offsetHeight>0`);
    assert.equal(visible,true);
  }
  await wait(300);
  assert.equal(await main.webContents.executeJavaScript("document.body.dataset.page"),"overview");
  const mainShot=await main.webContents.capturePage();
  fs.writeFileSync(path.join(dir,"main.png"),mainShot.resize({width:790}).toPNG());
  await run('document.querySelector(".meter").dispatchEvent(new PointerEvent("pointerover",{bubbles:true}))');
  await wait(480);
  assert.equal(win.getBounds().width,376);
  await run('document.querySelector(".meter").click()');
  await wait(100);
  assert.equal(await run('!!pinned'),false);
  await run('reading.querySelector("[data-op=pin]").click()');
  assert.equal(await run('pinned'),true);
  await run('rail.querySelector("[data-id=muse]").dispatchEvent(new PointerEvent("pointerover",{bubbles:true}))');
  await wait(450);
  assert.equal(await run('selected'),"codex");
  assert.match(await run('reading.innerText'),/已用 62%/);
  assert.equal(await run('reading.querySelectorAll(".mini-trend i").length'),12);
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
  const script=fs.readFileSync(path.join(source,"src/TripoStudio.js"),"utf8");
  assert.equal(script,fs.readFileSync(path.resolve(__dirname,"../../../Sources/ReadyCheckApp/Resources/TripoStudio.js"),"utf8"));
  const fixture=new BrowserWindow({show:false,width:900,height:640,webPreferences:{sandbox:true}});
  await fixture.loadURL("data:text/html,<body></body>");
  const evaluate=code=>fixture.webContents.executeJavaScriptInIsolatedWorld(1001,[{code}]);
  assert.equal(await evaluate(script),null);
  for (const [html,expected] of [
    ['<header><button>1,250 credits</button></header>',1250],
    ['<header><span class="credit-balance">0</span></header>',0],
    ['<button>剩余积分 12.50</button>',12.5],
    ['<button>Sign in</button><header><span>200 credits</span></header>',null],
    ['<header><span>50 credits</span><span>10 credits</span></header>',null],
    ['<header><button>200 credits / month</button></header>',null],
    ['<div hidden data-testid="credits">1000</div>',null],
    ['<article><button>100 credits</button></article>',null]
  ]){
    const result=await evaluate("document.body.innerHTML="+JSON.stringify(html)+";"+script.replace("location.origin","'https://studio.tripo3d.ai'"));
    assert.equal(result?.value??null,expected);
  }
  state.services.tripo={connected:true,at:Date.now(),balances:[{value:"0",unit:"pts"}]};
  state.services.claude={connected:true,windows:[{unit:"5h",remainingRatio:.55}]};
  capsule.sync(state);
  win.webContents.send("readycheck:state",state);
  await wait(300);
  assert.equal(await run('rail.offsetHeight'),320);
  assert.equal(await run('rail.querySelector("[data-id=tripo] strong").textContent'),"0");
  await capture("five");
  state.prefs.widgetDisplayMode="solo";
  state.prefs.soloService="muse";
  capsule.handle("reset");
  capsule.sync(state);
  win.webContents.send("readycheck:state",state);
  await wait(180);
  assert.equal(await run('rail.querySelectorAll(".meter").length'),1);
  assert.equal(await run('rail.querySelector(".meter").dataset.id'),"muse");
  assert.equal(win.getBounds().width,88);
  await capture("solo");
  state.prefs.widgetDisplayMode="compact";
  capsule.sync(state);
  win.setSize(330,220);
  win.webContents.send("readycheck:state",state);
  await wait(180);
  assert.equal(await run('document.querySelector("#widgetRoot").offsetWidth'),330);
  assert.equal(await run('document.querySelector("#quotaContent").firstElementChild.textContent'),"Codex");
  await capture("compact");
  state.prefs.taskbarVisible=true;
  state.prefs.widgetVisible=false;
  state.prefs.widgetDisplayMode="detailed";
  state.prefs.hiddenServices=["claude","tripo"];
  const bar=new BrowserWindow({...options,width:228,height:48});
  await bar.loadFile(path.join(source,"src/widget.html"),{query:{placement:"bottom"}});
  const bottom=code=>bar.webContents.executeJavaScript(code);
  await wait(250);
  assert.deepEqual(await bottom('[...rail.querySelectorAll("button")].map(b=>b.dataset.id)'),["codex","muse","deepseek"]);
  assert.equal(await bottom("rail.scrollWidth"),228);
  bar.showInactive();
  await wait(150);
  fs.writeFileSync(path.join(dir,"taskbar.png"),(await bar.webContents.capturePage()).toPNG());
  bar.setSize(330,408);
  bar.webContents.send("readycheck:layout",{bottom:true,x:0,height:48});
  await bottom('rail.querySelector(".meter").click()');
  await wait(160);
  assert.equal(await bottom('reading.getBoundingClientRect().bottom<=rail.getBoundingClientRect().top && !reading.hidden'),true);
  assert.equal(await bottom('rail.getBoundingClientRect().bottom'),408);
  assert.equal(await bottom('reading.querySelector("section").scrollHeight<=reading.querySelector("section").clientHeight'),true);
  fs.writeFileSync(path.join(dir,"taskbar-open.png"),(await bar.webContents.capturePage()).toPNG());
  console.log("Capsule UI, bottom strip and Studio credit checks passed");
  app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
