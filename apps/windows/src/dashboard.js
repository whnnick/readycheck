"use strict";
const byID=id=>document.getElementById(id);
let service="codex";
function go({page,id}){
  if(id&&Object.hasOwn(capsuleModel.names,id))service=id;
  const about=page==="about", alerts=page==="alerts";
  if(about||alerts)page="settings";
  const link=[...document.querySelectorAll("#side [data-page]")].find(b=>b.dataset.page===page);
  link?.click();
  if(currentState)dashboard(currentState);
  if(alerts)byID("alerts").open=true;
  if(about||alerts)byID(about?"catalog":"alerts").scrollIntoView({block:"center"});
}
api.onNavigate(go);
document.addEventListener("keydown",e=>{
  if(!e.ctrlKey||e.altKey||e.metaKey)return;
  const page=["overview","usage","notifications","settings"][Number(e.key)-1];
  if(page){e.preventDefault();go({page});}
});
function button(text,action){
  const b=document.createElement("button");
  b.textContent=text;b.onclick=action;return b;
}
function line(text){
  const p=document.createElement("p");
  p.textContent=text;return p;
}
function toggle(label,key,prefs){
  const wrap=document.createElement("label"),box=document.createElement("input");
  box.type="checkbox";box.checked=prefs[key];
  box.onchange=()=>updatePrefs({[key]:box.checked});
  wrap.append(box,label);return wrap;
}
function dashboard(state){
  const {prefs,quota}=state;
  const rows=capsuleModel.rows(state,Date.now(),true);
  if(!rows.some(r=>r.id===service))service=state.connected?"codex":rows[0]?.id||"codex";
  const row=rows.find(r=>r.id===service);
  const tabs=byID("services");
  tabs.replaceChildren();
  for(const [id,name] of Object.entries(capsuleModel.names)){
    if(rows.length?!rows.some(r=>r.id===id):id!=="codex")continue;
    const tab=button(name,()=>{service=id;dashboard(currentState);});
    tab.setAttribute("aria-pressed",id===service);
    tabs.append(tab);
  }
  const detail=byID("insight");
  const codex=service==="codex";
  const status=byID("connectionStatus");
  status.textContent=capsuleModel.names[service]+(row?local(" 已连接"," connected"):local(" 未连接"," disconnected"));
  status.classList.toggle("connected",!!row);
  document.querySelector(".quota-card").hidden=!codex;
  detail.replaceChildren();
  if(row){
    const data=state.services?.[service];
    const cached=codex?state.status!=="available"&&!!state.lastRefreshAt:data?.error;
    const source=codex?quota.source||"OAuth":{claude:"CLI",deepseek:"API",tripo:"Web",muse:"Web"}[service];
    detail.append(line([row.name,source,row.plan,cached?local("刷新失败 · 上次读数","Refresh failed · cached"):null,
      row.at?local("最近成功 ","Last success ")+formatDate(row.at):null,
      codex&&state.lastAttemptAt?local("最近尝试 ","Last attempt ")+formatDate(state.lastAttemptAt):null].filter(Boolean).join(" · ")));
    if(!codex){
      for(const i of row.items){
        detail.append(line(i.value+" "+(i.unit==="pts"?local("网页创作积分","Studio credits"):i.unit)));
        if(Number.isFinite(i.ratio)){
          const bar=document.createElement("progress");bar.value=i.ratio;detail.append(bar);
        }
        if(i.granted!=null)detail.append(line(local("赠送 ","Granted ")+i.granted+local(" · 充值 "," · Paid ")+i.paid));
      }
      detail.append(button(local("刷新","Refresh"),()=>api.service(service,"refresh")));
      if(service==="deepseek")detail.append(button(local("余额消耗","Balance trend"),()=>go({page:"usage"})));
    }else{
      const pace=capsuleModel.pace(state);
      const estimate=!pace?local("暂无稳定趋势，需要至少 30 分钟连续读数","No stable trend yet. Requires at least 30 minutes of continuous readings"):
        (pace.speed?pace.speed.toFixed(1)+local(" 个百分点/小时 · "," pp/h · "):"")+
        (pace.safe?local("预计重置前不会降至 ","Above threshold until reset · "):pace.minutes+local(" 分钟后预计降至 "," min to "))+pace.threshold+"%";
      detail.append(line(local("5 小时配额 · ","5h quota · ")+estimate));
      if(!quota.subscriptionRenewalAt||Date.parse(quota.subscriptionRenewalAt)<Date.now())
        detail.append(button(local("核对订阅日期","Verify subscription date"),()=>api.billing()));
    }
    const next=row.items.filter(i=>i.resetAt).map(i=>[i.unit+local(" 重置"," reset"),i.resetAt]);
    if(codex)for(const date of quota.manualResetExpirations||[])next.push([local("重置卡到期","Credit expiry"),date]);
    const events=next.filter(e=>new Date(e[1])>new Date()).sort((a,b)=>new Date(a[1])-new Date(b[1]));
    if(events.length)detail.append(line(local("接下来 · ","Next · ")+events.map(([label,date])=>label+" "+formatDate(date)).join("　")));
  }
  detail.hidden=!row;
  const options=byID("alertOptions");
  options.replaceChildren(toggle(local("额度回升提醒","Notify when quota increases"),"recovery",prefs),
    toggle(local("重置卡到期提醒","Reset expiry alerts"),"expiryEnabled",prefs));
  for(const h of [72,48,24,12]){
    const label=document.createElement("label"),box=document.createElement("input");
    box.type="checkbox";box.checked=prefs.expiryHours.includes(h);
    box.disabled=!prefs.expiryEnabled||box.checked&&prefs.expiryHours.length===1;
    box.onchange=()=>updatePrefs({expiryHours:box.checked?[...prefs.expiryHours,h]:prefs.expiryHours.filter(v=>v!==h)});
    label.append(box,h+"h");options.append(label);
  }
  byID("extraPrefs").replaceChildren(toggle(local("全屏时隐藏组件","Hide during fullscreen"),"hideFullscreen",prefs),
    toggle(local("自动检查更新","Check for updates automatically"),"autoUpdates",prefs));
  if(prefs.snoozeUntil>Date.now())byID("extraPrefs").append(button(local("立即恢复","Resume now")+" · "+formatRefreshTime(prefs.snoozeUntil),()=>updatePrefs({widgetVisible:true})));
  const filter=byID("historyFilter");
  const previous=filter.value;
  filter.replaceChildren(...Object.entries({"":local("全部","All"),...(state.legacyHistory?.length?{legacy:local("旧版记录（账号未知）","Legacy (unknown account)")}:{ }),low:local("低额度","Low quota"),recovered:local("恢复","Recovery"),
    balance:local("低余额","Balance"),resetCheck:local("重置卡检查","Credit checks"),manualResetExpiring:local("重置卡","Reset credits"),creditsStarted:"Credits"}).map(([value,title])=>new Option(title,value)));
  filter.value=previous;
  if(filter.selectedIndex<0)filter.selectedIndex=0;
  filter.onchange=()=>renderNotificationHistory(currentState);
  byID("rules").replaceChildren(button(local("提醒设置","Alert settings"),()=>go({page:"alerts"})));
  const form=byID("callback");
  form.hidden=!state.authorizing;
  if(form.hidden)form.reset();
  form.querySelector("input").placeholder=local("浏览器未返回？粘贴完整回调地址","Paste the full callback URL if the browser did not return");
  form.querySelector("button").textContent=local("完成登录","Finish sign-in");
  form.onsubmit=async e=>{
    e.preventDefault();
    const input=form.querySelector("input"),value=input.value;input.value="";
    if(!await api.oauthResult(value))form.querySelector("output").textContent=local("链接无效，请重试","Invalid link. Try again.");
  };
  form.lastElementChild.textContent=local("取消","Cancel");
  form.lastElementChild.onclick=()=>api.oauthResult(null);
  const notice=byID("updateNotice"),tag=state.updateNotice;
  notice.hidden=!tag;
  if(tag){
    notice.replaceChildren(line(tag==="error"?local("更新检查失败","Update check failed"):tag==="current"?local("已是最新版本","Up to date"):local("可用更新 ","Update available ")+tag),
      button(local("发布说明","Release notes"),()=>api.openReleasePage()),button(local("关闭","Dismiss"),()=>api.update("dismiss")));
    if(tag.startsWith("v"))notice.append(button(local("跳过此版本","Skip version"),()=>api.update("skip")));
  }
  byID("catalog").replaceChildren(line(local("关于 ","About ")+byID("side").querySelector("small").textContent+" · ReadyCheck"),
    line("Codex · OAuth　Claude Code · CLI　Muse · Web　DeepSeek · API　Tripo Studio · Web"),
    button(local("更新日志","Release notes"),()=>api.openReleasePage()));
}
