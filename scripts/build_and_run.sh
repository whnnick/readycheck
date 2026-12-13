#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_ROOT="${READYCHECK_RUN_ROOT:-${HOME}/Library/Application Support/ReadyCheck Development}"
mkdir -p "${RUN_ROOT}"
RUN_DIR="$(mktemp -d "${RUN_ROOT}/candidate.XXXXXX")"
APP="${RUN_DIR}/ReadyCheck.app"

# Build and check the candidate before ending the current ReadyCheck session.
READYCHECK_DIST_DIR="${RUN_DIR}" "${SCRIPT_DIR}/package_app.sh" "$@"
codesign --verify --deep --strict "${APP}"

if [[ "${1:-}" == "--full-development" ]]; then
    INSTALLED="/Applications/ReadyCheck.app"
    if [[ -d "${INSTALLED}" ]]; then
        designated_requirement() {
            codesign -dr - "$1" 2>&1 | sed -n '/^designated => /p'
        }
        installed_requirement="$(designated_requirement "${INSTALLED}")"
        if [[ -z "${installed_requirement}" || "$(designated_requirement "${APP}")" != "${installed_requirement}" ]]; then
            echo "Development build signing does not match the installed ReadyCheck. Current app was left running." >&2
            exit 1
        fi
    fi
    # Both full versions use the same settings and credential namespace. Quit
    # the active app normally before opening the development build.
    swift - <<'SWIFT'
import AppKit
import Darwin

let ids = ["com.readycheck.app", "com.readycheck.claude-preview"]
let apps = ids.flatMap(NSRunningApplication.runningApplications(withBundleIdentifier:))
for app in apps where !app.isTerminated {
    _ = app.terminate()
}
let deadline = Date().addingTimeInterval(10)
while apps.contains(where: { !$0.isTerminated }) && Date() < deadline {
    RunLoop.current.run(until: Date().addingTimeInterval(0.1))
}
if apps.contains(where: { !$0.isTerminated }) {
    print("ReadyCheck was unable to quit normally. The development build was not opened.")
    exit(1)
}
SWIFT
else
    pkill -x ReadyCheckApp 2>/dev/null || true
fi
if [[ "${1:-}" == "--full-development" && -n "${READYCHECK_CLAUDE_CLI:-}" ]]; then
    /usr/bin/open -n --env "READYCHECK_CLAUDE_CLI=${READYCHECK_CLAUDE_CLI}" "${APP}"
else
    /usr/bin/open -n "${APP}"
fi
printf 'Opened %s\n' "${APP}"
