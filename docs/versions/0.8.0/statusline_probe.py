"""Sample the documented Claude Code status-line quota fields for local QA."""

import argparse
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path


def read_windows(payload, sampled_at):
    limits = payload.get("rate_limits")
    if not isinstance(limits, dict):
        return {}

    windows = {}
    for name in ("five_hour", "seven_day"):
        window = limits.get(name)
        if not isinstance(window, dict):
            continue
        used = window.get("used_percentage")
        resets_at = window.get("resets_at")
        if type(used) not in (int, float) or not 0 <= used <= 100:
            continue
        if type(resets_at) is not int or resets_at <= sampled_at:
            continue
        windows[name] = {"remaining_percent": 100 - used, "resets_at": resets_at}
    return windows


def write_sample(destination, sample):
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=destination.parent, delete=False
        ) as output:
            temporary = Path(output.name)
            json.dump(sample, output, allow_nan=False)
        temporary.replace(destination)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sample", required=True, type=Path)
    parser.add_argument("statusline", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    command = args.statusline
    if command[:1] == ["--"]:
        command = command[1:]

    raw = sys.stdin.buffer.read()
    sampled_at = int(time.time())
    try:
        payload = json.loads(raw)
        if isinstance(payload, dict):
            write_sample(args.sample, {
                "sampled_at": sampled_at,
                "windows": read_windows(payload, sampled_at),
            })
    except (ValueError, OSError):
        # A failed sample must leave the owner's status-line behavior intact.
        pass

    if command:
        result = subprocess.run(command, input=raw, check=False)
        return result.returncode if result.returncode >= 0 else 128 - result.returncode
    return 0


if __name__ == "__main__":
    sys.exit(main())
