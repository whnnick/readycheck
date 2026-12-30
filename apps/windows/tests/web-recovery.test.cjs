"use strict";
const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");

test("Tauri cold start, timeout, retry, isolation and disconnect",async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),"rc-recovery-"));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  t.mock.timers.enable({apis:["setTimeout"]});
  const directory=path.join(base,"state-v2");
  const calls=[];
  const transport={
    sync(method){if(method==="paths")return {base,directory};if(method==="login")throw Error("denied");return "42";},
    send(method,label){calls.push([method,label]);},
    async call(method,label){
      calls.push([method,label]);
      if(method==="read")return label==="tripo"?{value:0}:JSON.stringify({
        actionID:"a".repeat(40),flight:'1:{"subscription":{"usage":{"percentUsed":30}}}'
      });
    }
  };
  require.cache[require.resolve("../host/transport.cjs")]={loaded:true,exports:transport};
  const runtime=require("../host/runtime.cjs");
  let wakes=0;
  runtime.powerMonitor.on("resume",()=>wakes++);
  await runtime.dispatch({event:"resume"});
  await runtime.dispatch({event:"resume"});
  t.mock.timers.tick(999);
  assert.equal(wakes,0);
  t.mock.timers.tick(1);
  assert.equal(wakes,1);
  await runtime.dispatch({event:"resume"});
  t.mock.timers.tick(1000);
  assert.equal(wakes,2);
  require.cache[require.resolve("../src/platform")]={loaded:true,exports:runtime};
  const {Connections}=require("../src/services/connections");
  assert.equal(runtime.app.getLoginItemSettings().openAtLogin,false);
  const prefs={museEnabled:true,tripoEnabled:true};
  const service=new Connections(directory,prefs,()=>{});
  const navigations=()=>calls.filter(([m])=>m==="navigate").length;
  service.refresh();
  assert.equal(navigations(),2);
  assert(!calls.some(([m])=>m==="show"));
  await runtime.dispatch({event:"failed",label:"tripo"});
  t.mock.timers.tick(45000);
  for(const id of ["muse","tripo"])assert.equal(service.data[id].error,"failed");
  service.refresh();
  assert.equal(navigations(),4);
  for(const [label,value] of [["muse","https://muse.ai/"],["tripo","https://studio.tripo3d.ai/"]]){
    await runtime.dispatch({event:"start",label,value});
    await runtime.dispatch({event:"finish",label,value});
  }
  await new Promise(resolve=>setImmediate(resolve));
  t.mock.timers.tick(60000);
  assert.equal(service.data.muse.windows[0].remainingRatio,.7);
  assert.equal(service.data.tripo.balances[0].value,"0");
  assert(!calls.some(([m])=>m==="show"||m==="clear"));
  await service.act("muse","disconnect");
  assert.equal(service.data.tripo.connected,true);
  await service.studio.stop(false);
  assert.deepEqual(calls.filter(([m])=>m==="clear"),[["clear","muse"]]);
});
