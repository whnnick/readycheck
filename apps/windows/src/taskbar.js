"use strict";
const path=require("node:path");
const {spawn}=require("node:child_process");
const {createInterface}=require("node:readline");
const {rows}=require("./capsule-model");

// UI Automation supplies physical screen coordinates. Electron positions windows in DIPs.
function validRanges(ranges){
  return Array.isArray(ranges)&&ranges.length>0&&ranges.every(pair=>
    Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite)&&pair[1]>pair[0]);
}

function slot({bounds,workArea,scaleFactor},ranges,width){
  const y=workArea.y+workArea.height, height=bounds.y+bounds.height-y;
  if(height<32||height>100||!width||!validRanges(ranges))return null;
  let start=bounds.x+8;
  for(const [a,b] of [...ranges,[bounds.width*scaleFactor,bounds.width*scaleFactor]].sort((a,b)=>a[0]-b[0])){
    if(Math.floor(a/scaleFactor)-8-start>=width)return {x:start,y,width,height};
    start=Math.max(start,Math.ceil(b/scaleFactor)+8);
  }
  return null;
}

// Read only the shell's button rectangles. No process injection or changes to Explorer.
const probe=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$element=[System.Windows.Automation.AutomationElement]
$scope=[System.Windows.Automation.TreeScope]
$filter=[System.Windows.Automation.PropertyCondition]::new($element::ClassNameProperty,'Shell_TrayWnd')
while ($true) {
  try {
    $bar=$element::RootElement.FindFirst($scope::Children,$filter)
    $rect=$bar.Current.BoundingRectangle
    $items=$bar.FindAll($scope::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
    $ranges=@()
    foreach ($it in $items) {
      $v=$it.Current
      $r=$v.BoundingRectangle
      if ($v.IsOffscreen -or $r.Width -le 0 -or $r.Height -le 0) {continue}
      if ($r.Bottom -le $rect.Top -or $r.Top -ge $rect.Bottom -or $r.Right -le $rect.Left -or $r.Left -ge $rect.Right) {continue}
      if ($v.ControlType.ProgrammaticName -match 'Button|ListItem|Edit|MenuItem|Text|Image|CheckBox' -or $v.ClassName -match 'TrayNotifyWnd|SystemTray|TaskListButton|WidgetsButton|StartButton') {
        $ranges+=,@([int]$r.Left,[int]$r.Right)
      }
    }
    [Console]::WriteLine((ConvertTo-Json -Compress -InputObject $ranges))
  } catch { [Console]::WriteLine('[]') }
  Start-Sleep -Milliseconds 1500
}`;

class Taskbar {
  constructor(win,changed){
    this.win=win;
    this.changed=changed;
    this.ranges=[];
  }
  sync(state){
    const items=state.prefs.taskbarVisible && !state.snoozed ? rows(state) : [];
    this.width=items.length*76;
    if(!this.width){
      this.stop();
      return;
    }
    if(!this.child){
      clearTimeout(this.retry);
      this.startProbe();
    }
    this.layout();
  }
  startProbe(){
    const exe=path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
    const child=this.child=spawn(exe,["-NoProfile","-NonInteractive","-Command",probe],
      {windowsHide:true,stdio:["ignore","pipe","ignore"]});
    const lost=()=>{
      if(this.child!==child)return;
      this.child=null;
      clearTimeout(this.timeout);
      child.kill();
      this.ranges=[];
      this.received=true;
      this.layout();
      this.retry=setTimeout(()=>{
        if(this.width&&!this.child)this.startProbe();
      },5000);
    };
    this.timeout=setTimeout(lost,15000);
    child.on("error",lost).on("close",lost);
    createInterface({input:child.stdout}).on("line",line=>{
      if(this.child!==child)return;
      clearTimeout(this.timeout);
      this.timeout=setTimeout(lost,6000);
      this.received=true;
      try{this.ranges=JSON.parse(line);}catch{this.ranges=[];}
      this.layout();
    });
  }
  layout(){
    const {screen}=require("electron");
    const area=screen.getPrimaryDisplay();
    const loc=slot(area,this.ranges,this.width);
    const height=area.bounds.y+area.bounds.height-area.workArea.y-area.workArea.height;
    const reason=loc ? null : height<32 || height>100 ? "position" :
      !this.received ? "checking" : !validRanges(this.ranges) ? "probe" : "space";
    if(reason!==this.reason){this.reason=reason;this.changed();}
    if(!loc){
      if(this.expanded)this.win.webContents.send("readycheck:layout",{bottom:true,collapse:true});
      this.expanded=false;
      this.win.hide();
      return;
    }
    const extra=this.expanded ? Math.min(loc.y,360) : 0;
    const width=extra ? Math.max(330,loc.width) : loc.width;
    const x=Math.min(loc.x,area.bounds.width-width);
    const bounds={x,y:loc.y-extra,width,height:loc.height+extra};
    const signature=[x,loc.x,loc.y,width,loc.width,extra,loc.height].join();
    if(this.geometry===signature && this.win.isVisible())return;
    this.geometry=signature;
    this.win.setBounds(bounds);
    const shape=[{x:loc.x-x,y:extra,width:loc.width,height:loc.height}];
    if(extra)shape.push({x:0,y:0,width,height:extra});
    this.win.setShape(shape);
    this.win.webContents.send("readycheck:layout",{bottom:true,x:loc.x-x,height:loc.height});
    if(!this.win.isVisible()&&!this.win.webContents.isLoadingMainFrame())this.win.showInactive();
  }
  handle(action){
    if(action!=="open"&&action!=="close")return;
    this.expanded=action==="open";
    if(this.width)this.layout();
  }
  stop(){
    this.width=0;
    clearTimeout(this.retry);
    const child=this.child;
    this.child=null;
    child?.kill();
    clearTimeout(this.timeout);
    this.ranges=[];
    this.expanded=false;
    this.received=false;
    this.reason=null;
    if(!this.win.isDestroyed())this.win.hide();
  }
}
module.exports={Taskbar,slot};
