"use strict";
const api = window.readyCheck;
const bottomStrip = location.pathname.endsWith("/strip.html") || new URLSearchParams(location.search).get("placement")==="bottom";
if(bottomStrip)document.body.classList.add("bottom-strip");
const rail = document.querySelector("#rail");
const reading = document.querySelector("#reading");
let selected, pinned, hoverTimer, drag, serviceRows, english, suppressClick;
const local = (zh,en)=>english ? en : zh;
function mark(row) {
  const icon = {
    codex:'<img src="./readycheck.png" alt="">',
    muse:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor"/><path d="M3 16 Q14 -5 8 11 T14 10 T16 15 Q15 21 21 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    tripo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 22 7v10l-10 5-10-5V7Z M2 7l10 5 10-5M12 12v10" stroke="#b9a1ff" stroke-width="1.8" fill="none"/></svg>',
    deepseek:'<img src="./deepseek.svg" alt="">',
    claude:'<b>›_</b>'
  }[row.id];
  const five=row.id==="codex"&&row.items?.find(i=>i.unit==="5h");
  const week=row.id==="codex"&&row.items?.find(i=>i.unit==="7d");
  if(Number.isFinite(five?.ratio)&&Number.isFinite(week?.ratio)){
    return '<span class="gauge codex dual" style="--angle:'+five.ratio*360+'deg;--week:'+week.ratio*360+
      'deg;--ring:'+(five.ratio<=.4?"#eda66e":"#27d6fc")+'">'+icon+'</span>';
  }
  const color = row.ratio <= .4 ? "#eda66e" : "#27d6fc";
  const angle = Number.isFinite(row.ratio) ? row.ratio*360 : 0;
  return `<span class="gauge ${row.id}" style="--angle:${angle}deg;--ring:${color}">${icon}</span>`;
}

function renderServices(state) {
  english = state.prefs.language === "en";
  if (!rail) return renderConnections(state);
  serviceRows = bottomStrip?capsuleModel.rows(state):capsuleModel.desktopRows(state);
  if (!serviceRows.some(r=>r.id===selected) || (bottomStrip ? !state.prefs.taskbarVisible : state.snoozed || !state.prefs.widgetVisible || !["capsule","solo"].includes(state.prefs.widgetDisplayMode))) closeReading();
  const markup = serviceRows.map(row=>`<button class="meter" data-id="${row.id}" aria-label="${row.name} ${escapeHTML(row.value)} ${escapeHTML(row.unit)}">
    ${mark(row)}<strong>${escapeHTML(row.value)}</strong><small>${escapeHTML(row.unit==="pts"?local("积分","pts"):row.unit)}</small></button>`).join("")+
    (bottomStrip ? "" : `<button id="more" aria-label="${local("更多操作","More actions")}">•••</button>`);
  if (markup !== rail.dataset.last) {rail.innerHTML=markup; rail.dataset.last=markup;}
  if (selected) showReading(selected);
}

function renderConnections(state) {
  const list = document.querySelector("#serviceList");
  const rows = capsuleModel.rows(state,Date.now(),true);
  const titles=english ? ["Overview","Usage","Notifications","Settings"] : ["总览","用量","通知记录","设置"];
  document.querySelectorAll("#side button").forEach((b,i)=>{b.textContent=titles[i];});
  document.querySelector("h1").textContent=document.querySelector("#side [aria-current]").textContent;
  const solo=document.querySelector("#soloService");
  solo.hidden=state.prefs.widgetDisplayMode!=="solo";
  if(!solo.hidden){
    const visible=capsuleModel.rows(state);
    solo.replaceChildren(...visible.map(r=>new Option(r.name,r.id)));
    solo.value=capsuleModel.desktopRows(state)[0]?.id||"";
    solo.onchange=()=>updatePrefs({soloService:solo.value});
  }
  document.querySelector("#period option").textContent=local("自动","Auto");
  document.querySelector("#period").value=state.prefs.codexPeriod;
  document.querySelector("#loginItem").checked=state.loginItem;
  document.querySelector("#taskbarVisible").checked=state.prefs.taskbarVisible;
  const notice=document.querySelector("#taskbarNote");
  const reason=state.snoozed ? "paused" : !capsuleModel.rows(state).length ? "empty" : state.taskbarReason;
  notice.hidden=!state.prefs.taskbarVisible || !reason;
  notice.textContent={
    paused:local("全屏或稍后显示期间，横条暂时隐藏。","Paused during fullscreen or snooze."),
    empty:local("请在总览中连接并勾选至少一个服务。","Connect and select at least one service in Overview."),
    position:local("请检查主屏底部任务栏是否可见，自动隐藏时无法放置横条。","Keep the primary taskbar visible at the bottom and turn off auto-hide."),
    checking:local("正在检测任务栏空位…","Checking taskbar space…"),
    probe:local("暂时无法读取任务栏布局，正在自动重试。","Taskbar layout unavailable. Retrying automatically."),
    space:local("任务栏空位不足，可减少勾选的服务。","No room on the taskbar. Try selecting fewer services.")
  }[reason]||"";
  const limits=document.querySelector("#alertForm");
  if (!limits.matches(":focus-within")) {
    const threshold=limits.elements.lowPercent;
    if(state.prefs.lowPercent!=null&&![...threshold.options].some(o=>o.value===String(state.prefs.lowPercent))){
      threshold.add(new Option(String(state.prefs.lowPercent),String(state.prefs.lowPercent)));
    }
    threshold.value=state.prefs.lowPercent??"";
    for (const unit of ["CNY","USD"]) limits.elements[unit].value=state.prefs.balanceLimits[unit]??"";
  }
  document.querySelector("#connections h2").textContent=local("连接与快捷显示","Connections & Quick Display");
  document.querySelector("#serviceHint").textContent=local(
    "气泡只显示已连接且勾选的服务。Claude Code 通过本机 CLI 登录，需启动会话才能读取额度。Muse 使用独立网页登录，DeepSeek 密钥加密保存在本机。Tripo Studio 若未识别，请按住 Alt 点击网页剩余积分。",
    "The capsule shows selected, connected services. Start a Claude Code CLI session for usage. Muse uses a separate web login. DeepSeek keys are encrypted locally. If needed, Alt-click the remaining credits in Studio.");
  list.innerHTML=Object.entries(capsuleModel.names).map(([id,name])=>{
    const row = rows.find(r=>r.id===id);
    const reason = state.services?.[id]?.error;
    const error = id==="tripo"&&reason==="login"?local("登录后按 Alt 点剩余积分","Alt-click your credits after sign-in"):{login:local("需要登录","Sign in"),missing:local("未找到 claude.exe","CLI missing"),failed:local("读取失败，请重试","Read failed")}[reason];
    const summary = row?.items.map(i=>i.value+" "+(i.unit==="pts"?local("积分","pts"):i.unit)+
      (i.resetAt && id!=="codex" ? " · "+local("重置 ","Reset ")+formatDate(i.resetAt):"")+
      (i.granted!=null ? " · "+local("赠送 ","Granted ")+i.granted+local(" · 充值 "," · Paid ")+i.paid:"")).join(" · ");
    const enabled = state.enabled?.[id];
    const restoring = id==="muse" && enabled && !reason && !row;
    const action = (id==="deepseek" ? local(row?"更换密钥":"输入密钥",row?"Change key":"API key") : local("登录","Sign in"));
    return `<div class="connection" data-id="${id}">
      <label><input type="checkbox" ${state.prefs.hiddenServices.includes(id)?"":"checked"}>${mark(row||{id})}${name}</label>
      <span>${escapeHTML(error||summary||(restoring?local("正在恢复会话","Restoring session"):row?local("等待读数","Waiting"):local("未连接","Disconnected")))}</span>
      ${id==="claude"?'<button data-action="choose">'+local("选择 CLI","Choose CLI")+'</button>':""}
      ${id==="claude"&&state.services?.claude?.session?'<button data-action="stop">'+local("停止读取","Stop reading")+'</button>':""}
      ${id==="claude"&&row&&!state.services?.claude?.session ? '<button data-action="session">'+local("启动会话","Start session")+'</button>':""}
      ${(!row&&!restoring)||id==="deepseek"?'<button data-action="connect">'+action+'</button>':""}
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
  const trend = id==="codex" && row.windowID && Number.isFinite(row.ratio)
    ? capsuleModel.hourlyUsage(currentState.quotaHistory||[],row.windowID) : [];
  const peak=Math.max(.01,...trend);
  const chart=trend.some(n=>n!==null)
    ? '<div class="mini-trend">'+trend.map(n=>n===null?'<i style="height:0"></i>':
      '<i title="'+(n*100).toFixed(2)+' '+local("个百分点","pp")+'" style="height:'+Math.max(3,Math.round(n/peak*100))+'%"></i>').join("")+'</div>'
    : local("正在积累记录","Collecting data");
  reading.innerHTML=`<header><strong>${row.name}</strong>
    <button data-op="pin">${pinned?local("取消固定","Unpin"):local("固定","Pin")}</button>
    <button data-op="close" aria-label="Close">×</button></header>
    <section>${escapeHTML(row.plan || "")}
    ${row.items.map(i=>`<p>${escapeHTML(i.unit==="pts"?local("网页创作积分","Studio credits"):i.unit)} ${Number.isFinite(i.ratio)?local("已用 ","Used ")+(100-Math.round(i.ratio*100))+"%":""} <b>${escapeHTML(i.value)}</b></p>
      ${Number.isFinite(i.ratio)?'<progress max="1" value="'+i.ratio+'"></progress>':""}
      ${i.resetAt?local("重置 ","Reset ")+formatDate(i.resetAt):""}
      ${i.granted!=null?escapeHTML(local("赠送 ","Granted ")+i.granted+local(" · 充值 "," · Paid ")+i.paid):""}`).join("")||
        local("暂时没有有效读数，请检查连接。","No current reading. Check connection.")}
    ${trend.length ? '<p>'+escapeHTML(row.unit)+local(" · 最近 1 小时消耗"," · Consumption over the last hour")+'</p>'+
      local("每柱 5 分钟 · 单位：百分点","5 min/bar · percentage points")+'<br>'+chart : ""}
    </section>
    <footer>${formatRefreshTime(row.at)}<button data-op="refresh">${local("刷新","Refresh")}</button>
    <button data-op="alerts" aria-label="Alerts"><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 8a6 6 0 1 1 12 0v4l2 3H2l2-3zM8 17q2 3 4 0"/></svg></button><button data-op="main">${local("主窗口","Open")}</button></footer>`;
  if (reading.hidden) {reading.hidden=false;api.capsule("open");}
}

if (rail) {
  api.onLayout(({left,offset,bottom,x,height,collapse,edge,width})=>{
    if(collapse)return closeReading();
    if(bottom){
      rail.style.left=x+"px";
      rail.style.height=height+"px";
      return;
    }
    rail.parentElement.classList.toggle("left",left);
    rail.style.width=(width||48)+"px";
    rail.dataset.edge=edge||"";
    rail.style.top=offset+"px";
  });
  if(!bottomStrip)rail.oncontextmenu=e=>{e.preventDefault();api.capsule("menu");};
  rail.onpointerover=e=>{
    const id=e.target.closest(".meter")?.dataset.id;
    clearTimeout(hoverTimer);
    if (!drag && !pinned && id) hoverTimer=setTimeout(()=>showReading(id),350);
  };
  document.documentElement.onmouseleave=()=>{if (!pinned && !drag) closeReading();};
  document.onkeydown=e=>{if(e.key==="Escape")closeReading();};
  rail.onpointerdown=e=>{
    if (bottomStrip||e.button!==0) return;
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
    if (button.id==="more") return api.capsule("menu");
    clearTimeout(hoverTimer);
    const id=button.dataset.id;
    showReading(id);
  };
  rail.onkeydown=e=>{
    if(bottomStrip && ["ArrowLeft","ArrowRight"].includes(e.key)){
      const buttons=[...rail.querySelectorAll("button")];
      buttons[(buttons.indexOf(e.target)+(e.key==="ArrowRight"?1:-1)+buttons.length)%buttons.length].focus();
      return;
    }
    if (e.key==="ArrowDown" || e.key==="ArrowUp") {
      e.preventDefault();
      const buttons=[...rail.querySelectorAll("button")];
      buttons[(buttons.indexOf(e.target)+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length].focus();
    }
  };
  reading.onclick=e=>{
    switch(e.target.closest("button")?.dataset.op) {
      case "close":closeReading();break;
      case "pin":pinned=!pinned;showReading(selected);break;
      case "main":api.showMainWindow("overview",selected);break;
      case "alerts":api.showMainWindow("alerts",selected);break;
      case "refresh":selected==="codex"?api.refresh():api.service(selected,"refresh");break;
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
  document.querySelector("#taskbarVisible").onchange=e=>updatePrefs({taskbarVisible:e.target.checked});
  document.querySelector("#loginItem").onchange=e=>updatePrefs({loginItem:e.target.checked});
  document.querySelector("#alertForm").onsubmit=e=>{
    e.preventDefault();
    const {lowPercent,CNY,USD}=e.target.elements;
    updatePrefs({lowPercent:Number(lowPercent.value)||null,balanceLimits:{CNY:CNY.valueAsNumber,USD:USD.valueAsNumber}});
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

function renderExtras(state){
  const $=id=>document.getElementById(id);
  const auto=state.automation||{status:"off",records:[]};
  const status=code=>({
    empty:local("已检查，暂无卡片","Checked, no credits"),missing:local("卡片消失","Credit disappeared"),
    expired:local("已过期","Expired"),external:local("已在其他位置使用","Redeemed elsewhere"),
    off:local("已关闭","Off"),waiting:local("等待符合条件的卡","Waiting for an eligible credit"),
    unavailable:local("请检查本机 Codex CLI 和账号是否一致","Check the local Codex CLI and matching account"),
    storage:local("记录不可用，已暂停","Storage unavailable, paused"),
    pending:local("结果待核实","Pending verification"),verify:local("卡片变化，暂停并等待核实","Credit changed, check manually"),
    reset:local("重置成功","Reset"),alreadyRedeemed:local("已兑换","Already redeemed"),
    nothingToReset:local("暂无可重置额度","Nothing to reset"),noCredit:local("卡片不可用","No credit")
  })[code]||"—";
  $("autoReset").checked=!!auto.enabled;
  $("autoReset").disabled=!state.connected||auto.status==="storage";
  $("autoReset").onchange=async e=>{
    const on=e.target.checked;
    e.target.checked=!on;
    await api.autoReset(on);
  };
  $("autoLabel").textContent=local("自动使用 Codex 重置卡","Automatically redeem Codex reset credits");
  $("autoInfo").textContent=status(auto.status)+" · "+(auto.oauth?"ReadyCheck OAuth":"Codex CLI")+local(" · 仅到期前一小时内用卡"," · Only during the final hour")+(auto.check?" · "+formatDate(auto.check):"");
  $("autoSummary").textContent=local("执行记录","Redemption history")+" · "+auto.records.length;
  $("autoRecords").replaceChildren(...auto.records.map(r=>{
    const p=document.createElement("p");
    p.textContent=[formatDate(r.at),status(r.status),local("到期 ","Expires ")+formatDate(r.expiry),"×"+r.count].join(" · ");
    return p;
  }));
  const trends=state.services?.deepseek?.trends;
  $("balanceTrend").hidden=!trends?.length;
  if(!trends?.length)return;
  $("balanceDays").onchange=()=>renderExtras(currentState);
  $("balanceTitle").textContent=local("DeepSeek 余额下降","DeepSeek balance decreases");
  $("balanceNote").textContent=local("仅统计间隔不超过 10 分钟且未观察到充值的余额下降。灰点为缺少读数，结果仅供参考。","Observed decreases between readings up to 10 minutes apart, excluding visible top-ups. Dots indicate missing readings.");
  $("balanceChart").replaceChildren(...trends.map(({unit,ranges})=>{
    const index=Number($("balanceDays").value),values=ranges[index];
    const max=Math.max(...values)||1;
    const box=document.createElement("div"), bars=document.createElement("div");
    const sum=values.some(n=>n!==null)?values.reduce((a,b)=>a+b,0).toFixed(4):"—";
    box.textContent=unit+" · "+sum;
    bars.className="balance-bars";
    values.forEach((n,i)=>{
      const bar=document.createElement("span");
      bar.style.height=n===null?"4px":Math.max(1,Math.round(80*n/max))+"px";
      const date=state.services.deepseek.at-(values.length-i-1)*(index?86400000:3600000);
      bar.title=formatDate(date)+" · "+(n===null?"—":n+" "+unit);
      if(n===null)bar.className="missing";
      bars.append(bar);
    });
    box.append(bars);
    return box;
  }));
}
