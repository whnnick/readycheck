"use strict";
const { screen } = require("./platform");
const { place, height, desktopRows } = require("./capsule-model");

class CapsuleWindow {
  constructor(win,save) {
    this.win = win;
    this.save = save;
    this.expanded = false;
  }

  sync(state) {
    this.solo=state.prefs.widgetDisplayMode==="solo";
    this.active = this.solo||state.prefs.widgetDisplayMode === "capsule";
    if (!this.active) { this.expanded=false;return; }
    const list=desktopRows(state);
    this.count=list.length;
    this.balance=["deepseek","tripo"].includes(list[0]?.id);
    if (state.snoozed || !state.prefs.widgetVisible || !this.count) {
      this.expanded=false;
      this.win.hide();
      return;
    }
    this.point ||= state.prefs.position;
    this.layout();
    if (!this.win.isVisible() && !this.win.webContents.isLoadingMainFrame()) this.win.showInactive();
  }

  layout() {
    const area = (this.point ? screen.getDisplayNearestPoint(this.point) : screen.getPrimaryDisplay()).workArea;
    const h = height(this.count);
    this.point = place(this.point || {x:area.x+area.width-60,y:area.y+area.height-h-64},this.count,area);
    const edge=this.point.x===area.x?"left":this.point.x===area.x+area.width-48?"right":"";
    const width=this.solo?(edge?32:this.balance?148:88):48;
    const x=edge==="right"?area.x+area.width-width:Math.max(area.x,Math.min(this.point.x+24-width/2,area.x+area.width-width));
    const y=this.point.y;
    const left = x-area.x > (area.width-48)/2;
    const extra = this.expanded ? Math.min(328, left ? x-area.x : area.x+area.width-x-width) : 0;
    const full = extra ? Math.min(area.height,Math.max(h,360)) : h;
    const top = Math.min(y,area.y+area.height-full);
    this.win.setBounds({x:left ? x-extra : x,y:top,width:width+extra,height:full});
    this.win.webContents.send("readycheck:layout",{left,offset:y-top,edge,width});
  }

  handle(action) {
    if (!this.active || !this.count) return;
    const cursor = screen.getCursorScreenPoint();
    if (action==="cancel") this.drag=null;
    if (action==="start") {
      this.drag = {x:cursor.x-this.point.x,y:cursor.y-this.point.y};
    } else if (this.drag && (action==="move" || action==="end")) {
      const area = screen.getDisplayNearestPoint(cursor).workArea;
      this.point = place({x:cursor.x-this.drag.x,y:cursor.y-this.drag.y},this.count,area,action==="end");
      if (action==="end") {
        this.drag=null;
        this.save(this.point);
      }
      this.layout();
    } else if (action==="reset") {
      this.point=null;
      this.layout();
      this.save(this.point);
    } else if (this.expanded !== (action==="open") && ["open","close"].includes(action)) {
      this.expanded=action==="open";
      this.layout();
    }
  }
}
module.exports = {CapsuleWindow};
