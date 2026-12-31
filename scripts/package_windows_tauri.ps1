param([switch]$Smoke, [switch]$Run)
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
$root = Split-Path -Parent $PSScriptRoot
Set-Location "$root/apps/windows"
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ((node -p "process.platform+'-'+process.arch+'-'+process.versions.node.split('.')[0]") -ne 'win32-x64-24') { throw "Use Windows x64 Node 24" }
node host/prepare.cjs
node tests/tauri.test.cjs
node "$root/scripts/check_parity.cjs"
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { "$PWD/src-tauri/target" }
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ("readycheck-" + [guid]::NewGuid())
try {
$app = "$stage/ReadyCheck-win32-x64"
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
  $runKey = 'HKCU:\Software\ReadyCheckSmoke\Run'
  $original = $app
  foreach ($mode in '--readycheck-check','--readycheck-upgrade','--readycheck-login','--readycheck-cleared') {
    if ($mode -eq '--readycheck-upgrade') {
      $app = "$stage/ReadyCheck Upgrade"
      Move-Item -LiteralPath $original -Destination $app
    }
    Write-Host "Checking WebView2 $mode"
    $process = Start-Process "$app/ReadyCheck.exe" -ArgumentList $mode -PassThru
    if (!$process.WaitForExit(120000)) { $process.Kill($true); throw "WebView2 test timeout in $mode" }
    if (Test-Path "$app/ReadyCheck.trace.txt") {
      Get-Content "$app/ReadyCheck.trace.txt"
      Remove-Item "$app/ReadyCheck.trace.txt"
    }
    if (Test-Path "$app/ReadyCheck.smoke.txt") {Get-Content "$app/ReadyCheck.smoke.txt"}
    if ($process.ExitCode -ne 0 -or !(Test-Path "$app/ReadyCheck.smoke.txt")) {throw "WebView2 test failed in $mode ($($process.ExitCode))"}
    $startup = (Get-Item -LiteralPath $runKey).GetValue('ReadyCheck')
    if ($mode -eq '--readycheck-check') {
      if ($startup) {throw 'Clean install enabled startup'}
      Set-ItemProperty -Path $runKey -Name ReadyCheck -Value ('"' + (Resolve-Path "$app/ReadyCheck.exe").Path + '" --readycheck-login')
    } elseif ($mode -eq '--readycheck-upgrade') {
      if ($startup -ne ('"' + (Resolve-Path "$app/ReadyCheck.exe").Path + '" --readycheck-login')) {throw 'Startup path did not follow upgrade'}
      Remove-ItemProperty -Path $runKey -Name ReadyCheck
    } elseif ($mode -eq '--readycheck-login') {
      if ($startup) {throw 'Disabled startup was re-enabled'}
      Set-ItemProperty -Path $runKey -Name ReadyCheck -Value 'unrelated'
    } elseif ($startup -ne 'unrelated') {throw 'Unexpected registration overwritten'}
    Remove-Item "$app/ReadyCheck.smoke.txt"
    Start-Sleep -Seconds 2
  }
  # Diagnostic branch only. Repeat a clean launch with one deliberately stalled host reply.
  Write-Host "Isolated 16 s widget delay"
  $probe = Start-Process "$app/ReadyCheck.exe" -ArgumentList '--readycheck-check','--delay-widget' -PassThru
  if (!$probe.WaitForExit(60000)) { $probe.Kill($true); throw 'Probe hung' }
  $trace = Get-Content "$app/ReadyCheck.trace.txt"
  $trace
  Write-Host "Probe exit $($probe.ExitCode)"
  if ($probe.ExitCode -ne 1 -or $trace -notcontains 'host timeout') { throw 'Expected timeout was not reproduced' }
  return
  Move-Item -LiteralPath $app -Destination $original
  $app = $original
}
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
Copy-Item "$target/release/ReadyCheck.exe" $app -Force
$dist = "$root/dist/windows"
New-Item -ItemType Directory -Path $dist -Force | Out-Null
$zip = "$dist/ReadyCheck-$version-windows-x64-portable.zip"
Compress-Archive -Path $app -DestinationPath $zip -Force
Get-FileHash $zip
Get-Item $zip | Select-Object Name,Length
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
  $entries = $archive.Entries.FullName -replace '\\','/'
  foreach ($name in 'ReadyCheck.exe','service/node.exe','service/host/transport.cjs','service/src/services/connections.js') {
    if ("ReadyCheck-win32-x64/$name" -notin $entries) {throw "Missing $name"}
  }
  if ($entries -match 'electron|chrome_elf|node_modules|/tests/|[.]env$|[.]asar$') {throw "Unexpected runtime or test files"}
} finally { $archive.Dispose() }
if ($Run) {
  $local = "$dist/preview-$version"
  Expand-Archive -LiteralPath $zip -DestinationPath $local -Force
  Start-Process "$local/ReadyCheck-win32-x64/ReadyCheck.exe"
}
} finally {
  if (Test-Path $stage) {Remove-Item -LiteralPath $stage -Recurse -Force}
}
