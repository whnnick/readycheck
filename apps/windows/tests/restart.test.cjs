"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const dir=process.argv[2];
if (!process.versions.electron) {
  const root=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"readycheck-restart-"));
  try {
    for (const step of ["seed","restore","disconnected"]) {
      require("node:child_process").execFileSync(require("electron"),[__filename,root,step],{stdio:"inherit",timeout:45000});
    }
  } finally {fs.rmSync(root,{recursive:true,force:true,maxRetries:4});}
} else {
  const {app,session,safeStorage}=require("electron");
  app.setPath("userData",dir);
  app.on("window-all-closed",()=>{});
  app.commandLine.appendSwitch("disable-gpu");
  app.whenReady().then(async()=>{
    const {Connections}=require("../src/services/connections");
    const {EncryptedTokenStore}=require("../src/services/token-store");
    const {PrefsStore}=require("../src/services/prefs-store");
    const store=new EncryptedTokenStore(dir),prefs=new PrefsStore(dir);
    const step=process.argv[3],windows=process.platform==="win32";
    const service=new Connections(dir,prefs.load(),()=>{});
    const web=session.fromPartition("persist:readycheck-muse");
    const url="https://example.com/";
    // Serve only a fixture in the isolated partition. No login or external network calls.
    web.protocol.handle("https",async request=>{
      if(new URL(request.url).origin!=="https://muse.ai")return new Response("",{status:403});
      if(request.url.endsWith("/fixture.js"))return new Response('"'+ "a".repeat(40) +'","fetchSubscriptionAction"');
      if(request.method==="POST"){
        const entries=await web.cookies.get({url,name:"probe"});
        return entries.length===1
          ? new Response('1:{"success":true,"subscription":{"usage":{"percentUsed":30}}}')
          : new Response("",{status:401});
      }
      return new Response("<html><!-- static/chunks/fixture.js --></html>",{headers:{"Content-Type":"text/html"}});
    });
    async function readMuse(){
      service.openMuse(false);
      service.refresh();
      for(let i=0;i<100&&!service.data.muse;i++)await new Promise(resolve=>setTimeout(resolve,100));
      assert.equal(service.data.muse?.windows?.[0]?.remainingRatio,.7);
      assert.equal(service.museWindow.isVisible(),false);
    }
    const fake="synthetic-restart-value";
    if(step==="seed"){
      prefs.save({museEnabled:true});
      await web.cookies.set({url,name:"probe",value:fake,secure:true,httpOnly:true,expirationDate:Date.now()/1000+600});
      service.enabled.muse=true;
      await readMuse();
      service.closeMuse();
      if(windows){
        await store.saveToken({value:fake});
        fs.writeFileSync(service.file,safeStorage.encryptString(fake));
        for(const file of [service.file,store.filePath])assert(!fs.readFileSync(file).includes(fake));
      }
    }else{
      const restoring=step==="restore";
      assert.equal(service.enabled.muse,restoring);
      const items=await web.cookies.get({url,name:"probe"});
      assert.equal(items.length,restoring?1:0);
      if(restoring)assert.equal(items[0].value,fake);
      if(windows){
        assert.equal((await store.loadToken()).value,fake);
        assert.equal(safeStorage.decryptString(fs.readFileSync(service.file)),fake);
      }
      if(restoring){
        await readMuse();
        await service.act("muse","disconnect");
        prefs.save({museEnabled:false});
        await web.cookies.flushStore();
      }
    }
    console.log(step,"passed",process.platform);
    app.quit();
  }).catch(e=>{console.error(e);app.exit(1);});
}
