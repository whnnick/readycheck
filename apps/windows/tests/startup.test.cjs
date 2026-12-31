"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");

test("a failed component retries without blocking the tray or losing early readiness",async t=>{
  const base=fs.mkdtempSync(path.join(os.tmpdir(),"rc-start-"));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  t.mock.timers.enable({apis:["setTimeout"]});
  const directory=path.join(base,"state-v2");
  const attempts={widget:0,strip:0};
  const transport={
    sync(method){if(method==="paths")return {base,directory};throw Error(method);},
    send(){},
    async call(method,label){
      assert.equal(method,"create");
      if(++attempts[label]===1)throw Object.assign(Error("secret-test-string"),{code:label==="strip"?"HOST_TIMEOUT":"REJECTED"});
      await runtime.dispatch({event:"ready",label});
      return "42";
    }
  };
  require.cache[require.resolve("../host/transport.cjs")]={loaded:true,exports:transport};
  const runtime=require("../host/runtime.cjs");
  let clicks=0,ready=0;
  new runtime.Tray().on("click",()=>clicks++);
  const options={frame:false,title:"Widget",webPreferences:{}};
  const pending=runtime.BrowserWindow.component(options);
  await runtime.dispatch({event:"trayClick"});
  assert.equal(clicks,1);
  t.mock.timers.tick(1000);
  const win=await pending;
  win.once("ready-to-show",()=>ready++);
  win.loadFile();
  await Promise.resolve();
  assert.equal(ready,1);
  assert.equal(attempts.widget,2);
  const file=path.join(directory,"startup.log");
  const log=fs.readFileSync(file,"utf8");
  assert.match(log,/widget failure/);
  assert.match(log,/widget ready/);
  assert(!log.includes("secret-test-string")&&!log.includes(base));
  fs.writeFileSync(file,"x".repeat(33000));
  const other=runtime.BrowserWindow.component({...options,title:""});
  await Promise.resolve();
  runtime.app.emit("before-quit");
  t.mock.timers.tick(60000);
  assert.equal(await other,null);
  assert.equal(attempts.strip,1);
  assert(fs.statSync(file).size<32768);
  assert.match(fs.readFileSync(file,"utf8"),/strip timeout/);
});
