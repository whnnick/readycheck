#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d)
app="$work/Probe.app"
id="org.example.Probe$(uuidgen | tr -d '-')"
signer="${READYCHECK_SIGNING_IDENTITY:-ReadyCheck Preview Signing}"
mkdir -p "$app/Contents/MacOS"
cat > "$work/main.swift" <<'SWIFT'
import Foundation
import Security
for key in [CredentialKey(providerId:"codex-oauth", name:"oauth-token"),
            CredentialKey(providerId:"deepseek", name:"api-key")] {
    let data = Data(("synthetic-" + key.name).utf8)
    do {
        let op = CommandLine.arguments[1]
        if op == "write" {
            _ = try CredentialBridge.request(key, operation:"save", data:Data("initial".utf8))
            _ = try CredentialBridge.request(key, operation:"save", data:data)
        }
        if op == "remove" { _ = try CredentialBridge.request(key, operation:"remove") }
        let saved = try CredentialBridge.request(key, operation:"load")
        guard saved == (op == "remove" ? nil : data) else { exit(2) }
        print(key.providerId, op, "passed")
    } catch { print(error); exit(1) }
}
do {
    _ = try CredentialBridge.request(CredentialKey(providerId:"unknown",name:"test"), operation:"load")
    exit(3)
} catch KeychainCredentialStoreError.unexpectedStatus(errSecParam) { }

SWIFT
build() {
    cat > "$app/Contents/Info.plist" <<PLIST
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>$id</string>
<key>CFBundleExecutable</key><string>Probe</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>$1</string>
</dict></plist>
PLIST
    echo "print($1)" >> "$work/main.swift"
    swiftc -swift-version 6 "$work/main.swift" Sources/ReadyCheckCore/Credentials/{CredentialStore,CredentialBridge,KeychainCredentialStore}.swift -o "$work/Probe"
    mv "$work/Probe" "$app/Contents/MacOS/Probe"
    scripts/embed_credentials.sh "$app" "$signer"
}
hash() { codesign -dvvv "$1" 2>&1 | sed -n 's/^CDHash=//p'; }
build 1
probe="$app/Contents/MacOS/Probe"
first=$(hash "$app")
helper=$(hash "$app/Contents/XPCServices/$id.credentials.xpc")
trap '"$probe" remove' EXIT
"$probe" write
"$probe" read
build 2
test "$first" != "$(hash "$app")"
test -n "$helper"
test "$helper" = "$(hash "$app/Contents/XPCServices/$id.credentials.xpc")"
"$probe" read
"$probe" remove
trap - EXIT
rm -rf "$work"
