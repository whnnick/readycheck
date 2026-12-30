"use strict";
const assert=require("node:assert/strict");
const {orderProbe,slot}=require("../src/taskbar");
const display={bounds:{x:0,y:0,width:1440,height:900},workArea:{x:0,y:0,width:1440,height:852},scaleFactor:1.5};
const shell=[[0,120],[840,2040],[2040,2160]];
const music=[120,480];
assert.equal(slot(display,shell,152).x,88);
assert.equal(slot(display,[...shell,music],152).x,328);
assert.equal(slot(display,[...shell,music],228),null);
assert(orderProbe.includes("EnumWindows")&&orderProbe.includes("EnumChildWindows"));
if(process.platform==="win32"){
 const script=orderProbe+String.raw`
$ErrorActionPreference="Stop"
if(!$canCheckOrder){throw "window probe unavailable"}
Add-Type -AssemblyName System.Windows.Forms
$music=New-Object System.Windows.Forms.Form
try {
  $music.FormBorderStyle='None'
  $music.StartPosition='Manual'
  $music.SetBounds(130,340,210,40)
  $music.Show()
  $h=$music.Handle
  function HasMusic([IntPtr]$exclude){
    $hits=[StripOrder]::Overlays($exclude,[IntPtr]::Zero,0,330,800,390)
    foreach($r in $hits){if($r.Left -eq 130 -and $r.Right -eq 340){return $true}}
    return $false
  }
  if(!(HasMusic ([IntPtr]::Zero))){throw "overlay missed"}
  if(HasMusic $h){throw "strip counted itself"}
  $music.Hide()
  if(HasMusic ([IntPtr]::Zero)){throw "hidden overlay counted"}
}finally{$music.Dispose()}`;
 require("node:child_process").execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",script],{timeout:20000});
}
console.log("Taskbar overlay gap and visibility tests passed on",process.platform);
