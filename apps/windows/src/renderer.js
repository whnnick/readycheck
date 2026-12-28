"use strict";

function quotaLabel(key){
  const en={"quota.fiveHour":"5 hours","quota.sevenDay":"7 days","quota.window.codex.5h":"5 hours",
    "quota.window.codex.7d":"7 days","quota.window.codex.primary":"Primary quota","quota.window.codex.secondary":"Weekly quota"};
  return (english?en[key]:labels[key]) || escapeHTML(key);
}
const labels = {
  "quota.fiveHour": "5 小时配额",
  "quota.sevenDay": "7 天配额",
  "quota.window.codex.5h": "5 小时配额",
  "quota.window.codex.7d": "7 天配额",
  "quota.window.codex.primary": "Codex 主限额",
  "quota.window.codex.secondary": "Codex 周限额"
};

const elements = {
  connectionStatus: document.getElementById("connectionStatus"),
  refreshButton: document.getElementById("refreshButton"),
  releaseButton: document.getElementById("releaseButton"),
  widgetRefreshButton: document.getElementById("widgetRefreshButton"),
  widgetVisible: document.getElementById("widgetVisible"),
  widgetAlwaysOnTop: document.getElementById("widgetAlwaysOnTop"),
  widgetDisplayMode: document.getElementById("widgetDisplayMode"),
  widgetModeButtons: document.querySelectorAll("[data-widget-mode-option]"),
  resetWidgetButton: document.getElementById("resetWidgetButton"),
  connectButton: document.getElementById("connectButton"),
  disconnectButton: document.getElementById("disconnectButton"),
  oauthStatusText: document.getElementById("oauthStatusText"),
  language: document.getElementById("language"),
  refreshHelp: document.getElementById("refreshHelp"),
  quotaContent: document.getElementById("quotaContent"),
  quotaRecoveryActions: document.getElementById("quotaRecoveryActions"),
  quotaRetryButton: document.getElementById("quotaRetryButton"),
  quotaReconnectButton: document.getElementById("quotaReconnectButton"),
  quotaConnectButton: document.getElementById("quotaConnectButton"),
  quotaUpdateButton: document.getElementById("quotaUpdateButton"),
  usageTitle: document.getElementById("usageTitle"),
  usageDescription: document.getElementById("usageDescription"),
  usageSourceBadge: document.getElementById("usageSourceBadge"),
  usageDashboard: document.getElementById("usageDashboard"),
  usageRangeButtons: document.querySelectorAll("[data-usage-range]"),
  notificationHistoryTitle: document.getElementById("notificationHistoryTitle"),
  notificationHistorySubtitle: document.getElementById("notificationHistorySubtitle"),
  notificationHistoryBadge: document.getElementById("notificationHistoryBadge"),
  notificationHistoryList: document.getElementById("notificationHistoryList"),
  notificationHistoryOpenButton: document.getElementById("notificationHistoryOpenButton"),
  notificationTestButton: document.getElementById("notificationTestButton"),
  notificationSettingsButton: document.getElementById("notificationSettingsButton"),
  notificationHistoryDialog: document.getElementById("notificationHistoryDialog"),
  notificationHistoryDialogTitle: document.getElementById("notificationHistoryDialogTitle"),
  notificationHistoryDisclaimer: document.getElementById("notificationHistoryDisclaimer"),
  notificationHistoryDialogList: document.getElementById("notificationHistoryDialogList"),
  notificationHistoryCloseButton: document.getElementById("notificationHistoryCloseButton"),
  lastRefresh: document.getElementById("lastRefresh"),
  widgetLastRefresh: document.getElementById("widgetLastRefresh"),
  accountText: document.getElementById("accountText"),
  widgetRoot: document.getElementById("widgetRoot")
};

const isWidget = document.body.dataset.surface === "widget";
let currentState = null;
let usageRangeDays = 1;
let usageWindowID = "codex-primary";
let usageChartHasAnimated = false;
let usageChartContextKey = null;
let usageDataMode = null;
const previousUsageBarsByContext = new Map();
const MAX_USAGE_ATTRIBUTABLE_GAP_MS = 10 * 60 * 1000;

function render(state) {
  currentState = state;
  translateShell(state.prefs.language==="en");
  renderServices(state);
  if(!isWidget)renderExtras(state);
  document.body.dataset.connected = state.connected ? "true" : "false";
  document.body.dataset.widgetMode = bottomStrip ? "capsule" : state.prefs.widgetDisplayMode;

  if (elements.connectionStatus) {
    elements.connectionStatus.textContent = state.connected ? local("Codex 已连接","Codex connected") : local("Codex 未连接","Codex disconnected");
  }
  if (elements.accountText) {
    elements.accountText.textContent = state.accountEmail || local("未连接","Disconnected");
  }
  if (elements.connectButton) {
    elements.connectButton.hidden = state.connected;
    elements.connectButton.disabled = state.status === "authorizing";
    elements.connectButton.textContent = state.status === "authorizing" ? local("授权中…","Signing in…") : local("连接","Connect");
  }
  if (elements.disconnectButton) {
    elements.disconnectButton.hidden = !state.connected;
  }
  if (elements.oauthStatusText) {
    elements.oauthStatusText.textContent = oauthStatusText(state);
  }
  if (elements.refreshButton) {
    elements.refreshButton.disabled = state.isRefreshing;
    elements.refreshButton.textContent = state.isRefreshing ? local("正在刷新…","Refreshing…") : local("刷新","Refresh");
  }
  if (elements.widgetRefreshButton) {
    elements.widgetRefreshButton.disabled = state.isRefreshing;
  }
  if (elements.lastRefresh) {
    elements.lastRefresh.textContent = formatRefreshTime(state.lastRefreshAt);
  }
  if (elements.widgetLastRefresh) {
    elements.widgetLastRefresh.textContent = formatRefreshTime(state.lastRefreshAt);
  }
  if (elements.widgetVisible) {
    elements.widgetVisible.checked = state.prefs.widgetVisible && !state.snoozed;
  }
  if (elements.widgetAlwaysOnTop) {
    elements.widgetAlwaysOnTop.checked = state.prefs.widgetAlwaysOnTop;
  }
  if (elements.widgetDisplayMode) {
    elements.widgetDisplayMode.value = state.prefs.widgetDisplayMode;
  }
  for (const button of elements.widgetModeButtons || []) {
    const active = button.dataset.widgetModeOption === state.prefs.widgetDisplayMode;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  }
  if (elements.language) {
    elements.language.value = state.prefs.language;
  }
  if (elements.refreshHelp) {
    elements.refreshHelp.textContent = state.prefs.language === "en"
      ? "Refreshes every minute while ReadyCheck is running. Manual refresh is also available. Refresh only reads usage."
      : "ReadyCheck 运行时每分钟自动刷新，也可手动刷新。刷新只读取用量。";
  }

  if(!isWidget)dashboard(state);
  renderQuota(state);
  renderRecoveryActions(state);
  renderUsageDashboard(state);
  renderNotificationHistory(state);
}

function renderNotificationHistory(state) {
  if (!elements.notificationHistoryList) {
    return;
  }
  const isEnglish = state.prefs.language === "en";
  const kind=byID("historyFilter").value;
  const records=kind==="legacy"?state.legacyHistory||[]:(state.reminderHistory||[]).filter(r=>!kind||r.kind===kind);
  elements.notificationHistoryTitle.textContent = isEnglish ? "Notification history" : "通知记录";
  elements.notificationHistorySubtitle.textContent = isEnglish
    ? "Local delivery records for quota and Credit alerts."
    : "记录本机额度与 Credits 提醒的投递结果。";
  elements.notificationHistoryBadge.textContent = isEnglish ? "On this device" : "本机记录";
  elements.notificationHistoryOpenButton.textContent = isEnglish ? "View all" : "查看全部";
  elements.notificationTestButton.textContent = isEnglish ? "Test notification" : "测试通知";
  elements.notificationSettingsButton.textContent = isEnglish ? "Notification settings" : "通知设置";
  elements.notificationHistoryOpenButton.hidden = records.length <= 3;
  elements.notificationHistoryDialogTitle.textContent = elements.notificationHistoryTitle.textContent;
  elements.notificationHistoryDisclaimer.textContent = isEnglish
    ? "“Shown by Windows” means Electron received the system show event; banner duration still follows Windows notification settings."
    : "“Windows 已显示”表示 Electron 收到系统 show 事件；横幅停留时间仍取决于 Windows 通知设置。";
  elements.notificationHistoryList.innerHTML = notificationHistoryMarkup(records.slice(0, 3), isEnglish);
  elements.notificationHistoryDialogList.innerHTML = notificationHistoryMarkup(records, isEnglish);
}

function notificationHistoryMarkup(records, isEnglish) {
  if (records.length === 0) {
    return `<div class="notification-history-empty"><strong>${isEnglish ? "No notification records yet" : "暂无通知记录"}</strong><span>${isEnglish ? "Future reminder attempts will appear here with their delivery result." : "后续提醒会在这里显示尝试时间和投递结果。"}</span></div>`;
  }
  return records.map((record) => {
    const status = notificationHistoryStatus(record.status, isEnglish);
    const alertTitles = {
      resetCheck:isEnglish?"Reset credit check":"重置卡检查",
      low:isEnglish?"Codex quota low":"Codex 低额度",
      recovered:isEnglish?"Codex quota recovered":"Codex 额度已恢复",
      balance:isEnglish?"DeepSeek balance low":"DeepSeek 低余额"
    };
    const title = Object.hasOwn(alertTitles,record.kind) ? alertTitles[record.kind]+" · "+escapeHTML(record.unit) : record.kind === "creditsStarted"
      ? (isEnglish ? "Codex Credits started" : "已开始使用 Codex Credits")
      : (record.resetIndex
        ? (isEnglish
          ? `Reset ${record.resetIndex} · ${record.leadHours || 0}-hour alert`
          : `第 ${record.resetIndex} 次重置 · 提前 ${record.leadHours || 0} 小时`)
        : (isEnglish
          ? `Reset credit · ${record.leadHours || 0}-hour alert`
          : `主动重置 · 提前 ${record.leadHours || 0} 小时`));
    const expiry = record.expiresAt
      ? `<span>${isEnglish ? "Expires" : "到期时间"} ${formatNotificationHistoryDate(record.expiresAt, isEnglish)}</span>`
      : "";
    const attempt = record.lastAttemptAt
      ? `<span>${formatNotificationHistoryDate(record.lastAttemptAt, isEnglish)}${record.attemptCount > 1 ? ` · ${isEnglish ? `${record.attemptCount} attempts` : `尝试 ${record.attemptCount} 次`}` : ""}</span>`
      : "";
    const explanation = record.status === "legacyUnknown"
      ? `<span>${isEnglish ? "The older app did not save delivery evidence. This does not indicate a reset-credit reading failure." : "旧版未保存送达凭证，不代表重置读取失败。"}</span>`
      : "";
    return `<article class="notification-history-row"><span class="notification-history-icon ${record.status}">${status.icon}</span><div class="notification-history-copy"><strong>${title}</strong>${expiry}${explanation}${attempt}</div><span class="notification-history-status ${record.status}">${status.label}</span></article>`;
  }).join("");
}

function notificationHistoryStatus(status, isEnglish) {
  if(status==="withdrawn")return {icon:"✓",label:isEnglish?"Withdrawn":"已撤回"};
  if (status === "delivered") {
    return { icon: "✓", label: isEnglish ? "Shown by Windows" : "Windows 已显示" };
  }
  if (status === "failed") {
    return { icon: "!", label: isEnglish ? "Delivery failed" : "投递失败" };
  }
  return { icon: "?", label: isEnglish ? "Past delivery unverified" : "历史送达未验证" };
}

function formatNotificationHistoryDate(value, isEnglish) {
  return new Intl.DateTimeFormat(isEnglish ? "en-US" : "zh-CN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function renderQuota(state) {
  if (!elements.quotaContent) {
    return;
  }

  const mode = state.prefs.widgetDisplayMode;
  const details = state.quota;
  const rows = [];
  if(isWidget && ["detailed","compact"].includes(mode)){
    const services=capsuleModel.rows(state);
    for(const row of services.filter(r=>r.id!=="codex")){
      const summary=row.items.map(i=>escapeHTML(i.value+" "+(i.unit==="pts"?local("积分","pts"):i.unit))+
        (i.resetAt?" · "+formatDate(i.resetAt):"")).join("<br>");
      rows.push(`<div class="connection"><label>${mark(row)}${row.name}</label><span>${summary||"—"}</span></div>`);
    }
    if(!services.some(r=>r.id==="codex")){
      elements.quotaContent.innerHTML=rows.join("")||local("请在主窗口选择已连接的服务","Select connected services in the main window");
      return;
    }
    rows.push("<h3>Codex</h3>");
  }
  const otherServices=isWidget?rows.splice(0,Math.max(0,rows.length-1)):[];
  const visibleWindows = details.windows;
  const firstLimitStateWindowID = visibleWindows.find((window) => limitStateText(window.limitStateCode))?.id || null;

  if (!isWidget || mode === "detailed") {
    const creditsRow = codexCreditsText(details);
    rows.push(`
      <div class="details-grid">
        <span>${isWidget ? local("套餐","Plan") : local("套餐","Plan")}</span><strong>${escapeHTML(details.plan || local("未提供","Unavailable"))}</strong>
        <span>${new Date(details.subscriptionRenewalAt) <= new Date() && details.subscriptionRenewalAt ? local("上次记录有效至","Last recorded through") : local("订阅有效至","Active through")}</span><strong>${formatDate(details.subscriptionRenewalAt) || local("未提供","Unavailable")}</strong>
        ${creditsRow ? `<span>${local("Credits 余额","Credit balance")}</span><strong>${creditsRow}</strong>` : ""}
        ${manualResetExpirationRows(details)}
      </div>
    `);
  }

  for (const window of visibleWindows) {
    const expired=window.resetAt&&Date.parse(window.resetAt)<=Date.now();
    const stale=state.lastRefreshAt&&Date.now()-Date.parse(state.lastRefreshAt)>=300000;
    const ratio = !expired&&!stale&&Number.isFinite(window.remainingRatio) ? window.remainingRatio : null;
    const percent = ratio === null ? "—" : `${Math.round(ratio * 100)}%`;
    const progress = ratio === null ? 0 : Math.min(Math.max(ratio, 0), 1) * 100;
    const serverWarning = window.id === firstLimitStateWindowID ? limitStateText(window.limitStateCode) : null;
    const warning = serverWarning || quotaWarning(ratio);
    const warningClass = serverWarning ? "critical" : urgencyClass(ratio);
    const windowLabel = displayWindowLabel(window);
    rows.push(`
      <article class="quota-row">
        <div class="quota-row-heading">
          <strong>${windowLabel}</strong>
          <span>${percent}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${urgencyClass(ratio)}" style="width:${progress}%"></div>
        </div>
        <div class="quota-row-footer">
          <p>${formatDate(window.resetAt) || local("等待连接后刷新","No reset time")}</p>
          ${warning ? `<p class="quota-warning ${warningClass}">${warning}</p>` : ""}
        </div>
      </article>
    `);
  }

  if (visibleWindows.length === 0) {
    rows.push(`<p class="muted">${local("当前额度窗口暂不可用。","Quota windows unavailable.")}</p>`);
  }

  elements.quotaContent.innerHTML = rows.concat(otherServices).join("");
}

function codexCreditsText(details) {
  if (details.creditsUnlimited === true) {
    return local("无限","Unlimited");
  }
  if (details.creditBalance === null || details.creditBalance === undefined || details.creditBalance === "") {
    return null;
  }

  const value = Number(details.creditBalance);
  if (!Number.isFinite(value) || value < 0) {
    return null;
  }
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(value);
}

function manualResetExpirationRows(details) {
  const expirations = Array.isArray(details.manualResetExpirations)
    ? details.manualResetExpirations
    : (details.manualResetExpiresAt ? [details.manualResetExpiresAt] : []);
  const resetCount = Number.isInteger(details.manualResetCount)
    ? details.manualResetCount
    : (expirations.length > 0 ? expirations.length : null);
  const label = isWidget ? local("重置过期","Reset expiry") : local("主动重置过期时间（GMT+8）","Reset expiry (UTC+8)");

  if (resetCount === null) {
    return `<span>${label}</span><strong>${local("暂时无法读取","Unavailable")}</strong>`;
  }
  if (resetCount === 0) {
    return `<span>${label}</span><strong>${local("暂无可用主动重置","No reset credits available")}</strong>`;
  }

  return Array.from({ length: resetCount }, (_, index) => `
    <span>${index === 0 ? label : ""}</span>
    <strong>${english ? "#"+(index+1) : `第 ${index + 1} 次`} · ${expirations[index] ? formatDate(expirations[index]) : local("过期时间暂不可用","Expiry unavailable")}</strong>
  `).join("");
}

function renderRecoveryActions(state) {
  if (!elements.quotaRecoveryActions) {
    return;
  }

  const action = state.recoveryAction || "none";
  elements.quotaRecoveryActions.hidden = action === "none";
  elements.quotaRetryButton.hidden = action !== "retry" && action !== "checkForUpdates";
  elements.quotaReconnectButton.hidden = action !== "reconnect";
  elements.quotaConnectButton.hidden = action !== "connect";
  elements.quotaUpdateButton.hidden = action !== "checkForUpdates";
}

let showLocal=false;
const switchUsage=document.querySelector("#switchUsage");
switchUsage?.addEventListener("click",()=>{showLocal=!showLocal;renderUsageDashboard(currentState);});
function renderUsageDashboard(state) {
  if (!elements.usageDashboard) {
    return;
  }

  switchUsage.hidden=!state.quota?.tokenUsage;
  switchUsage.textContent=showLocal?"Token":local("额度消耗","Quota usage");
  if (!showLocal && state.quota?.tokenUsage) {
    renderOfficialTokenUsage(state.quota.tokenUsage);
    return;
  }

  configureUsageMode("local");
  for (const button of elements.usageRangeButtons) {
    button.classList.toggle("active", Number(button.dataset.usageRange) === usageRangeDays);
  }

  const now = Date.now();
  const bucketSize = usageBucketSizeMs();
  const chartRangeEnd = alignedUsageRangeEnd(now, bucketSize);
  const chartRangeStart = chartRangeEnd - usageRangeDays * 24 * 60 * 60 * 1000;
  const cutoff = now - usageRangeDays * 24 * 60 * 60 * 1000;
  const series = historySeries(state.quotaHistory || []);
  if (series.length === 0) {
    elements.usageDashboard.innerHTML = `
      <div class="usage-empty">
        <strong>${local("正在收集本地记录","Collecting local readings")}</strong>
        <p>${local("完成两次成功刷新后，这里会展示检测到的额度消耗。","Consumption appears after two successful readings.")}</p>
      </div>
    `;
    return;
  }

  const availableSeries = series;
  if (availableSeries.length === 0) {
    elements.usageDashboard.innerHTML = `
      <div class="usage-empty">
        <strong>${local("正在收集额度记录","Collecting quota readings")}</strong>
        <p>${local("完成两次成功刷新后，这里会展示检测到的额度消耗。","Consumption appears after two successful readings.")}</p>
      </div>
    `;
    return;
  }
  if (!availableSeries.some((item) => item.windowID === usageWindowID)) {
    usageWindowID = availableSeries[0].windowID;
  }
  const selected = availableSeries.find((item) => item.windowID === usageWindowID) || availableSeries[0];
  const selectedPoints = selected.points.filter((point) => point.timestamp >= chartRangeStart && point.timestamp <= now);
  const latest = selected.points.at(-1);
  const allBars = usageBars(selected.points, chartRangeStart, chartRangeEnd, bucketSize);
  const bars = observedUsageBars(allBars, selectedPoints[0] && selectedPoints[0].timestamp);
  const shouldAnimateChart = selectedPoints.length >= 2 && !usageChartHasAnimated;
  const chartContextKey = `${usageRangeDays}:${selected.windowID}`;
  const shouldFadeChart = usageChartHasAnimated && usageChartContextKey !== chartContextKey;
  const previousChart = previousUsageBarsByContext.get(chartContextKey) || { values: new Map(), maximum: null };
  const chartMaximum = usageChartMaximum(bars.map((bar) => bar.consumedPercent));
  const chartStart = bars[0] ? bars[0].start : cutoff;
  const chartEnd = bars.at(-1) ? bars.at(-1).end : now;
  const metricCards = availableSeries.map((item) => (
    usageMetric(usageWindowLabel(item), item, cutoff)
  )).join("");
  elements.usageDashboard.innerHTML = `
    <div class="usage-metrics">
      ${metricCards}
      <div class="usage-metric data-status"><span>${local("数据状态","Data status")}</span><strong>${local("最近记录","Latest reading")} ${formatHistoryTime(latest.timestamp)}</strong><small>${local("成功刷新后按 1 分钟采样","One sample per minute")}</small></div>
    </div>
    ${!bars.some(b=>b.consumedPercent!==null) ? `
      <div class="usage-empty">
        <strong>${local("正在积累使用记录","Collecting usage data")}</strong>
        <p>${local("完成两次成功刷新后，这里会展示检测到的额度消耗。","Consumption appears after two successful readings.")}</p>
      </div>
    ` : `
      <div class="usage-chart-wrap">
        <div class="usage-chart-heading"><strong>${usageWindowLabel(selected)} · ${local("每时段消耗","Consumption per period")}</strong><span>${local("非零柱显示百分比","Nonzero bars show percentages")}</span></div>
        ${usageChart(bars, chartStart, chartEnd, {
          shouldAnimateChart,
          shouldFadeChart,
          previousValues: previousChart.values,
          previousMaximum: previousChart.maximum,
          maximum: chartMaximum
        })}
        ${bars.every((bar) => bar.consumedPercent === 0) ? `<p class="usage-zero">${local("该时间范围内未检测到额度下降。","No decrease observed in this period.")}</p>` : ""}
        <p class="usage-explanation">${latest.ratio <= 0 ? local("当前剩余 0% 不代表使用量为 0；零柱表示该时段未检测到新的额度下降。","Zero remaining does not imply zero usage. Empty bars indicate no new decrease.") : local("统计本地成功刷新之间的额度下降，不代表 Token 数量；额度重置、恢复和长时间无数据不会计入消耗。","Observed quota decreases exclude resets, recoveries and long gaps.")}</p>
      </div>
    `}
  `;
  if (shouldAnimateChart) {
    usageChartHasAnimated = true;
  }
  usageChartContextKey = chartContextKey;
  previousUsageBarsByContext.set(
    chartContextKey,
    {
      values: new Map(bars.map((bar) => [bar.start, bar.consumedPercent])),
      maximum: chartMaximum
    }
  );
}

function configureUsageMode(mode) {
  if (usageDataMode === mode && elements.usageTitle.dataset.language === document.documentElement.lang) {
    return;
  }
  const changedMode = usageDataMode!==mode;
  elements.usageTitle.dataset.language=document.documentElement.lang;
  usageDataMode = mode;
  usageChartHasAnimated = false;
  usageChartContextKey = null;
  previousUsageBarsByContext.clear();

  const official = mode === "official";
  const ranges = official
    ? [[7, local("7 天","7 days")], [30, local("30 天","30 days")], [90, local("90 天","90 days")]]
    : [[1, local("24 小时","24 hours")], [7, local("7 天","7 days")], [30, local("30 天","30 days")]];
  if(changedMode) usageRangeDays = official ? 30 : 1;
  elements.usageTitle.textContent = official ? local("近期 Token 使用","Recent token usage") : local("近期额度消耗","Recent consumption");
  elements.usageDescription.textContent = official
    ? local("按天展示当前 Codex 账户的实际 Token 使用量。","Daily token usage reported for the current Codex account.")
    : local("柱形表示每个时段检测到的额度下降，单位为百分点。","Bars show observed quota decreases in percentage points.");
  elements.usageSourceBadge.textContent = official ? local("Codex 官方数据","Official Codex data") : local("本地记录","Local history");
  elements.usageSourceBadge.classList.toggle("official", official);
  [...elements.usageRangeButtons].forEach((button, index) => {
    button.dataset.usageRange = String(ranges[index][0]);
    button.textContent = ranges[index][1];
  });
}

function renderOfficialTokenUsage(tokenUsage) {
  configureUsageMode("official");
  for (const button of elements.usageRangeButtons) {
    button.classList.toggle("active", Number(button.dataset.usageRange) === usageRangeDays);
  }

  const buckets = (tokenUsage.dailyBuckets || [])
    .map((bucket) => ({
      timestamp: new Date(`${bucket.startDate}T00:00:00Z`).getTime(),
      date: bucket.startDate,
      tokens: Number(bucket.tokens)
    }))
    .filter((bucket) => Number.isFinite(bucket.timestamp) && Number.isFinite(bucket.tokens))
    .sort((left, right) => left.timestamp - right.timestamp)
    .filter(bucket=>bucket.timestamp>=new Date().setUTCHours(0,0,0,0)-(usageRangeDays-1)*86400000 && bucket.timestamp<=Date.now());
  const summary = tokenUsage.summary || {};
  const contextKey = `official:${usageRangeDays}`;
  const shouldAnimateChart = !usageChartHasAnimated;
  const shouldFadeChart = usageChartHasAnimated && usageChartContextKey !== contextKey;

  elements.usageDashboard.innerHTML = `
    <p>${capsuleModel.comparisons(tokenUsage.dailyBuckets||[]).map(([a,b],i)=>
      (i?local("近 7 个完整日 / 前 7 日","Last 7 full days / prior 7"):local("今日至今 / 昨日","Today so far / yesterday"))+" UTC · "+
      [a,b].map(n=>n==null?"—":formatNumber(n)).join(" / ")+(a!=null&&b>0?" ("+((a/b-1)*100).toFixed(1)+"%)":"")).join("　")}</p>
    <div class="usage-metrics official-token-metrics">
      ${tokenMetric(local("累计 Token","Total tokens"), compactNumber(summary.lifetimeTokens))}
      ${tokenMetric(local("单日峰值","Daily peak"), compactNumber(summary.peakDailyTokens))}
      ${tokenMetric(local("当前连续使用","Current streak"), `${Number(summary.currentStreakDays) || 0} ${local("天","days")}`)}
    </div>
    ${buckets.length === 0 ? `
      <div class="usage-empty">
        <strong>${local("暂无 Token 使用记录","No token history")}</strong>
        <p>${local("Codex 返回每日使用数据后会显示在这里。","Waiting for daily Codex usage.")}</p>
      </div>
    ` : `
      <div class="usage-chart-wrap">
        <div class="usage-chart-heading"><strong>${local("每日 Token 使用","Daily token usage")}</strong><span>${usageRangeDays} ${local("天","days")}</span></div>
        ${officialTokenChart(buckets, { shouldAnimateChart, shouldFadeChart })}
        <p class="usage-explanation">${local("数据由本机 Codex app-server 提供，不通过模型调用探测，不消耗模型额度。","Reported by the local Codex app-server without model requests.")}</p>
      </div>
    `}
  `;
  if (shouldAnimateChart && buckets.length > 0) {
    usageChartHasAnimated = true;
  }
  usageChartContextKey = contextKey;
}

function tokenMetric(label, value) {
  return `<div class="usage-metric"><span>${label}</span><strong>${value}</strong></div>`;
}

function officialTokenChart(buckets, animation) {
  const width = 760;
  const height = 184;
  const padding = { top: 18, right: 12, bottom: 28, left: 48 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const maximum = niceTokenMaximum(buckets.map((bucket) => bucket.tokens));
  const slotWidth = plotWidth / Math.max(buckets.length, 1);
  const barWidth = Math.max(3, Math.min(14, slotWidth * 0.62));
  const columns = buckets.map((bucket, index) => {
    const barHeight = bucket.tokens <= 0 ? 0 : Math.max(1, (bucket.tokens / maximum) * plotHeight);
    const x = padding.left + (index + 0.5) * slotWidth - barWidth / 2;
    const y = padding.top + plotHeight - barHeight;
    const animationClass = animation.shouldAnimateChart ? " animate" : "";
    return `<rect class="chart-bar token${animationClass}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="${Math.min(3, barWidth / 2).toFixed(1)}"><title>${bucket.date}：${formatNumber(bucket.tokens)} Token</title></rect>`;
  }).join("");
  const yLabels = [maximum, maximum / 2, 0].map((value, index) => {
    const y = padding.top + index * (plotHeight / 2);
    return `<line class="chart-grid" x1="${padding.left}" y1="${y.toFixed(1)}" x2="${width - padding.right}" y2="${y.toFixed(1)}"></line><text class="chart-label" x="${padding.left - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end">${compactNumber(value)}</text>`;
  }).join("");
  const dates = [buckets[0], buckets[Math.floor((buckets.length - 1) / 2)], buckets.at(-1)];
  const xLabels = dates.map((bucket, index) => {
    const x = padding.left + index * (plotWidth / 2);
    return `<text class="chart-label" x="${x.toFixed(1)}" y="${height - 7}" text-anchor="${index === 0 ? "start" : index === 2 ? "end" : "middle"}">${formatTokenDate(bucket.timestamp)}</text>`;
  }).join("");
  const chartClass = animation.shouldFadeChart ? "usage-chart switching" : "usage-chart";
  return `<svg class="${chartClass}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${local("近期 Token 使用柱状图","Token usage chart")}">${yLabels}${columns}${xLabels}</svg>`;
}

function niceTokenMaximum(values) {
  const highest = Math.max(...values, 0);
  if (highest <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(highest));
  return Math.ceil((highest * 1.12) / magnitude) * magnitude;
}

function compactNumber(value) {
  const number = Number(value) || 0;
  return new Intl.NumberFormat(undefined, {
    notation: number >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: 1
  }).format(number);
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

function formatTokenDate(timestamp) {
  return new Date(timestamp).toLocaleDateString([], { timeZone:"UTC", month: "numeric", day: "numeric" });
}

function historySeries(samples) {
  const grouped = new Map();
  for (const [index,sample] of samples.entries()) {
    for (const value of sample.values || []) {
      const key = value.windowID;
      if (!grouped.has(key)) {
        grouped.set(key, {
          windowID: key,
          labelKey: value.labelKey,
          displayLabel: value.displayLabel || null,
          points: []
        });
      }
      grouped.get(key).points.push({ index,resetAt:value.resetAt,timestamp: new Date(sample.recordedAt).getTime(), ratio: value.remainingRatio });
    }
  }
  return [...grouped.values()];
}

function consumedPercent(series, start) {
  if (!series || series.points.length < 2) {
    return null;
  }
  let consumed = null;
  for (let index = 1; index < series.points.length; index += 1) {
    const previous = series.points[index - 1];
    const current = series.points[index];
    const delta=capsuleModel.decrease(previous,current,start,Date.now(),MAX_USAGE_ATTRIBUTABLE_GAP_MS);
    if(delta!==null)consumed=(consumed??0)+delta;
  }
  return consumed===null?null:Number((consumed*100).toFixed(2));
}

function usageMetric(label, series, cutoff) {
  const latest = series && series.points.at(-1);
  const remaining = latest ? Math.round(latest.ratio * 100) : null;
  const consumed = consumedPercent(series, cutoff);
  const selected = series && series.windowID === usageWindowID ? " selected" : "";
  const unavailable = series ? "" : " unavailable";
  return `<button class="usage-metric selectable${selected}${unavailable}" data-usage-window="${series ? escapeHTML(series.windowID) : ""}" ${series ? "" : "disabled"}>
    <span>${label}${selected ? local(" · 当前查看"," · Selected") : ""}</span>
    <strong>${consumed === null ? local("记录中","Collecting data") : `${consumed}${local(" 个百分点消耗"," pp consumed")}`}</strong>
    <small>${local("当前剩余 ","Remaining ")}<b class="${remaining !== null && remaining < 25 ? "critical-text" : ""}">${remaining === null ? "--" : `${remaining}%`}</b></small>
  </button>`;
}

function usageBucketSizeMs() {
  if (usageRangeDays === 1) return 60 * 60 * 1000;
  if (usageRangeDays === 7) return 6 * 60 * 60 * 1000;
  return 24 * 60 * 60 * 1000;
}

function alignedUsageRangeEnd(timestamp, bucketSize) {
  return (Math.floor(timestamp / bucketSize) + 1) * bucketSize;
}

function usageBars(points, start, end, bucketSize) {
  const count = Math.ceil((end - start) / bucketSize);
  const bars = Array.from({ length: count }, (_, index) => ({
    start: start + index * bucketSize,
    end: Math.min(start + (index + 1) * bucketSize, end),
    consumedPercent: null
  }));
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const delta=capsuleModel.decrease(previous,current,start,Math.min(Date.now(),end),MAX_USAGE_ATTRIBUTABLE_GAP_MS);
    if(delta===null){
      continue;
    }
    const bucketIndex = Math.min(bars.length - 1, Math.max(0, Math.floor((current.timestamp - start) / bucketSize)));
    bars[bucketIndex].consumedPercent=(bars[bucketIndex].consumedPercent??0)+delta*100;
  }
  return bars;
}

function observedUsageBars(bars, firstObservedAt) {
  if (!Number.isFinite(firstObservedAt)) {
    return [];
  }
  return bars.filter((bar) => bar.end > firstObservedAt);
}

function usageChart(bars, start, end, animation) {
  const width = 760;
  const height = 184;
  const padding = { top: 12, right: 12, bottom: 28, left: 32 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const maximum = animation.maximum;
  const barWidth = 12;
  const columns = bars.map((bar, index) => {
    const value = bar.consumedPercent;
    if(value===null)return "";
    const barHeight = (value / maximum) * plotHeight;
    const x = padding.left + (index + 0.5) * (plotWidth / bars.length) - barWidth / 2;
    const y = padding.top + plotHeight - barHeight;
    const previousValue = animation.previousValues.get(bar.start);
    const shouldAnimateDelta = !animation.shouldAnimateChart
      && !animation.shouldFadeChart
      && value > 0
      && value > (previousValue || 0);
    const animationClass = animation.shouldAnimateChart ? " animate" : shouldAnimateDelta ? " delta" : "";
    const previousHeightRatio = animation.previousMaximum
      ? (previousValue || 0) / animation.previousMaximum
      : 0;
    const targetHeightRatio = value / maximum;
    const startScale = shouldAnimateDelta && targetHeightRatio > 0
      ? Math.max(0, previousHeightRatio / targetHeightRatio)
      : 1;
    const animationStyle = shouldAnimateDelta ? ` style="--bar-start-scale:${startScale.toFixed(4)}"` : "";
    const valueLabel = value > 0
      ? `<text class="chart-value" x="${(x + barWidth / 2).toFixed(1)}" y="${Math.max(8, y - 4).toFixed(1)}" text-anchor="middle">${Math.round(value)}%</text>`
      : "";
    return `<rect class="chart-bar${animationClass}"${animationStyle} x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth}" height="${barHeight.toFixed(1)}" rx="3"><title>${formatHistoryTime(bar.start)} - ${formatHistoryTime(bar.end)}${local("：消耗 ",": ")}${value.toFixed(1)}${local(" 个百分点"," pp")}</title></rect>${valueLabel}`;
  }).join("");
  const yLabels = [maximum, maximum / 2, 0].map((value, index) => {
    const y = padding.top + index * (plotHeight / 2);
    return `<line class="chart-grid" x1="${padding.left}" y1="${y.toFixed(1)}" x2="${width - padding.right}" y2="${y.toFixed(1)}"></line><text class="chart-label" x="${padding.left - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end">${Math.round(value)}</text>`;
  }).join("");
  const xLabels = [start, start + (end - start) / 2, end].map((timestamp) => {
    const x = padding.left + ((timestamp - start) / Math.max(end - start, 1)) * plotWidth;
    return `<text class="chart-label" x="${x.toFixed(1)}" y="${height - 7}" text-anchor="middle">${formatUsageAxisTime(timestamp)}</text>`;
  }).join("");
  const chartClass = animation.shouldFadeChart ? "usage-chart switching" : "usage-chart";
  return `<svg class="${chartClass}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${local("近期额度消耗柱状图","Consumption chart")}">
    ${yLabels}${columns}${xLabels}
  </svg>`;
}

function usageChartMaximum(values) {
  const highest = Math.max(...values, 0);
  const headroom = Math.max(1, highest * 0.15);
  return Math.max(5, Math.ceil((highest + headroom) / 5) * 5);
}

function usageWindowLabel(series) {
  if (series.displayLabel) {
    const label = series.labelKey === "quota.window.codex.secondary"
      ? `${series.displayLabel}${local(" · 次级"," · Secondary")}`
      : series.displayLabel;
    return escapeHTML(label);
  }
  return quotaLabel(series.labelKey);
}

function formatUsageAxisTime(timestamp) {
  const date = new Date(timestamp);
  if (usageRangeDays === 1) return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (usageRangeDays === 7) return date.toLocaleDateString([], { weekday: "short", hour: "2-digit" });
  return date.toLocaleDateString([], { month: "numeric", day: "numeric" });
}

function formatHistoryTime(value) {
  return new Date(value).toLocaleString([], { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatRefreshTime(value) {
  if (!value) {
    return local("尚未刷新","Not refreshed");
  }
  return `${local("上次刷新 ","Updated ")}${new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

function formatDate(value) {
  if (!value) {
    return "";
  }
  return new Date(value).toLocaleString([], {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function urgencyClass(ratio) {
  if (ratio === null) {
    return "unknown";
  }
  if (Math.round(ratio * 100) === 0) {
    return "exhausted";
  }
  if (ratio < 0.25) {
    return "critical";
  }
  if (ratio < 0.5) {
    return "warning";
  }
  return "normal";
}

function quotaWarning(ratio) {
  const urgency = urgencyClass(ratio);
  if (!["warning", "critical", "exhausted"].includes(urgency)) {
    return "";
  }
  if (urgency === "exhausted") {
    return local("额度用尽，等待重置","Quota exhausted, awaiting reset");
  }
  return urgency === "critical" ? local("额度很低","Very low") : local("额度偏低","Low");
}

function displayWindowLabel(window) {
  const base = typeof window.displayLabel === "string" ? window.displayLabel.trim() : "";
  if (base) {
    return escapeHTML(window.labelKey === "quota.window.codex.secondary" ? `${base}${local(" · 次级"," · Secondary")}` : base);
  }
  return quotaLabel(window.labelKey);
}

function escapeHTML(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function limitStateText(code) {
  const messages = {
    rate_limit_reached: local("额度用尽，等待重置","Quota exhausted, awaiting reset"),
    workspace_owner_credits_depleted: local("工作区 Credits 已用尽","Workspace credits exhausted"),
    workspace_member_credits_depleted: local("可用 Credits 已用尽","Credits exhausted"),
    workspace_owner_usage_limit_reached: local("工作区已达到使用上限","Workspace limit reached"),
    workspace_member_usage_limit_reached: local("成员已达到使用上限","Member limit reached")
  };
  return code ? (messages[code] || local("已达到使用上限","Limit reached")) : "";
}

function oauthStatusText(state) {
  if (state.status === "authorizing") {
    return local("已打开浏览器授权页。若页面提示 Country, region, or territory not supported，说明当前网络或账号地区不被 OpenAI OAuth 接受，ReadyCheck 无法绕过，请更换受支持的网络环境后重试。","Complete authorization in your browser. OpenAI OAuth requires a supported region.");
  }
  if (state.status === "authorizationFailed") {
    return local("授权失败。请重新点击连接；如果浏览器显示地区不支持，需要更换受支持的网络环境后重试。","Sign-in failed. Retry from a supported region.");
  }
  if (state.connected) {
    return local("Codex 已连接。刷新只读取用量数据，不调用模型。","Connected. Refresh reads usage without running a model.");
  }
  return local("通过 Codex OAuth 授权，token 使用 Electron safeStorage 加密保存。刷新只读取用量数据，不调用模型。","Codex uses OAuth and encrypted local storage. Refresh only reads usage.");
}

async function updatePrefs(partial) {
  const next = await window.readyCheck.updatePrefs(partial);
  render(next);
}

function wireEvents() {
  if (elements.refreshButton) {
    elements.refreshButton.addEventListener("click", () => window.readyCheck.refresh());
  }
  if (elements.widgetRefreshButton) {
    elements.widgetRefreshButton.addEventListener("click", (event) => {
      event.stopPropagation();
      window.readyCheck.refresh();
    });
  }
  if (elements.releaseButton) {
    elements.releaseButton.addEventListener("click", () => window.readyCheck.update("check"));
  }
  if (elements.connectButton) {
    elements.connectButton.addEventListener("click", () => window.readyCheck.beginOAuth());
  }
  if (elements.quotaRetryButton) {
    elements.quotaRetryButton.addEventListener("click", () => window.readyCheck.refresh());
    elements.quotaReconnectButton.addEventListener("click", () => window.readyCheck.beginOAuth());
    elements.quotaConnectButton.addEventListener("click", () => window.readyCheck.beginOAuth());
    elements.quotaUpdateButton.addEventListener("click", () => window.readyCheck.update("check"));
  }
  for (const button of elements.usageRangeButtons || []) {
    button.addEventListener("click", () => {
      usageRangeDays = Number(button.dataset.usageRange);
      renderUsageDashboard(currentState);
    });
  }
  if (elements.usageDashboard) {
    elements.usageDashboard.addEventListener("click", (event) => {
      const button = event.target.closest("[data-usage-window]");
      if (!button || !button.dataset.usageWindow) return;
      usageWindowID = button.dataset.usageWindow;
      renderUsageDashboard(currentState);
    });
  }
  if (elements.notificationHistoryOpenButton) {
    elements.notificationHistoryOpenButton.addEventListener("click", () => {
      elements.notificationHistoryDialog.showModal();
    });
  }
  if (elements.notificationTestButton) {
    elements.notificationTestButton.addEventListener("click", async () => {
      const isEnglish = currentState && currentState.prefs.language === "en";
      elements.notificationTestButton.disabled = true;
      elements.notificationTestButton.textContent = isEnglish ? "Testing..." : "测试中…";
      const result = await window.readyCheck.testNotification();
      elements.notificationTestButton.textContent = result.delivered
        ? (isEnglish ? "Windows reported shown" : "Windows 已报告显示")
        : (isEnglish ? "Check settings" : "检查设置");
      elements.notificationTestButton.disabled = false;
    });
  }
  if (elements.notificationSettingsButton) {
    elements.notificationSettingsButton.addEventListener("click", () => window.readyCheck.openNotificationSettings());
  }
  if (elements.notificationHistoryCloseButton) {
    elements.notificationHistoryCloseButton.addEventListener("click", () => {
      elements.notificationHistoryDialog.close();
    });
  }
  if (elements.notificationHistoryDialog) {
    elements.notificationHistoryDialog.addEventListener("click", (event) => {
      if (event.target === elements.notificationHistoryDialog) {
        elements.notificationHistoryDialog.close();
      }
    });
  }
  if (elements.disconnectButton) {
    elements.disconnectButton.addEventListener("click", () => window.readyCheck.disconnect());
  }
  if (elements.widgetVisible) {
    elements.widgetVisible.addEventListener("change", () => updatePrefs({ widgetVisible: elements.widgetVisible.checked }));
  }
  if (elements.widgetAlwaysOnTop) {
    elements.widgetAlwaysOnTop.addEventListener("change", () => updatePrefs({ widgetAlwaysOnTop: elements.widgetAlwaysOnTop.checked }));
  }
  if (elements.widgetDisplayMode) {
    elements.widgetDisplayMode.addEventListener("change", () => updatePrefs({ widgetDisplayMode: elements.widgetDisplayMode.value }));
  }
  for (const button of elements.widgetModeButtons || []) {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      updatePrefs({ widgetDisplayMode: button.dataset.widgetModeOption });
    });
  }
  if (elements.language) {
    elements.language.addEventListener("change", () => updatePrefs({ language: elements.language.value }));
  }
  if (elements.resetWidgetButton) {
    elements.resetWidgetButton.addEventListener("click", () => window.readyCheck.resetWidgetPosition());
  }
  if (elements.widgetRoot) {
    elements.widgetRoot.addEventListener("click", (event) => {
      if (event.target.closest("button, select, input")) {
        return;
      }
      window.readyCheck.showMainWindow();
    });
  }
}

wireEvents();
window.readyCheck.onState(render);
window.readyCheck.getState().then(render);
