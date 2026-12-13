#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
BUILD_DIR="${READYCHECK_BUILD_DIR:-${REPO_ROOT}/.build}"
if [[ $# -gt 1 ]]; then
    printf '%s\n' 'Usage: scripts/build_claude_preview.sh [output-directory]' >&2
    exit 2
fi
OUTPUT_DIR="${1:-$(mktemp -d "${TMPDIR:-/tmp}/readycheck-claude-preview.XXXXXX")}"

mkdir -p "${OUTPUT_DIR}" "${BUILD_DIR}/module-cache"
OUTPUT_DIR="$(cd "${OUTPUT_DIR}" && pwd)"
APP="${OUTPUT_DIR}/ReadyCheck Claude Preview.app"
if [[ -e "${APP}" ]]; then
    printf 'Preview already exists at %s\n' "${APP}" >&2
    exit 1
fi

cd "${REPO_ROOT}"
export CLANG_MODULE_CACHE_PATH="${BUILD_DIR}/module-cache"
export SWIFTPM_MODULECACHE_PATH="${BUILD_DIR}/module-cache"
swift build --disable-sandbox --scratch-path "${BUILD_DIR}" -c debug --product ReadyCheckApp
BIN_DIR="$(swift build --disable-sandbox --scratch-path "${BUILD_DIR}" -c debug --show-bin-path)"

STAGING_DIR="$(mktemp -d "${OUTPUT_DIR}/.claude-preview.XXXXXX")"
trap 'rmdir "${STAGING_DIR}" 2>/dev/null || true' EXIT
STAGED_APP="${STAGING_DIR}/ReadyCheck Claude Preview.app"
CONTENTS="${STAGED_APP}/Contents"
mkdir -p "${CONTENTS}/MacOS" "${CONTENTS}/Resources"
cp "${BIN_DIR}/ReadyCheckApp" "${CONTENTS}/MacOS/ReadyCheckClaudePreview"
ditto "${BIN_DIR}/ReadyCheck_ReadyCheckApp.bundle" "${CONTENTS}/Resources/ReadyCheck_ReadyCheckApp.bundle"

cat > "${CONTENTS}/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleIdentifier</key>
    <string>com.readycheck.claude-preview</string>
    <key>CFBundleName</key>
    <string>ReadyCheck Claude Preview</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleExecutable</key>
    <string>ReadyCheckClaudePreview</string>
    <key>CFBundleShortVersionString</key>
    <string>0.8.0</string>
    <key>CFBundleVersion</key>
    <string>3</string>
    <key>LSMinimumSystemVersion</key>
    <string>14.0</string>
    <key>NSPrincipalClass</key>
    <string>NSApplication</string>
</dict>
</plist>
PLIST
plutil -lint "${CONTENTS}/Info.plist"
codesign --force --sign - "${STAGED_APP}"
codesign --verify --strict "${STAGED_APP}"
mv "${STAGED_APP}" "${APP}"
printf '%s\n' "${APP}"
/usr/bin/open -n "${APP}"
