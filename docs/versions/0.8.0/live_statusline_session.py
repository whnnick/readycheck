"""Launch a single Claude Code session for ReadyCheck subscription verification."""

import argparse
import fcntl
import json
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from statusline_probe import read_windows, write_sample


SAMPLE = "sample.json"
ENDED = "session-ended.json"


def capture(directory, data, now):
    try:
        payload = json.loads(data)
        if not isinstance(payload, dict):
            return
        with (directory / "capture.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            if not (directory / ENDED).exists():
                write_sample(directory / SAMPLE, {
                    "sampled_at": now,
                    "windows": read_windows(payload, now),
                })
    except (ValueError, OSError):
        # Keep the user's existing status line running if sampling fails.
        pass


def end_capture(directory, data, now):
    try:
        payload = json.loads(data)
        reason = payload.get("reason") if isinstance(payload, dict) else None
    except ValueError:
        reason = None
    if reason not in ("clear", "resume", "logout", "prompt_input_exit", "other"):
        reason = "unknown"

    with (directory / "capture.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if not (directory / ENDED).exists():
            write_sample(directory / ENDED, {"reason": reason, "observed_at": now})
        (directory / SAMPLE).unlink(missing_ok=True)


def settings_for(directory, status_line):
    entrypoint = [sys.executable, "-B", str(Path(__file__).resolve())]
    original = status_line.get("command")
    if status_line and (status_line.get("type") != "command" or not isinstance(original, str) or not original.strip()):
        raise ValueError("The existing user status line is not a supported command configuration.")
    if original:
        (directory / "original-command").write_text(original, encoding="utf-8")
    return {
        "statusLine": {
            **status_line,
            "type": "command",
            "command": shlex.join([*entrypoint, "--capture", str(directory)]),
        },
        "hooks": {"SessionEnd": [{"hooks": [{
            "type": "command",
            "command": shlex.join([*entrypoint, "--end", str(directory)]),
        }]}]},
    }


def claude_login_active(executable):
    status = subprocess.run(
        [executable, "auth", "status"], capture_output=True, timeout=15, check=False
    )
    try:
        result = json.loads(status.stdout)
    except ValueError:
        return False
    return (
        status.returncode == 0 and isinstance(result, dict)
        and result.get("loggedIn") is True and result.get("authMethod") == "claude.ai"
    )


def launch(executable):
    if not claude_login_active(executable):
        raise ValueError("Sign in to a Claude subscription in Claude Code before running this verification.")
    config_dir = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude").expanduser()
    user_settings = config_dir / "settings.json"
    original = {}
    if user_settings.is_file():
        user_config = json.loads(user_settings.read_text(encoding="utf-8"))
        original = user_config.get("statusLine", {})
        if not isinstance(original, dict):
            raise ValueError("The user statusLine setting is not a JSON object.")

    with tempfile.TemporaryDirectory(prefix="readycheck-claude-verification-") as name:
        directory = Path(name)
        settings = settings_for(directory, original)
        config = directory / "settings.json"
        write_sample(config, settings)
        print(f"ReadyCheck live-verification sample: {directory / SAMPLE}", flush=True)
        print("The sample appears after Claude responds. Compare it locally with /usage.", flush=True)
        print("Use /exit to end the test. Relaunch for another account.", flush=True)
        completed = subprocess.run(
            [executable, "--settings", str(config), "--setting-sources", "user", "--tools", ""],
            cwd=directory, check=False,
        )
        ended = directory / ENDED
        if ended.is_file():
            reason = json.loads(ended.read_text(encoding="utf-8"))["reason"]
            print(f"SessionEnd observed: {reason}", flush=True)
        else:
            print("No SessionEnd hook was observed. The temporary sample will still be removed.", flush=True)
        return completed.returncode


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--claude", default="claude", help="Path to Claude Code, if it is outside PATH.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--capture", type=Path, help=argparse.SUPPRESS)
    mode.add_argument("--end", type=Path, help=argparse.SUPPRESS)
    args = parser.parse_args()

    if args.capture is not None:
        raw = sys.stdin.buffer.read()
        capture(args.capture, raw, int(time.time()))
        original = args.capture / "original-command"
        if original.is_file():
            return subprocess.run(
                ["/bin/sh", "-c", original.read_text(encoding="utf-8")], input=raw, check=False
            ).returncode
        print("ReadyCheck quota verification")
        return 0
    if args.end is not None:
        end_capture(args.end, sys.stdin.buffer.read(), int(time.time()))
        return 0

    executable = shutil.which(args.claude)
    if not executable:
        parser.error("Claude Code was not found. Supply its executable path with --claude.")
    try:
        return launch(str(Path(executable).resolve()))
    except (ValueError, OSError, subprocess.TimeoutExpired) as error:
        print(f"Cannot start verification: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    sys.exit(main())
