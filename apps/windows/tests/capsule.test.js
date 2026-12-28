"use strict";
const assert = require("node:assert/strict");
const { rows, place, deepSeek, muse, claude } = require("../src/capsule-model");
const { normalizePrefs } = require("../src/services/prefs-store");
const prefs = normalizePrefs({ widgetDisplayMode: "minimal" });
assert.equal(prefs.widgetDisplayMode, "capsule");
assert.equal(normalizePrefs({widgetDisplayMode:"detailed"}).widgetDisplayMode, "detailed");
const now = 1800000000000;
const state = { prefs, connected:true, quota:{windows:[
  {remainingRatio:.38, labelKey:"quota.window.codex.5h"},
  {remainingRatio:.7, labelKey:"quota.window.codex.7d"}
]}, services:{
  claude:{connected:false},
  muse:muse({usage:{percentUsed:30, resetsAt:now/1000+500}}, now),
  deepseek:deepSeek({balance_infos:[{currency:"CNY",total_balance:"6.72"}]}, now)
}};
assert.deepEqual(rows(state,now).map(r=>[r.id,r.value,r.unit]), [
  ["codex","38%","5h"],["muse","70%","7d"],["deepseek","6.72","CNY"]
]);
state.services.claude=claude({five_hour:{used_percentage:0,resets_at:now/1000+1}},now);
assert.deepEqual(rows(state,now).map(r=>r.id),["codex","claude","muse","deepseek"]);
assert.equal(rows(state,now+2000)[1].value,"—");
assert.equal(rows(state,now+301000)[2].value,"—");
state.connected=false;
state.prefs.hiddenServices=["claude","muse","deepseek"];
assert.deepEqual(rows(state,now),[]);
assert.throws(()=>deepSeek({balance_infos:[{currency:"USD",total_balance:""}]}));
assert.throws(()=>muse({usage:{percentUsed:101}}));
const area={x:-1280,y:0,width:1280,height:720};
assert.deepEqual(place({x:-52,y:680},3,area,true),{x:-48,y:516});
assert.deepEqual(place({x:-3000,y:-500},2,area),{x:-1280,y:0});
console.log("Capsule service, expiry and placement tests passed");

const {ReadingAlerts} = require("../src/services/reading-alerts");
const {QuotaHistoryStore} = require("../src/services/history-store");
const {ReadyCheckState} = require("../src/services/app-state");
const fs = require("node:fs");
const path = require("node:path");
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(),"readycheck-alerts-"));
async function verify() {
  const historyStore = new QuotaHistoryStore(dir);
  const app = new ReadyCheckState(prefs,{historyStore});
  app.applyToken({accountID:"example-a"});
  const file = historyStore.filePath;
  app.applyToken({accountID:"example-b"});
  assert.notEqual(file,historyStore.filePath);
  assert.equal(app.quotaHistory.length,0);
  app.applyToken({accountID:"example-a"});
  assert.equal(file,historyStore.filePath);
  const values = new ReadingAlerts(dir);
  const sent = [];
  const notify = async e=>{sent.push(e.type);return true;};
  const test = ratio=>values.check([
    {id:"codex",items:[{unit:"5h",ratio,resetAt:"2029-01-01T00:00:00Z"}]},
    {id:"deepseek",items:[{unit:"CNY",value:"2.25"}]}
  ],{lowPercent:10,balanceLimits:{CNY:3}},app.owner,notify);
  await test(.08);
  assert.deepEqual(sent,["balance"]);
  await test(.2);
  await test(.07);
  await test(.2);
  await test(.07);
  await test(0);
  await test(.95);
  assert.deepEqual(sent,["balance","recovered","low","recovered","recovered"]);
  assert.equal(new ReadingAlerts(dir).history.length,5);
  state.connected=true;
  state.prefs.codexPeriod="7d";
  assert.equal(rows(state,now)[0].value,"70%");
  console.log("Account isolation, alert cycles and window selection passed");
}
verify().finally(()=>fs.rmSync(dir,{recursive:true,force:true}));

{
  const {hourlyUsage}=require("../src/capsule-model");
  const now=Date.now();
  const sample=(minutes,remainingRatio,resetAt="A")=>({recordedAt:now-minutes*60000,values:[{windowID:"5h",remainingRatio,resetAt}]});
  const bins=hourlyUsage([sample(62,1),sample(30,.95),sample(8,.9),sample(7,.89,"B"),
    sample(4,.86,"B"),sample(1,.84,"B"),sample(-1,0,"B")],"5h",now);
  assert.equal(bins.length,12);
  assert(bins.slice(0,11).every(value=>value===null));
  assert(Math.abs(bins[11]-.05)<.00001);
  assert(hourlyUsage([sample(2,.9),{recordedAt:now-60000,values:[]},sample(0,.8)],"5h",now).every(n=>n===null));
}
