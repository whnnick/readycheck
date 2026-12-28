"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_PREFS = {
  language: "zh-CN",
  widgetVisible: true,
  widgetAlwaysOnTop: true,
  widgetDisplayMode: "capsule", hiddenServices: [], position: null, museEnabled: false, claudeEnabled: false
};

class PrefsStore {
  constructor(userDataPath) {
    this.filePath = path.join(userDataPath, "readycheck-windows-preferences.json");
  }

  load() {
    try {
      const payload = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(payload);
      return normalizePrefs(parsed);
    } catch {
      return normalizePrefs(DEFAULT_PREFS);
    }
  }

  save(prefs) {
    const normalized = normalizePrefs(prefs);
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
    return normalized;
  }
}

function normalizePrefs(input) {
  const prefs = { ...DEFAULT_PREFS, ...(input || {}) };
  const balanceLimits = {};
  for (const unit of ["CNY","USD"]) {
    const limit = prefs.balanceLimits?.[unit];
    if (Number.isFinite(limit) && limit >= 0) balanceLimits[unit] = limit;
  }
  return {
    balanceLimits,
    lowPercent: Number.isFinite(prefs.lowPercent)&&prefs.lowPercent>0&&prefs.lowPercent<=100 ? prefs.lowPercent : null,
    customCLI:typeof prefs.customCLI==="string"&&path.isAbsolute(prefs.customCLI)&&path.basename(prefs.customCLI).toLowerCase()==="claude.exe"?prefs.customCLI:null,
    recovery:prefs.recovery!==false,
    expiryEnabled:prefs.expiryEnabled!==false,
    expiryHours:Array.isArray(prefs.expiryHours)&&prefs.expiryHours.some(h=>[12,24,48,72].includes(h)) ?
      [12,24,48,72].filter(h=>prefs.expiryHours.includes(h)):[12,24,48,72],
    codexPeriod:["5h","7d"].includes(prefs.codexPeriod)?prefs.codexPeriod:"auto",
    snoozeUntil:Number.isSafeInteger(prefs.snoozeUntil)&&prefs.snoozeUntil>Date.now()&&prefs.snoozeUntil<=Date.now()+3600000?prefs.snoozeUntil:0,
    detailedPosition:Number.isSafeInteger(prefs.detailedPosition?.x)&&Number.isSafeInteger(prefs.detailedPosition?.y)?
      {x:prefs.detailedPosition.x,y:prefs.detailedPosition.y}:null,
    hideFullscreen:prefs.hideFullscreen!==false,
    skippedVersion:typeof prefs.skippedVersion==="string"?prefs.skippedVersion:"",
    autoUpdates:prefs.autoUpdates!==false,
    language: prefs.language === "en" ? "en" : "zh-CN",
    taskbarVisible: prefs.taskbarVisible===true,
    widgetVisible: Boolean(prefs.widgetVisible),
    widgetAlwaysOnTop: Boolean(prefs.widgetAlwaysOnTop),
    widgetDisplayMode: ["detailed","compact","solo"].includes(prefs.widgetDisplayMode)?prefs.widgetDisplayMode:"capsule",
    soloService:Object.hasOwn(require("../capsule-model").names,prefs.soloService)?prefs.soloService:"codex",
    hiddenServices: Object.keys(require("../capsule-model").names).filter(id => Array.isArray(prefs.hiddenServices) && prefs.hiddenServices.includes(id)),
    position: Number.isSafeInteger(prefs.position?.x) && Number.isSafeInteger(prefs.position?.y)
      ? {x:prefs.position.x,y:prefs.position.y} : null,
    tripoEnabled:prefs.tripoEnabled===true,
    museEnabled: prefs.museEnabled === true,
    claudeEnabled: prefs.claudeEnabled === true
  };
}

module.exports = {
  DEFAULT_PREFS,
  PrefsStore,
  normalizePrefs
};
