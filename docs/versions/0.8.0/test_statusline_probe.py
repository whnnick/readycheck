import json
import stat
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path

from statusline_probe import read_windows


PROBE = Path(__file__).with_name("statusline_probe.py")
NOW = 1_800_000_000


def window(used, reset=NOW + 3600):
    return {"used_percentage": used, "resets_at": reset}


class StatuslineProbeTests(unittest.TestCase):
    def test_both_windows_keep_precision_and_allow_zero_and_full_usage(self):
        payload = {"rate_limits": {"five_hour": window(0), "seven_day": window(100)}}
        self.assertEqual(read_windows(payload, NOW), {
            "five_hour": {"remaining_percent": 100, "resets_at": NOW + 3600},
            "seven_day": {"remaining_percent": 0, "resets_at": NOW + 3600},
        })
        payload["rate_limits"]["five_hour"] = window(23.5)
        self.assertEqual(read_windows(payload, NOW)["five_hour"]["remaining_percent"], 76.5)

    def test_windows_are_independent(self):
        for absent in ({}, {"five_hour": None}, {"five_hour": {"used_percentage": 0}}):
            limits = absent | {"seven_day": window(50), "spend_limit": window(90)}
            self.assertEqual(list(read_windows({"rate_limits": limits}, NOW)), ["seven_day"])

    def test_expired_sample_never_implies_recovery(self):
        limits = {"five_hour": window(100, NOW), "seven_day": window(90, NOW - 1)}
        self.assertEqual(read_windows({"rate_limits": limits}, NOW), {})

    def test_invalid_fields_are_ignored(self):
        for used in (-1, 101, "5", True, float("nan")):
            with self.subTest(used=used):
                self.assertEqual(read_windows({"rate_limits": {"five_hour": window(used)}}, NOW), {})
        self.assertEqual(read_windows({"rate_limits": {"five_hour": window(10, True)}}, NOW), {})
        self.assertEqual(read_windows({"rate_limits": None}, NOW), {})

    def test_only_quota_and_timestamp_are_serialized_to_a_private_file(self):
        with tempfile.TemporaryDirectory() as directory:
            sample = Path(directory) / "sample.json"
            payload = {
                "session_id": "fixture-session",
                "transcript_path": "fixture-private-transcript",
                "rate_limits": {"five_hour": window(31.5, int(time.time()) + 3600)},
            }
            result = subprocess.run(
                [sys.executable, PROBE, "--sample", sample],
                input=json.dumps(payload).encode(),
                capture_output=True,
                check=True,
            )
            self.assertEqual(result.stdout, b"")
            data = json.loads(sample.read_bytes())
            self.assertEqual(set(data), {"sampled_at", "windows"})
            self.assertEqual(data["windows"]["five_hour"]["remaining_percent"], 68.5)
            self.assertEqual(stat.S_IMODE(sample.stat().st_mode), 0o600)
            subprocess.run(
                [sys.executable, PROBE, "--sample", sample],
                input=b"{}", capture_output=True, check=True,
            )
            self.assertEqual(json.loads(sample.read_bytes())["windows"], {})

    def test_existing_statusline_gets_original_input_output_and_exit_status(self):
        with tempfile.TemporaryDirectory() as directory:
            raw = b'{ "rate_limits": null }\n'
            command = (
                "import sys; sys.stdout.buffer.write(sys.stdin.buffer.read()); "
                "sys.stderr.write('fixture diagnostic'); sys.exit(7)"
            )
            for sample in (Path(directory) / "sample.json", Path(directory) / "missing" / "sample"):
                result = subprocess.run(
                    [sys.executable, PROBE, "--sample", sample, "--", sys.executable, "-c", command],
                    input=raw, capture_output=True, check=False,
                )
                self.assertEqual((result.returncode, result.stdout, result.stderr),
                                 (7, raw, b"fixture diagnostic"))


if __name__ == "__main__":
    unittest.main()
