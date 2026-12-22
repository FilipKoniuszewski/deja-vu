"""Offline checks for trial selection and safe resumption."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from run_v4 import TRIALS, choose, run


def result(config, fp, fn):
    return {
        "layers": config[0],
        "rank": config[1],
        "dataset": "v4",
        "best": 1,
        "validation": [{}, {"all": {"fp": fp, "fn": fn}}],
    }


class BalancedTrials(unittest.TestCase):
    def test_selects_by_false_acceptance_then_rejection_without_tests(self):
        reports = {
            c: result(c, *errors)
            for c, errors in zip(TRIALS, [(9, 0), (8, 3), (8, 2)], strict=True)
        }
        self.assertEqual(choose(reports), (8, 8))

    def test_only_finalist_sees_challenge_and_resume_skips_completed_runs(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            calls = []

            def execute(args, check):
                if args[0] == "cp":
                    self.assertEqual(args[2], root / "layers-4-rank-8/cache")
                    (args[-1] / "cache").mkdir()
                    return
                folder = args[2]
                config = int(args[5]), int(args[7])
                final = "--final" in args
                calls.append((config, final))
                if final:
                    (folder / "challenge.json").write_text("{}")
                else:
                    (folder / "cache").mkdir(exist_ok=True)
                    report = result(config, 0 if config == (4, 16) else 1, 0)
                    (folder / "report.json").write_text(json.dumps(report))

            with patch("run_v4.subprocess.run", side_effect=execute):
                run(root)
                run(root)
                self.assertEqual(
                    calls, [(c, False) for c in TRIALS] + [((4, 16), True)]
                )
                (root / "suite.sha256").write_text("stale")
                with self.assertRaises(ValueError):
                    run(root)
