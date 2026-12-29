param([switch]$Smoke)
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
$root = Split-Path -Parent $PSScriptRoot
Set-Location "$root/apps/windows"
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ((node -p "process.platform+'-'+process.arch+'-'+process.versions.node.split('.')[0]") -ne 'win32-x64-24') { throw "Use Windows x64 Node 24" }
node host/prepare.cjs
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { "$PWD/src-tauri/target" }
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ("readycheck-" + [guid]::NewGuid())
$app = "$stage/ReadyCheck"
$svc = "$app/service"
New-Item -ItemType Directory -Path "$svc/host","$svc/src" -Force | Out-Null
Copy-Item (Get-Command node.exe).Source "$svc/node.exe"
$license = Join-Path (Split-Path (Get-Command node.exe).Source) 'LICENSE'
if (!(Test-Path $license)) { throw 'Node license missing' }
Copy-Item $license "$svc/LICENSE.node.txt"
Copy-Item host/transport.cjs,host/runtime.cjs,host/migrate.cjs "$svc/host"
Copy-Item src/services -Recurse "$svc/src/"
foreach ($file in 'capsule-model.js','capsule-window.js','taskbar.js','fullscreen.js','main.js','MuseSubscription.js','TripoStudio.js','CodexBar-MIT.txt') {
  Copy-Item "src/$file" "$svc/src/"
}
Set-Content "$svc/src/platform.js" 'module.exports=require("../host/runtime.cjs");' -Encoding utf8NoBOM
Set-Content "$svc/package.json" (@{version=$version;private=$true} | ConvertTo-Json) -Encoding utf8NoBOM
if ($Smoke) {
  if ($env:RUNNER_ENVIRONMENT -ne 'github-hosted') {throw 'Use a disposable hosted Windows runner for UI fixtures'}
  cargo build --locked --release --manifest-path src-tauri/Cargo.toml --features smoke
  Copy-Item "$target/release/ReadyCheck.exe" $app
  $process = Start-Process "$app/ReadyCheck.exe" -PassThru
  if (!$process.WaitForExit(120000)) { $process.Kill($true); throw "WebView2 test timeout" }
  if (Test-Path "$app/ReadyCheck.smoke.txt") {Get-Content "$app/ReadyCheck.smoke.txt"}
  if ($process.ExitCode -ne 0 -or !(Test-Path "$app/ReadyCheck.smoke.txt")) {throw "WebView2 test failed ($($process.ExitCode))"}
  Remove-Item "$app/ReadyCheck.smoke.txt"
}
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
Copy-Item "$target/release/ReadyCheck.exe" $app -Force
$dist = "$root/dist/windows"
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$zip = "$dist/ReadyCheck-$version-windows-x64-webview2.zip"
Compress-Archive -Path $app -DestinationPath $zip -Force
Get-FileHash $zip
Get-Item $zip | Select-Object Name,Length
