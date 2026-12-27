"use strict";
const api = window.readyCheck;
const rail = document.querySelector("#rail");
const reading = document.querySelector("#reading");
let selected, pinned, hoverTimer, drag, serviceRows, english, suppressClick;
const local = (zh,en)=>english ? en : zh;
function mark(row) {
  const icon = {
    codex:'<img src="./readycheck.png" alt="">',
    muse:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor"/><path d="M3 16 Q14 -5 8 11 T14 10 T16 15 Q15 21 21 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    deepseek:'<img src="./deepseek.svg" alt="">',
    claude:'<b>›_</b>'
  }[row.id];
  const color = row.ratio <= .4 ? "#eda66e" : "#27d6fc";
  const angle = Number.isFinite(row.ratio) ? row.ratio*360 : 0;
  return `<span class="gauge ${row.id}" style="--angle:${angle}deg;--ring:${color}">${icon}</span>`;
}

function renderServices(state) {
  english = state.prefs.language === "en";
  if (!rail) return renderConnections(state);
  serviceRows = capsuleModel.rows(state);
  if (!serviceRows.some(r=>r.id===selected) || !state.prefs.widgetVisible || state.prefs.widgetDisplayMode!=="capsule") closeReading();
  const markup = serviceRows.map(row=>`<button class="meter" data-id="${row.id}" aria-label="${row.name} ${escapeHTML(row.value)} ${escapeHTML(row.unit)}">
    ${mark(row)}<strong>${escapeHTML(row.value)}</strong><small>${escapeHTML(row.unit)}</small></button>`).join("")+
    `<button id="more" aria-label="${local("打开主窗口","Open ReadyCheck")}">•••</button>`;
  if (markup !== rail.dataset.last) {rail.innerHTML=markup; rail.dataset.last=markup;}
  if (selected) showReading(selected);
}

function renderConnections(state) {
  const list = document.querySelector("#serviceList");
  const rows = capsuleModel.rows(state,Date.now(),true);
  const titles=english ? ["Overview","Usage","Notifications","Settings"] : ["总览","用量","通知记录","设置"];
  document.querySelectorAll("#side button").forEach((b,i)=>{b.textContent=titles[i];});
  document.querySelector("h1").textContent=document.querySelector("#side [aria-current]").textContent;
  document.querySelector("#period").value=state.prefs.codexPeriod;
  document.querySelector("#loginItem").checked=state.loginItem;
  const limits=document.querySelector("#alertForm");
  if (!limits.matches(":focus-within")) {
    limits.elements.lowPercent.value=state.prefs.lowPercent??"";
    for (const unit of ["CNY","USD"]) limits.elements[unit].value=state.prefs.balanceLimits[unit]??"";
  }
  document.querySelector("#connections h2").textContent=local("连接与快捷显示","Connections & Quick Display");
  document.querySelector("#serviceHint").textContent=local(
    "气泡只显示已连接且勾选的服务。Claude Code 通过本机 CLI 登录，需启动会话才能读取额度。Muse 使用独立网页登录，DeepSeek 密钥加密保存在本机。",
    "The capsule shows selected, connected services. Start a Claude Code CLI session for usage. Muse uses a separate web login. DeepSeek keys are encrypted locally.");
  list.innerHTML=Object.entries(capsuleModel.names).map(([id,name])=>{
    const row = rows.find(r=>r.id===id);
    const reason = state.services?.[id]?.error;
    const error = {login:local("需要登录","Sign in"),missing:local("未找到 claude.exe","CLI missing"),failed:local("读取失败，请重试","Read failed")}[reason];
    const summary = row?.items.map(i=>i.value+" "+i.unit+
      (i.resetAt && id!=="codex" ? " · "+local("重置 ","Reset ")+formatDate(i.resetAt):"")+
      (i.granted!=null ? " · "+local("赠送 ","Granted ")+i.granted+local(" · 充值 "," · Paid ")+i.paid:"")).join(" · ");
    const enabled = state.enabled?.[id];
    const action = (id==="deepseek" ? local(row?"更换密钥":"输入密钥",row?"Change key":"API key") : local("登录","Sign in"));
    return `<div class="connection" data-id="${id}">
      <label><input type="checkbox" ${state.prefs.hiddenServices.includes(id)?"":"checked"}>${mark(row||{id})}${name}</label>
      <span>${escapeHTML(error||summary||(row?local("等待读数","Waiting"):local("未连接","Disconnected")))}</span>
      ${id==="claude"&&row ? '<button data-action="session">'+local("启动会话","Start session")+'</button>':""}
      ${!row||id==="deepseek"?'<button data-action="connect">'+action+'</button>':""}
      ${row||enabled?'<button data-action="disconnect">'+local("断开","Disconnect")+'</button>':""}</div>`;
  }).join("");
}

function closeReading() {
  clearTimeout(hoverTimer);
  selected=null;
  pinned=false;
  if (reading && !reading.hidden) {reading.hidden=true;api.capsule("close");}
}

function showReading(id) {
  const row=serviceRows.find(r=>r.id===id);
  if (!row) return;
  selected=id;
  const trend = id==="codex" && row.windowID ? currentState.quotaHistory
    .filter(sample=>Date.now()-new Date(sample.recordedAt).getTime()<=3600000)
    .map(sample=>sample.values.find(item=>item.windowID===row.windowID)?.remainingRatio)
    .filter(Number.isFinite) : [];
  reading.innerHTML=`<header><strong>${row.name}</strong>
    <button data-op="pin">${pinned?local("取消固定","Unpin"):local("固定","Pin")}</button>
    <button data-op="close" aria-label="Close">×</button></header>
    <section>${escapeHTML(row.plan || "")}
    ${row.items.map(i=>`<p>${escapeHTML(i.unit)} <b>${escapeHTML(i.value)}</b></p>
      ${Number.isFinite(i.ratio)?'<progress max="1" value="'+i.ratio+'"></progress>':""}
      ${i.resetAt?local("重置 ","Reset ")+formatDate(i.resetAt):""}
      ${i.granted!=null?escapeHTML(local("赠送 ","Granted ")+i.granted+local(" · 充值 "," · Paid ")+i.paid):""}`).join("")||
        local("暂时没有有效读数，请检查连接。","No current reading. Check connection.")}
    ${trend.length>1 ? '<div class="mini-trend">'+trend.map(n=>'<i style="height:'+Math.max(1,Math.round(n*100))+'%"></i>').join("")+'</div>'+local("近一小时剩余额度","Remaining · last hour") : ""}
    </section>
    <footer>${formatRefreshTime(row.at)}<button data-op="refresh">${local("刷新","Refresh")}</button>
    <button data-op="main">${local("主窗口","Open")}</button></footer>`;
  if (reading.hidden) {reading.hidden=false;api.capsule("open");}
}

if (rail) {
  api.onLayout(({left,offset})=>{
    rail.parentElement.classList.toggle("left",left);
    rail.style.top=offset+"px";
  });
  rail.onpointerover=e=>{
    const id=e.target.closest(".meter")?.dataset.id;
    clearTimeout(hoverTimer);
    if (!drag && !pinned && id) hoverTimer=setTimeout(()=>showReading(id),200);
  };
  document.documentElement.onmouseleave=()=>{if (!pinned && !drag) closeReading();};
  document.onkeydown=e=>{if(e.key==="Escape")closeReading();};
  rail.onpointerdown=e=>{
    if (e.button!==0) return;
    e.target.closest("button")?.setPointerCapture(e.pointerId);
    if(!e.target.closest("button")) rail.setPointerCapture(e.pointerId);
    clearTimeout(hoverTimer);
    suppressClick=false;
    drag={x:e.screenX,y:e.screenY};

    api.capsule("start");
  };
  rail.onpointermove=e=>{
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.screenX-drag.x,e.screenY-drag.y)>3) {
      drag.moved=true;
      suppressClick=true;
      closeReading();
    }
    if (drag.moved) api.capsule("move");
  };
  document.onpointerup=document.onpointercancel=()=>{
    if (drag) api.capsule(drag.moved?"end":"cancel");
    drag=null;
  };
  rail.onclick=e=>{
    if (suppressClick && e.detail) return;
    const button=e.target.closest("button");
    if (!button) {if(e.target===rail && !drag)closeReading();return;}
    if (button.id==="more") return api.showMainWindow();
    clearTimeout(hoverTimer);
    const id=button.dataset.id;
    if (selected===id && pinned) return closeReading();
    pinned=true;
    showReading(id);
  };
  rail.onkeydown=e=>{
    if (e.key==="ArrowDown" || e.key==="ArrowUp") {
      e.preventDefault();
      const buttons=[...rail.querySelectorAll("button")];
      buttons[(buttons.indexOf(e.target)+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length].focus();
    }
  };
  reading.onclick=e=>{
    switch(e.target.dataset.op) {
      case "close":closeReading();break;
      case "pin":pinned=!pinned;showReading(selected);break;
      case "main":api.showMainWindow();break;
      case "refresh":api.refresh();break;
    }
  };
  setInterval(()=>{if(currentState && !drag)renderServices(currentState);},15000);
} else {
  const nav=document.querySelector("#side");
  nav.onclick=e=>{
    const page=e.target.dataset.page;
    if (!page) return;
    document.body.dataset.page=page;
    nav.querySelector("[aria-current]").removeAttribute("aria-current");
    e.target.setAttribute("aria-current","page");
    document.querySelector("h1").textContent=e.target.textContent;
    if (page==="usage") renderUsageDashboard(currentState);
    window.scrollTo(0,0);
  };
  const list=document.querySelector("#serviceList");
  document.querySelector("#period").onchange=e=>updatePrefs({codexPeriod:e.target.value});
  document.querySelector("#loginItem").onchange=e=>updatePrefs({loginItem:e.target.checked});
  document.querySelector("#alertForm").onsubmit=e=>{
    e.preventDefault();
    const {lowPercent,CNY,USD}=e.target.elements;
    updatePrefs({lowPercent:lowPercent.valueAsNumber,balanceLimits:{CNY:CNY.valueAsNumber,USD:USD.valueAsNumber}});
    e.target.parentElement.open=false;
  };
  const form=document.querySelector("#keyForm");
  const key=form.querySelector("input");
  list.onchange=e=>{
    const id=e.target.closest(".connection").dataset.id;
    const hidden=new Set(currentState.prefs.hiddenServices);
    if (e.target.checked) hidden.delete(id); else hidden.add(id);
    updatePrefs({hiddenServices:[...hidden]});
  };
  list.onclick=async e=>{
    const action=e.target.dataset.action;
    if (!action) return;
    const id=e.target.closest(".connection").dataset.id;
    if (id==="codex") return action==="connect"?api.beginOAuth():api.disconnect();
    if (id==="deepseek" && action==="connect") {form.hidden=false;key.focus();return;}
    try {await api.service(id,action);}
    catch {document.querySelector("#serviceHint").textContent=local("连接失败，请重试","Connection failed");}
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const value=key.value.trim();
    key.value="";
    if (value) {form.hidden=true;api.service("deepseek","connect",value);}
  };
  form.querySelector('[type="button"]').onclick=()=>{form.hidden=true;key.value="";};
}
