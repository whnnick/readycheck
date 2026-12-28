"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {spawn}=require("node:child_process");
const {randomUUID,createHash}=require("node:crypto");
const {discoverCodexExecutables}=require("./codex-app-server");
const {version}=require("../../package.json");
const hash=id=>createHash("sha256").update(id).digest("hex");

// Keep identity check, card check and consumption on one local app-server connection.
async function withServer(transaction,auth) {
  const exe=discoverCodexExecutables({skipPathLookup:!!auth}).find(file=>/[/\\]codex\.exe$/i.test(file));
  if (!exe) throw Error("unavailable");
  const home=auth&&fs.mkdtempSync(path.join(require("node:os").tmpdir(),"readycheck-reset-"));
  const child=spawn(exe,["app-server","--listen","stdio://"],{env:home?{...process.env,CODEX_HOME:home}:process.env,windowsHide:true,stdio:["pipe","pipe","ignore"]});
  if(home)child.once("close",()=>fs.rm(home,{recursive:true,force:true,maxRetries:3},()=>{}));
  let serial=0,buffer="",pending,closed=false;
  function fail() { closed=true;pending?.reject(Error("unavailable")); }
  const timer=setTimeout(()=>{fail();child.kill();},25000);
  child.on("error",fail).on("close",fail);
  child.stdin.on("error",fail);
  child.stdout.setEncoding("utf8").on("data",chunk=>{
    buffer+=chunk;
    if(buffer.length>4194304)return fail();
    const lines=buffer.split("\n");
    buffer=lines.pop();
    for(const line of lines){
      let message;
      try {message=JSON.parse(line);} catch {continue;}
      if(!pending||message.id!==serial||message.method)continue;
      const job=pending;
      pending=null;
      if(message.error)job.reject(Error("unavailable"));else job.resolve(message.result);
    }
  });
  function rpc(method,params={}) {
    return new Promise((resolve,reject)=>{
      if(closed||pending)return reject(Error("unavailable"));
      pending={resolve,reject};
      child.stdin.write(JSON.stringify({id:++serial,method,params})+"\n");
    });
  }
  try {
    await rpc("initialize",{clientInfo:{name:"readycheck",version}});
    child.stdin.write('{"method":"initialized","params":{}}\n');
    if(auth)await rpc("account/login/start",{type:"chatgptAuthTokens",accessToken:auth.accessToken,chatgptAccountId:auth.account});
    return await transaction(rpc);
  } finally {clearTimeout(timer);child.stdin.end();child.kill();}
}

class Automation {
  constructor(directory,server=withServer){
    this.file=path.join(directory,"reset-automation.json");
    this.server=server;
    this.revision=0;
    this.ledger={owner:null,attempts:[]};
    try {
      const saved=JSON.parse(fs.readFileSync(this.file,"utf8"));
      if(!Array.isArray(saved.attempts))throw Error("invalid");
      this.ledger=saved;
    } catch(e){if(e.code!=="ENOENT")this.failed=true;}
  }
  save(){
    try {
      fs.writeFileSync(this.file+".tmp",JSON.stringify(this.ledger),{flush:true,mode:0o600});
      fs.renameSync(this.file+".tmp",this.file);
    }catch{this.failed=true;throw Error("storage");}
  }
  view(account){
    const owner=account&&hash(account);
    const enabled=Boolean(owner&&this.ledger.owner===owner&&!this.failed);
    return {enabled,oauth:enabled&&!!this.ledger.oauth,check:this.ledger.check?.owner===owner?this.ledger.check.at:null,status:this.failed?"storage":enabled?this.status||"waiting":"off",
      records:this.ledger.attempts.filter(a=>a.owner===owner).slice(-20).reverse()
        .map(({status,at,expiry,count})=>({status,at,expiry,count}))};
  }
  enable(account,on,oauth=false){
    if(!account||this.failed)return;
    this.ledger.oauth=!!(on&&oauth);
    this.revision++;
    this.ledger.owner=on?hash(account):null;
    this.status="waiting";
    this.save();
  }
  async tick(account,current,getAuth){
    if(this.running||!this.view(account).enabled)return;
    const rev=this.revision, owner=hash(account);
    const allowed=()=>rev===this.revision&&current()&&!this.failed;
    this.running=true;
    try {
      const auth=this.ledger.oauth?await getAuth?.():null;
      if(!allowed())return;
      if(this.ledger.oauth&&(!auth?.accessToken||auth.account!==account||!(Date.parse(auth.expiresAt)>Date.now())))throw Error("authorization");
      return await this.server(async rpc=>{
        const identity=await rpc("account/read",{refreshToken:false});
        const limits=await rpc("account/rateLimits/read");
        const routing=identity?.workspaceRouting?.chatgptAccountId;
        const cards=limits?.rateLimitResetCredits?.credits;
        if(!allowed())return;
        if((limits?.accountId??routing)!==account||(routing&&routing!==account)||!Array.isArray(cards))throw Error("identity");
        const now=Date.now();
        this.ledger.check={owner,at:now};
        const known=this.ledger.known||[];
        for(const old of known.filter(k=>k.owner===owner)){
          if(cards.some(c=>c.status==="available"&&hash(String(c.id))===old.card&&old.expiry>now)||
            this.ledger.attempts.some(a=>a.owner===owner&&a.card===old.card))continue;
          const redeemed=cards.some(c=>hash(String(c.id))===old.card&&["used","redeemed"].includes(c.status));
          this.ledger.attempts.push({...old,status:redeemed?"external":old.expiry<=now?"expired":"missing",at:now,count:0});
        }
        this.ledger.known=known.filter(k=>k.owner!==owner).concat(cards.filter(c=>c?.status==="available"&&
          typeof c.id==="string"&&c.resetType==="codexRateLimits"&&Number.isSafeInteger(c.expiresAt)&&c.expiresAt*1000>now)
          .map(c=>({owner,card:hash(c.id),expiry:c.expiresAt*1000})));
        this.save();
        const history=this.ledger.attempts.filter(a=>a.owner===owner);
        if(history.some(a=>a.status==="verify"&&a.expiry>now)){this.status="verify";return;}
        let attempt=history.find(a=>["pending","nothingToReset"].includes(a.status));
        const eligible=cards.filter(c=>typeof c?.id==="string"&&c.id.trim()&&c.status==="available"&&
          c.resetType==="codexRateLimits"&&Number.isSafeInteger(c.expiresAt)&&c.expiresAt*1000>now&&
          c.expiresAt*1000<=now+3600000&&cards.filter(x=>x?.id===c.id).length===1)
          .sort((a,b)=>a.expiresAt-b.expiresAt);
        if(attempt){
          if(!eligible.some(c=>hash(c.id)===attempt.card&&c.expiresAt*1000===attempt.expiry)){
            this.status=attempt.status=attempt.status==="pending"?"verify":"noCredit";
            this.save();return;
          }
        }else{
          const c=eligible.find(c=>!history.some(a=>a.card===hash(c.id)&&a.count>0));
          if(!c){this.status=cards.length?"waiting":"empty";return;}
          attempt={owner,card:hash(c.id),expiry:c.expiresAt*1000,key:randomUUID(),count:0};
          this.ledger.attempts.push(attempt);
        }
        const card=eligible.find(c=>hash(c.id)===attempt.card);
        if(!allowed())return;
        attempt.count++;
        attempt.at=now;
        this.status=attempt.status="pending";
        this.save();
        if(!allowed()||Date.now()>=attempt.expiry||auth&&Date.parse(auth.expiresAt)<=Date.now())return;
        const result=await rpc("account/rateLimitResetCredit/consume",{creditId:card.id,idempotencyKey:attempt.key});
        if(!["reset","alreadyRedeemed","nothingToReset","noCredit"].includes(result?.outcome))throw Error("unknown");
        attempt.status=result.outcome;
        if(allowed())this.status=attempt.status;
        this.save();
        return allowed()&&["reset","alreadyRedeemed"].includes(attempt.status);
      },auth);
    } catch {if(allowed())this.status=this.ledger.attempts.some(a=>a.owner===owner&&a.status==="pending")?"pending":"unavailable";}
    finally{this.running=false;}
  }
}
module.exports={Automation};
