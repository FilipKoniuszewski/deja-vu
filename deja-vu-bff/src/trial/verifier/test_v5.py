"""Offline v5 checks using the existing MLX environment."""

import json
import unittest

from calibration import HERE, calibrate, errors
from contrasts import contrasts
from report_cases import report_rows
from run_v5 import training_pairs


def split(name):
    return list(
        map(json.loads, (HERE / f"dataset/v4/{name}.jsonl").read_text().splitlines())
    )


class CalibrationTests(unittest.TestCase):
    def test_ties_reject_and_fp_takes_priority(self):
        rows = [{"supported": True}] * 50 + [{"supported": False}] * 50
        scores = [1] + [4] * 49 + [1] * 50
        self.assertEqual(errors(rows, scores, 0), (50, 0))
        self.assertEqual(calibrate(rows, scores), (0, 1, 1))

    def test_limits_are_relative_to_v4_and_separate(self):
        rows = [{"supported": True}] * 500
        base = [1] * 500
        self.assertIsNone(calibrate(rows, base[:497] + [-1] * 3, base))
        self.assertEqual(calibrate(rows, base[:498] + [-1] * 2, base), (0, 2, 0))

    def test_independent_reports_and_balanced_updates(self):
        pool = split("train")
        fresh = contrasts()
        pairs = training_pairs(pool, fresh)
        self.assertEqual(len(pairs), 152)
        self.assertEqual(pairs, training_pairs(pool, contrasts()))
        for pair in pairs:
            self.assertEqual(sum(r["supported"] for r in pair), 1)
        reports = report_rows()
        self.assertEqual(len(reports), 36)
        self.assertEqual(sum(r["supported"] for r in reports), 18)
        held = split("validation") + split("test") + split("challenge")
        for field in ("evidence", "claim"):
            self.assertTrue(
                {r[field] for r in fresh}.isdisjoint(r[field] for r in held)
            )
            self.assertTrue(
                {r[field] for r in reports}.isdisjoint(
                    r[field] for r in pool + fresh + held
                )
            )
