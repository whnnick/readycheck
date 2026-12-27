"use strict";
const fs = require("node:fs");
const path = require("node:path");

class ReadingAlerts {
  constructor(directory) {
    this.file = path.join(directory,"reading-alerts.json");
    try {
      const data = JSON.parse(fs.readFileSync(this.file,"utf8"));
      this.low = new Set(data.low);
      this.history = data.history.filter(item=>["low","recovered","balance"].includes(item.kind));
    } catch {
      this.low = new Set();
      this.history = [];
    }
    this.pending = new Set();
  }

  async check(rows, prefs, owner, notify) {
    for (const row of rows) {
      if (row.id!=="codex" && row.id!=="deepseek") continue;
      for (const item of row.items) {
        const balance = row.id==="deepseek";
        const limit = balance ? prefs.balanceLimits[item.unit] : prefs.lowPercent;
        if (!Number.isFinite(limit) || (!balance && !["5h","7d"].includes(item.unit))) continue;
        const value = balance ? Number(item.value) : item.ratio*100;
        if ((!balance && !Number.isFinite(item.ratio)) || !Number.isFinite(value)) continue;
        const key = [balance ? "balance" : owner,item.unit,limit].join("/");
        const low = value <= limit;
        if (this.pending.has(key) || low===this.low.has(key)) continue;
        if (balance && !low) {
          this.low.delete(key);
          this.save();
          continue;
        }
        this.pending.add(key);
        try {
          const event = {type:balance?"balance":low?"low":"recovered",unit:item.unit,value:item.value};
          const delivered = await notify(event);
          if (delivered) {
            if (low) this.low.add(key); else this.low.delete(key);
          }
          this.history.unshift({kind:event.type,unit:event.unit,status:delivered?"delivered":"failed",
            lastAttemptAt:new Date().toISOString(),attemptCount:1});
          this.history.length=Math.min(this.history.length,50);
          this.save();
        } finally {this.pending.delete(key);}
      }
    }
  }

  clearBalance() {
    for (const key of this.low) if (key.startsWith("balance/")) this.low.delete(key);
    this.save();
  }

  save() {
    try {fs.writeFileSync(this.file,JSON.stringify({low:[...this.low],history:this.history}));}
    catch { /* Keep session state if the local store is unavailable. */ }
  }
}
module.exports = {ReadingAlerts};
