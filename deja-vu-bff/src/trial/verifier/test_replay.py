"""Run with the local MLX trial environment."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

from qwen import batches, replay_indices


class TrainingReplay(unittest.TestCase):
    def test_only_failed_training_pairs_repeat_across_resume(self):
        pool = [{"supported": label, "id": i} for i, label in enumerate([1, 0, 0, 1])]
        model = Mock()
        model.predict.side_effect = [[1, 1], [0, 1]]
        with tempfile.TemporaryDirectory() as directory:
            args = (model, pool, 2, Mock(), Path(directory))
            replay = replay_indices(*args)
            self.assertEqual(replay, [0])
            self.assertEqual(replay_indices(*args), replay)
            self.assertEqual(model.predict.call_count, 2)
        for size in (2, 8):
            updates = batches(pool, None, 2, size, replay)
            rows = [r for batch in updates for r in batch]
            self.assertCountEqual([r["id"] for r in rows], [0, 1, 2, 3, 0, 2])
            for batch in updates:
                self.assertEqual(sum(r["supported"] for r in batch), len(batch) // 2)

    def test_replay_is_bounded_and_balanced(self):
        pool = [{"supported": label} for _ in range(5000) for label in [1, 0, 0, 1]]
        model = Mock()
        model.predict.return_value = [0, 0]
        with tempfile.TemporaryDirectory() as directory:
            replay = replay_indices(model, pool, 2, Mock(), Path(directory))
        self.assertEqual(len(set(replay)), 1000)
        self.assertTrue(all(i % 4 < 2 for i in replay))
        self.assertEqual(len(batches(pool, None, 2, 8, replay)), 2750)
