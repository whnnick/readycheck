"use strict";
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const {execFile,spawn} = require("node:child_process");
const {BrowserWindow,dialog,net,safeStorage,session} = require("../platform");
const model = require("../capsule-model");
const partition = "persist:readycheck-muse";
const museScript = fs.readFileSync(path.join(__dirname,"../MuseSubscription.js"),"utf8");

class Connections {
  constructor(directory, prefs, change) {
    this.customCLI=prefs.customCLI;
    this.log = new (require("./balance-log").BalanceLog)(directory);
    this.file = path.join(directory,"deepseek.bin");
    this.enabled = {tripo:prefs.tripoEnabled,muse:prefs.museEnabled, claude:prefs.claudeEnabled, deepseek:fs.existsSync(this.file)};
    this.change = change;
    this.data = {};
    this.studio=new (require("./studio").Studio)(value=>{
      if(!this.enabled.tripo)return;
      this.data.tripo=value||{error:"login"};
      this.change();
    });
    this.pending = {};
  }

  refresh() {
    for (const id of Object.keys(this.enabled)) {
      if(id==="tripo"){if(this.enabled.tripo)this.studio.refresh();continue;}
      if (this.enabled[id]) this.read(id);
    }
  }

  async read(id, key) {
    if (this.pending[id] && !key) return;
    if (id === "muse") {
      if (!this.enabled.muse) return;
      if (!this.museWindow || this.museWindow.isDestroyed?.()) {
        this.museWindow = null;
        return this.openMuse(false);
      }
      if (this.museWindow.webContents.isLoadingMainFrame()) return;
      if (this.museLoadFailed) return this.loadMuseHome(this.museWindow);
    }
    const request = this.pending[id] = Symbol();
    try {
      let result;
      if (id === "deepseek") {
        const token = key || safeStorage.decryptString(fs.readFileSync(this.file));
        const response = await net.fetch("https://api.deepseek.com/user/balance", {
          headers:{Authorization:"Bearer "+token}, redirect:"error", credentials:"omit",
          signal:AbortSignal.timeout(15000)
        });
        if (!response.ok) throw Error([401,403].includes(response.status) ? "login" : "network");
        result = model.deepSeek(await response.json());
        if (this.pending[id] !== request) return;
        if (key) {
          const encrypted=safeStorage.encryptString(key);
          this.log.clear();
          fs.writeFileSync(this.file,encrypted,{mode:0o600});
        }
        const readings=this.log.record(result);
        const {trend}=require("./balance-log");
        result.trends=result.balances.map(b=>({unit:b.unit,ranges:[1,7,30].map(days=>trend(readings,b.unit,days,result.at))}));
      } else if (id === "muse") {
        const web = this.museWindow?.webContents;
        if (!web.getURL()) return;
        if (new URL(web.getURL()).origin !== "https://muse.ai") throw Error("login");
        const script = "(async cachedActionID=>{" + museScript + "\n})(" + JSON.stringify(this.action || "") + ")";
        const response = JSON.parse(await web.executeJavaScript(script));
        if (this.pending[id] !== request) return;
        if (response.error) throw Error(response.error === "loginRequired" ? "login" : "network");
        if (!/^[a-f0-9]{40,64}$/.test(response.actionID)) throw Error("format");
        this.action = response.actionID;
        result = model.muse(JSON.parse(response.flight.slice(2)).subscription);
        // Electron exposes explicit flushes. WebView2 owns its persistent profile.
        web.session.flushStorageData?.();
        await web.session.cookies?.flushStore();
        if (this.pending[id] !== request) return;
        this.museWindow.hide();
      } else {
        const account = await this.status();
        if (this.pending[id] !== request) return;
        if (!account || this.account !== account) this.stopSession();
        this.account = account;
        if (!account) throw Error("login");
        result = {connected:true};
        const file = this.directory && path.join(this.directory,"usage.json");
        if (file && fs.existsSync(file)) {
          const at = fs.statSync(file).mtimeMs;
          result = model.claude(JSON.parse(fs.readFileSync(file,"utf8")),at);
        }
      }
      if (this.pending[id] === request) {
        if(id==="claude"&&this.directory)result.session=true;
        this.data[id] = result;
        this.enabled[id] = true;
      }
    } catch (error) {
      if (this.pending[id] !== request) return;
      if (id === "claude") { this.stopSession(); this.account = null; }
      const reason = ["login","missing"].includes(error.message) ? error.message : "failed";
      this.data[id] = {...(key || error.message==="network" ? this.data[id] : {}),error:reason};
    } finally {
      if (this.pending[id] === request) {
        delete this.pending[id];
        this.change(id,Boolean(key && !this.data[id]?.error));
      }
    }
  }

  loadMuseHome(win) {
    this.museLoadFailed = false;
    win.loadURL("https://muse.ai/").catch(error=>{
      if (error.code !== "ERR_ABORTED") this.museFailed(win);
    });
  }

  museFailed(win) {
    if (this.museWindow !== win || this.museLoadFailed) return;
    this.museLoadFailed = true;
    delete this.pending.muse;
    this.data.muse = {error:"failed"};
    this.change();
  }

  openMuse(show) {
    if (!this.museWindow) {
      let win;
      try{
        win = this.museWindow = new BrowserWindow({width:920,height:740,show:false,
          webPreferences:{partition,sandbox:true,contextIsolation:true,nodeIntegration:false}});
      }catch{this.data.muse={error:"failed"};this.change();return;}
      const allowed = value => {
        const url = new URL(value);
        return url.protocol==="https:" && ["muse.ai","meta.com","facebook.com","instagram.com"]
          .some(host=>url.hostname===host || url.hostname.endsWith("."+host));
      };
      win.webContents.setWindowOpenHandler(({url})=>{
        if (allowed(url)) win.loadURL(url).catch(error=>{if(error.code!=="ERR_ABORTED")this.museFailed(win);});
        return {action:"deny"};
      });
      for (const event of ["will-navigate","will-redirect"]) {
        win.webContents.on(event,e=>{if(!allowed(e.url))e.preventDefault();});
      }
      win.webContents.on("did-start-navigation",(_e,_url,inPage,main)=>{
        if (main && !inPage && win === this.museWindow) {
          this.museLoadFailed = false;
          delete this.pending.muse;
          delete this.data.muse;
          this.change();
        }
      });
      win.webContents.on("did-fail-load",(_event,code,_description,_url,main)=>{
        if (main && code !== -3) this.museFailed(win);
      });
      win.webContents.on("did-stop-loading",()=>{
        if (win === this.museWindow && !this.museLoadFailed) this.read("muse");
      });
      win.on("close",e=>{if(this.museWindow){e.preventDefault();win.hide();this.read("muse");}});
      this.loadMuseHome(win);
    }
    if (show) {
      this.museWindow.show();
      if (!this.museWindow.webContents.isLoadingMainFrame()) this.museWindow.reload();
    }
  }

  executable() {
    if(this.customCLI)return fs.existsSync(this.customCLI)?this.customCLI:null;
    return [path.join(os.homedir(),".local","bin"),...(process.env.PATH||"").split(path.delimiter)]
      .filter(dir=>path.isAbsolute(dir)).map(dir=>path.join(dir,"claude.exe")).find(file=>fs.existsSync(file));
  }

  async status() {
    const exe = this.executable();
    if (!exe) throw Error("missing");
    const auth = await new Promise(resolve=>execFile(exe,["auth","status"],{
      cwd:os.tmpdir(),windowsHide:true,timeout:5000,maxBuffer:16384
    },(error,out)=>{try{resolve(error ? null : JSON.parse(out));}catch{resolve(null);}}));
    const id = auth?.accountUuid || auth?.email;
    return auth?.loggedIn && auth.authMethod==="claude.ai" && id ? id+"/"+(auth.orgId||"") : null;
  }

  launchCLI(folder, settings) {
    // Give interactive Claude its own console. Keep user paths out of PowerShell source.
    const args = settings
      ? "('--settings', ([string][char]34 + $env:RC_SETTINGS + [char]34))"
      : "('auth','login','--claudeai')";
    const script = "$ErrorActionPreference='Stop'; Start-Process -Wait -FilePath $env:RC_CLI -ArgumentList "+args;
    const powershell = path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
    return spawn(powershell,["-NoProfile","-NonInteractive","-Command",script],{
      cwd:folder,windowsHide:true,stdio:"ignore",
      env:{...process.env,RC_CLI:this.executable(),RC_SETTINGS:settings||""}
    });
  }

  async startSession() {
    const choice = await dialog.showOpenDialog({properties:["openDirectory"]});
    if (choice.canceled) return;
    const account = await this.status();
    if (!account || account!==this.account || !this.enabled.claude) return this.read("claude");
    this.stopSession();
    const dir = this.directory = fs.mkdtempSync(path.join(os.tmpdir(),"readycheck-claude-"));
    // Only the two quota windows may leave the status-line process. Never save prompts or transcript paths.
    const output = path.join(dir,"usage.json").replaceAll("'","''");
    const script = `
      $limits = ([Console]::In.ReadToEnd() | ConvertFrom-Json).rate_limits
      $result = @{}
      foreach ($key in 'five_hour','seven_day') {
        $item = $limits.$key
        if ($null -ne $item) {
          $result[$key] = @{used_percentage=$item.used_percentage; resets_at=$item.resets_at}
        }
      }
      [IO.File]::WriteAllText('${output}', ($result | ConvertTo-Json -Compress))
    `;
    const command = "powershell.exe -NoProfile -NonInteractive -EncodedCommand "+Buffer.from(script,"utf16le").toString("base64");
    const settings = path.join(dir,"settings.json");
    fs.writeFileSync(settings,JSON.stringify({statusLine:{type:"command",command}}));
    const child = this.launchCLI(choice.filePaths[0],settings);
    child.on("error",()=>this.endSession(dir));
    child.on("exit",()=>this.endSession(dir));
    child.unref();
    this.poll = setInterval(()=>{
      const file = path.join(dir,"usage.json");
      if (fs.statSync(file,{throwIfNoEntry:false})?.mtimeMs > (this.data.claude?.at || 0)) this.read("claude");
    },3000);
    this.data.claude = {connected:true};
    this.change();
  }

  endSession(dir) {
    if (this.directory===dir) {this.stopSession(); this.read("claude");}
  }

  stopSession() {
    clearInterval(this.poll);
    if (this.directory) fs.rmSync(this.directory,{recursive:true,force:true,maxRetries:2});
    this.directory = null;
  }

  async act(id, action, value) {
    if (!Object.hasOwn(this.enabled,id)) return;
    if(id==="claude"&&action==="choose"){
      const choice=await dialog.showOpenDialog({properties:["openFile"],filters:[{name:"Claude Code",extensions:["exe"]}]});
      const file=choice.filePaths[0];
      if(!file||path.basename(file).toLowerCase()!=="claude.exe")return;
      this.stopSession();
      this.customCLI=file;
      this.enabled.claude=true;
      delete this.pending[id];
      return this.read(id);
    }
    if(id==="claude"&&action==="stop"){this.stopSession();delete this.pending[id];return this.read(id);}
    if(action==="refresh"&&this.enabled[id])return id==="tripo"?this.studio.refresh():this.read(id);
    if (action==="disconnect") {
      delete this.pending[id];
      this.enabled[id] = false;
      delete this.data[id];
      if(id==="tripo") await this.studio.stop(true);
      if (id==="deepseek") {fs.rmSync(this.file,{force:true});this.log.clear();}
      if (id==="claude") {this.stopSession();this.account=null;this.login?.kill();}
      if (id==="muse") {
        this.action=null;
        try{await session.fromPartition(partition).clearStorageData();}finally{this.closeMuse();}
      }
      this.change(id,id==="deepseek");
    } else if(id==="tripo") {
      this.enabled.tripo=true;
      this.studio.open(true);
    } else if (id==="deepseek") {
      if (typeof value==="string" && /^\S{1,512}$/.test(value)) await this.read(id,value);
    } else if (id==="muse") {
      this.enabled.muse = true;
      this.openMuse(true);
    } else if (action==="session") {
      await this.startSession();
    } else {
      this.enabled.claude = true;
      await this.read(id);
      if (this.data.claude?.error==="login" && !this.login) {
        this.login=this.launchCLI(os.tmpdir());
        this.login.on("error",()=>{this.data.claude={error:"missing"};this.change();});
        this.login.once("close",()=>{
          this.login=null;
          if (this.enabled.claude) this.read(id);
        });
      }
    }
  }

  closeMuse() {
    const win = this.museWindow;
    delete this.pending.muse;
    this.museWindow = null;
    win?.destroy();
  }
}
module.exports = {Connections};
