"use strict";
// Only the host's inherited pipes carry backend requests. No HTTP/WS listener.
const {Worker,MessageChannel,isMainThread,parentPort,workerData,receiveMessageOnPort}=require("node:worker_threads");
if(isMainThread){
  const signal=new Int32Array(new SharedArrayBuffer(4));
  const {port1,port2}=new MessageChannel();
  const backend=new Worker(__filename,{argv:process.argv.slice(2),workerData:{signal,port:port2},transferList:[port2],stdout:true});
  backend.stdout.resume();
  let directory,pathsId;
  backend.on("message",msg=>{
    if(msg.method==="paths")pathsId=msg.id;
    process.stdout.write(JSON.stringify(msg)+"\n");
  });
  const record=require("./startup.cjs").record;
  backend.on("error",()=>record(directory,"backend","uncaught"));
  backend.on("exit",code=>{
    record(directory,"backend","exit",code);
    process.exit(code);
  });
  const lines=require("node:readline").createInterface({input:process.stdin});
  lines.on("line",line=>{
    const msg=JSON.parse(line);
    if(msg.sync){
      if(msg.reply===pathsId && typeof msg.value?.directory==="string")directory=msg.value.directory;
      port1.postMessage(msg);
      Atomics.store(signal,0,1);
      Atomics.notify(signal,0);
    }else backend.postMessage(msg);
  });
  lines.on("close",()=>process.exit(0));
}else{
  const {signal,port}=workerData;
  const pending=new Map();
  let sequence=0;
  const send=(method,...args)=>parentPort.postMessage({method,args});
  const timeout=method=>Object.assign(Error("Host timeout: "+method),{code:"HOST_TIMEOUT"});
  function sync(method,...args){
    const id=++sequence;
    Atomics.store(signal,0,0);
    parentPort.postMessage({method,args,id,sync:true});
    if(Atomics.wait(signal,0,0,method==="create"?30000:15000)==="timed-out")throw timeout(method);
    let msg;
    do {msg=receiveMessageOnPort(port)?.message;}while(msg&&msg.reply!==id);
    if(!msg||msg.error)throw Error("Host failure: "+method);
    return msg.value;
  }
  function call(method,...args){
    return new Promise((resolve,reject)=>{
      const id=++sequence;
      const timer=setTimeout(()=>{pending.delete(id);reject(timeout(method));},method==="dialog"?300000:30000);
      pending.set(id,msg=>{
        clearTimeout(timer);
        msg.error?reject(Error("Host failure: "+method)):resolve(msg.value);
      });
      parentPort.postMessage({method,args,id});
    });
  }
  module.exports={send,sync,call};
  parentPort.on("message",msg=>{
    if(msg.reply){pending.get(msg.reply)?.(msg);pending.delete(msg.reply);}
    else require("./runtime.cjs").dispatch(msg);
  });
  require("../src/main");
}
