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

// Compare window order without modifying Explorer.
const orderProbe=String.raw`try {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class StripOrder {
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd, uint command);
  public struct Rect { public int Left, Top, Right, Bottom; }
  delegate bool Visit(IntPtr hwnd, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(Visit visit, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Visit visit, IntPtr data);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out Rect rect);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint process);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int value, int size);
  public static Rect[] Overlays(IntPtr strip, IntPtr bar, int left, int top, int right, int bottom) {
    var result = new System.Collections.Generic.List<Rect>();
    int height=bottom-top;
    Visit visit=delegate(IntPtr hwnd, IntPtr unused) {
      Rect r;
      if (hwnd==strip || hwnd==bar || !IsWindowVisible(hwnd) || IsIconic(hwnd) || !GetWindowRect(hwnd,out r)) return true;
      int w=r.Right-r.Left, h=r.Bottom-r.Top, mid=r.Top+h/2, cloaked;
      if (w<=0 || w>=right-left || h<=0 || h>height*2 || mid<top || mid>=bottom || r.Right<=left || r.Left>=right) return true;
      if (DwmGetWindowAttribute(hwnd,14,out cloaked,4)==0 && cloaked!=0) return true;
      result.Add(r);
      return true;
    };
    EnumWindows(visit,IntPtr.Zero);
    if (bar!=IntPtr.Zero) {
      uint shell;
      GetWindowThreadProcessId(bar,out shell);
      EnumChildWindows(bar,delegate(IntPtr hwnd, IntPtr unused) {
        uint owner;
        GetWindowThreadProcessId(hwnd,out owner);
        return owner==shell || visit(hwnd,unused);
      },IntPtr.Zero);
    }
    return result.ToArray();
  }
  public static bool Covered(IntPtr strip, IntPtr taskbar) {
    if (taskbar == IntPtr.Zero) return false;
    for (int i=0; i<128; i++) {
      strip = GetWindow(strip, 3); // GW_HWNDPREV walks toward the top.
      if (strip == IntPtr.Zero) break;
      if (strip == taskbar) return true;
    }
    return false;
  }
}
'@
  $canCheckOrder=$true
} catch { $canCheckOrder=$false }
`;

const probe=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$strip=[IntPtr]::new([long]__STRIP_HWND__)
${orderProbe}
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
    $covered=$false
    if ($canCheckOrder) {
      $hwnd=[IntPtr]::new($bar.Current.NativeWindowHandle)
      $covered=[StripOrder]::Covered($strip,$hwnd)
      if ($ranges.Count -gt 0) {
        foreach ($r in [StripOrder]::Overlays($strip,$hwnd,$rect.Left,$rect.Top,$rect.Right,$rect.Bottom)) {
          $ranges+=,@($r.Left,$r.Right)
        }
      }
    }
    [Console]::WriteLine((ConvertTo-Json -Compress -Depth 3 -InputObject @{ranges=$ranges;covered=$covered}))
  } catch { [Console]::WriteLine('{}') }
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
    const script=probe.replace("__STRIP_HWND__",this.win.getNativeWindowHandle().readBigUInt64LE().toString());
    const child=this.child=spawn(exe,["-NoProfile","-NonInteractive","-Command",script],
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
      let result;
      try{result=JSON.parse(line);}catch{result=null;}
      // Explorer can temporarily return an empty tree while handling a click.
      const ranges=result?.ranges ?? [];
      if(!validRanges(ranges) && validRanges(this.ranges) && this.win.isVisible()){
        if(result?.covered===true)this.raise();
        if(!this.missed){this.missed=true;return;}
      }
      this.missed=false;
      this.ranges=ranges;
      this.layout();
      if(result?.covered===true)this.raise();
    });
  }
  raise(){
    if(this.width && !this.reason && !this.win.isDestroyed() && this.win.isVisible())this.win.moveTop();
  }
  layout(){
    const {screen}=require("./platform");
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
module.exports={Taskbar,slot,orderProbe};
