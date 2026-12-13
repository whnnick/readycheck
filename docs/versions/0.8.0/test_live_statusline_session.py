import json
import os
import pathlib
import shlex
import subprocess
import sys
import tempfile
import time
import unittest

from live_statusline_session import ENDED, SAMPLE, capture, claude_login_active, end_capture, settings_for


class LiveStatuslineSessionTests(unittest.TestCase):
    def test_shell_forwarding_keeps_input_output_and_exit_status(self):
        with tempfile.TemporaryDirectory(prefix="readycheck QA ") as name:
            directory = pathlib.Path(name)
            original = {"type": "command", "command": "cat; printf old-status >&2; exit 7", "padding": 2}
            config = settings_for(directory, original)
            payload = b'{ "session_id": "fixture", "rate_limits": {} }\n'
            command = shlex.split(config["statusLine"]["command"])
            result = subprocess.run(command, input=payload, capture_output=True, check=False)
            self.assertEqual((result.stdout, result.stderr, result.returncode), (payload, b"old-status", 7))
            self.assertEqual(config["statusLine"]["padding"], 2)
            self.assertEqual(set(json.loads((directory / SAMPLE).read_text())), {"sampled_at", "windows"})

    def test_logout_hook_removes_sample_and_rejects_late_writes(self):
        with tempfile.TemporaryDirectory() as name:
            directory = pathlib.Path(name)
            config = settings_for(directory, {})
            now = int(time.time())
            sample = json.dumps({"rate_limits": {
                "five_hour": {"used_percentage": 44, "resets_at": now + 60},
            }}).encode()
            capture(directory, sample, now)
            self.assertTrue((directory / SAMPLE).exists())

            command = shlex.split(config["hooks"]["SessionEnd"][0]["hooks"][0]["command"])
            subprocess.run(command, input=b'{"reason":"logout","session_id":"fixture"}', check=True)
            self.assertFalse((directory / SAMPLE).exists())
            capture(directory, sample, now)
            self.assertFalse((directory / SAMPLE).exists())
            end_capture(directory, b'{"reason":"prompt_input_exit"}', now)
            marker = json.loads((directory / ENDED).read_text())
            self.assertEqual(marker["reason"], "logout")
            self.assertEqual(set(marker), {"reason", "observed_at"})

    def test_login_probe_requires_an_active_claude_subscription_login(self):
        with tempfile.TemporaryDirectory() as name:
            cli = pathlib.Path(name) / "fake-claude"
            for method, result in [("claude.ai", True), ("none", False), ("api_key", False)]:
                payload = json.dumps({"loggedIn": method != "none", "authMethod": method})
                cli.write_text("#!/bin/sh\nprintf '%s' " + shlex.quote(payload), encoding="utf-8")
                cli.chmod(0o700)
                self.assertEqual(claude_login_active(cli), result)

    def test_launcher_supplies_private_settings_and_removes_sample_on_exit(self):
        with tempfile.TemporaryDirectory() as name:
            directory = pathlib.Path(name)
            executable = directory / "fake-claude"
            implementation = directory / "fake_claude.py"
            implementation.write_text(
                """
import json, pathlib, shlex, subprocess, sys

if sys.argv[1:] == ["auth", "status"]:
    print('{"loggedIn": true, "authMethod": "claude.ai"}')
else:
    assert sys.argv[1] == "--settings"
    assert sys.argv[3:] == ["--setting-sources", "user", "--tools", ""]
    settings = json.loads(pathlib.Path(sys.argv[2]).read_text())
    result = subprocess.run(shlex.split(settings["statusLine"]["command"]),
                            input=b'{"rate_limits":{}}', capture_output=True, check=True)
    assert result.stdout == b'original'
    assert (pathlib.Path.cwd() / "sample.json").exists()
""", encoding="utf-8")
            executable.write_text(
                "#!/bin/sh\nexec " + shlex.join([sys.executable, str(implementation)]) + ' "$@"\n',
                encoding="utf-8")
            executable.chmod(0o700)
            user_settings = directory / "settings.json"
            old = b'{"statusLine":{"type":"command","command":"printf original"}}'
            user_settings.write_bytes(old)

            launcher = pathlib.Path(__file__).with_name("live_statusline_session.py")
            result = subprocess.run(
                [sys.executable, "-B", launcher, "--claude", executable],
                env={**os.environ, "CLAUDE_CONFIG_DIR": str(directory)},
                capture_output=True, check=True, text=True
            )
            first_line = result.stdout.splitlines()[0]
            self.assertTrue(first_line.startswith("ReadyCheck live-verification sample: "))
            sample = pathlib.Path(first_line.split(": ", 1)[1])
            self.assertFalse(sample.parent.exists())
            self.assertEqual(user_settings.read_bytes(), old)


if __name__ == "__main__":
    unittest.main()
