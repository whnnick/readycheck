#!/bin/bash
set -euo pipefail
app="$1"
signer="$2"
root="$(cd "$(dirname "$0")/.." && pwd)"
plist="$app/Contents/Info.plist"
id=$(plutil -extract CFBundleIdentifier raw "$plist")
namespace="$id.credentials"
if [[ "$id" == com.readycheck.app ]]; then namespace=com.readycheck.credentials; fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
codesign --force --sign "$signer" --timestamp=none --options runtime "$app"
codesign -d --extract-certificates="$work/cert" "$app"
leaf=$(shasum -a 1 "$work/cert0" | cut -d' ' -f1)
xpc="$app/Contents/XPCServices/$id.credentials.xpc"
mkdir -p "$xpc/Contents/MacOS"
cat > "$xpc/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundlePackageType</key><string>XPC!</string>
<key>CFBundleIdentifier</key><string>$id.credentials</string>
<key>CFBundleExecutable</key><string>CredentialService</string>
<key>CFBundleVersion</key><string>1</string>
<key>CredentialPeer</key><string>identifier "$id" and certificate leaf = H"$leaf"</string>
<key>CredentialNamespace</key><string>$namespace</string>
<key>XPCService</key><dict><key>ServiceType</key><string>Application</string><key>JoinExistingSession</key><true/></dict>
</dict></plist>
PLIST
clang -Os -fobjc-arc -mmacosx-version-min=14.0 -Wno-deprecated-declarations -framework Foundation -framework Security \
    "$root/macos/CredentialService/main.m" -o "$xpc/Contents/MacOS/CredentialService"
codesign --force --sign "$signer" --timestamp=none --options runtime "$xpc"
# The self-signed file Keychain can bind a grant to the service CodeDirectory.
# Never silently ship a new credential identity in an official update.
if [[ "$id" == com.readycheck.app && "${READYCHECK_REQUIRE_STABLE_SIGNING:-0}" == 1 ]]; then
    actual=$(codesign -dvvv "$xpc" 2>&1 | sed -n 's/^CDHash=//p')
    expected=$(cat "$root/macos/CredentialService/release.cdhash")
    if [[ -z "$actual" || "$actual" != "$expected" ]]; then
        echo "Credential service identity changed. Verify migration before updating the release pin." >&2
        exit 1
    fi
fi
plutil -insert CredentialPeer -string "identifier \"$id.credentials\" and certificate leaf = H\"$leaf\"" "$plist"
codesign --force --sign "$signer" --timestamp=none --options runtime "$app"
codesign --verify --deep --strict "$app"
