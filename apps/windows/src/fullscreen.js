"use strict";
const {spawn}=require("node:child_process");
const {createInterface}=require("node:readline");
// Compare only the foreground window rectangle. Never capture pixels or titles.
const probe=`
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class Foreground {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern IntPtr GetShellWindow();
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
 public struct RECT { public int Left, Top, Right, Bottom; }
}
'@
while($true){
 $win=[Foreground]::GetForegroundWindow()
 $r=New-Object Foreground+RECT
 $b=[Windows.Forms.Screen]::FromHandle($win).Bounds
 $full=$win -ne [Foreground]::GetShellWindow() -and [Foreground]::GetWindowRect($win,[ref]$r) -and $b.Left -eq $r.Left -and $b.Right -eq $r.Right -and $b.Top -eq $r.Top -and $b.Bottom -eq $r.Bottom
 [Console]::WriteLine([int]$full)
 Start-Sleep -Milliseconds 1200
}`;
function monitor(change){
  const exe=require("node:path").join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe");
  const child=spawn(exe,["-NoProfile","-NonInteractive","-Command",probe],{windowsHide:true,stdio:["ignore","pipe","ignore"]});
  createInterface({input:child.stdout}).on("line",line=>change(line==="1"));
  child.on("error",()=>change(false)).on("close",()=>change(false));
  return child;
}
module.exports={monitor};
