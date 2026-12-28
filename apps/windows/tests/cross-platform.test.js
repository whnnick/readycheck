"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {join}=require("node:path");
const dir=fs.mkdtempSync(join(require("node:os").tmpdir(),"rc-parity-"));
const {normalizePrefs}=require("../src/services/prefs-store");
const {ReadingAlerts}=require("../src/services/reading-alerts");
const {QuotaReminderStore}=require("../src/services/reminder-store");
const {Automation}=require("../src/services/automation");
const {ReadyCheckState}=require("../src/services/app-state");
const {newer}=require("../src/services/updates");
const {comparisons,decrease,pace,rows}=require("../src/capsule-model");
async function run(){
  const now=Date.now(), iso=t=>new Date(t).toISOString(), resetAt=iso(now+7200000);
  const day=i=>iso(now-i*86400000).slice(0,10);
  const data=Array.from({length:15},(_,i)=>({startDate:day(i),tokens:i}));
  assert.deepEqual(comparisons(data,now),[[0,1],[28,77]]);
  assert.deepEqual(comparisons([...data,data[1]],now),[[0,null],[null,77]]);
  const a={timestamp:now-60000,index:1,ratio:.8,resetAt},b={...a,timestamp:now,index:2,ratio:.6};
  for(const change of [{resetAt:null},{index:3},{timestamp:a.timestamp},{ratio:null},{timestamp:now+600000}])
    assert.equal(decrease(a,{...b,...change},0,now+600000),null);
  assert.equal(decrease(a,b,now,now),null);
  assert.equal(decrease(a,{...b,ratio:.9},0,now),0);
  const quotaHistory=Array.from({length:7},(_,i)=>({recordedAt:iso(now-(6-i)*300000),
    values:[{windowID:"five",resetAt,remainingRatio:.9-i*.05}]}));
  const state={connected:true,quotaHistory,status:"available",lastRefreshAt:iso(now),prefs:normalizePrefs({codexPeriod:"7d"}),
    quota:{allowed:true,windows:[{id:"five",labelKey:"quota.window.codex.5h",resetAt,remainingRatio:.6}]}};
  assert.equal(rows(state,now)[0].value,"—");
  assert.equal(pace(state,now).safe,false);
  assert.equal(pace(state,now+121000),null);
  quotaHistory[2].values=[];
  assert.equal(pace(state,now),null);
  for(const minutes of [15,30,60]){
    const snoozeUntil=now+minutes*60000;
    assert.equal(normalizePrefs({snoozeUntil}).snoozeUntil,snoozeUntil);
  }
  assert.equal(normalizePrefs({snoozeUntil:now-1}).snoozeUntil,0);
  const {CheckWarning}=require("../src/services/check-warning");
  const warning=new CheckWarning(dir);
  let deliveries=0,withdrawals=0;
  const warn=(ms,status="unavailable")=>warning.observe("A",status,async()=>++deliveries>1,()=>withdrawals++,now+ms);
  await warn(0);await warn(60000);await warn(119999);
  assert.equal(deliveries,0);
  await warn(120000);await warn(180000);await warn(240000);
  assert.equal(deliveries,2);
  await warn(300000,"waiting");assert.equal(withdrawals,1);
  assert.equal(new CheckWarning(dir).history("A")[0].status,"withdrawn");
  assert.deepEqual(warning.history("B"),[]);
  const expiry=new QuotaReminderStore(dir);
  const card={manualResetExpirations:[iso(now+36000000)]};
  expiry.evaluate(card,new Date(now));
  expiry.selectAccount("A");
  assert.equal(expiry.legacyHistory().length,1);
  assert.equal(expiry.history().length,0);
  assert.equal(expiry.prepare(card,new Date(now),[]).events.length,0);
  const batch=expiry.prepare(card,new Date(now),[24,48]);
  assert.equal(batch.events[0].leadHours,24);
  expiry.commit(batch,batch.events);
  expiry.selectAccount("B");
  assert.equal(expiry.history().length,0);
  expiry.selectAccount("A");
  assert.equal(expiry.history().length,1);
  const events=[];
  const read=(ratio,ok=true,owner="A",recovery=true)=>new ReadingAlerts(dir).check(
    [{id:"codex",items:[{windowID:"five",unit:"5h",ratio,resetAt}]}],
    {lowPercent:10,recovery},owner,async event=>{events.push(event.type);return ok;});
  await read(.2);await read(.08,false);await read(.07);await read(.12);await read(.08);
  await read(.25,true,"B");await read(.9,true,"A",false);
  assert.deepEqual(events,["low","low","recovered"]);
  const token={accountID:"A",email:"same@example.com",expiresAt:iso(now+3600000)};
  const server={email:token.email,accountID:"B",tokenUsage:{summary:{lifetimeTokens:7}},
    rateLimits:[{limitID:"extra",primary:{usedPercent:25,durationMinutes:300}}]};
  let fail=false;
  const app=new ReadyCheckState({},{
    tokenStore:{loadToken:async()=>token},oauthClient:{},
    appServerClient:{readAccountSnapshots:async()=>[server]},
    usageClient:{fetchUsage:async()=>{
      if(fail)throw Error("offline");
      return {rate_limit:{allowed:true,primary_window:{used_percent:20,limit_window_seconds:18000}}};
    }}
  });
  const first=await app.refresh();
  assert.equal(first.quota.tokenUsage,null);
  assert.equal(first.quota.windows.length,1);
  fail=true;
  const stale=await app.refresh();
  assert.equal(stale.status,"usageUnavailable");
  assert.equal(stale.lastRefreshAt,first.lastRefreshAt);
  assert.equal(stale.quota.windows.length,1);
  fail=false;server.accountID="A";
  const same=await app.refresh();
  assert.equal(same.quota.windows.length,2);
  assert.equal(same.quota.tokenUsage.summary.lifetimeTokens,7);
  let called=0;
  const task=new Automation(dir,async(fn,auth)=>{
    called++;
    assert.equal(auth.account,"A");
    return fn(async method=>method==="account/read"?{}:{accountId:"A",rateLimitResetCredits:{credits:[]}});
  });
  task.enable("A",true,true);
  const check=account=>task.tick("A",()=>true,async()=>({account,accessToken:"fixture-only",expiresAt:token.expiresAt}));
  await check("B");assert.equal(called,0);
  await check("A");assert.equal(task.view("A").status,"empty");
  assert(!fs.readFileSync(task.file,"utf8").includes("fixture-only"));
  assert(newer("v0.10.0","0.9.9"));
  assert(!newer("v0.8.2","0.8.3-dev.1"));
  assert.throws(()=>newer("v0.8.3-beta","0.8.2"));
  console.log("Cross-platform quota, account, automation, snooze and reminder regressions passed");
}
run().finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
