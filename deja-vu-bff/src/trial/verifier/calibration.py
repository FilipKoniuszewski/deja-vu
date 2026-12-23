"""Measure the frozen v4 verifier and calibrate only on fictional validation rows."""

import fcntl
import hashlib
import json
import os
import time
from pathlib import Path

from qwen import WEIGHTS, Budget, Verifier, mx, save_report

HERE = Path(__file__).parent
ROOT = Path.home() / "Library/Application Support/DejaVuTrials/qwen4"
SOURCE = ROOT / "balanced-v4/output/layers-8-rank-8"
OUT = ROOT / "guardrails-v5"


def lock_run():
    os.umask(0o077)
    OUT.mkdir(exist_ok=True)
    lock = (OUT / "lock").open("a")
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    return lock


def load_v4(extra, cache, budget):
    # Reproduce the original fingerprint before referencing frozen states by index.
    digest = hashlib.sha256((HERE / "qwen.py").read_bytes())
    rows = []
    for split in ("train", "validation", "test", "challenge"):
        raw = (HERE / f"dataset/v4/{split}.jsonl").read_bytes()
        digest.update(raw)
        if split != "challenge":
            rows.extend(map(json.loads, raw.splitlines()))
    digest.update(str((False, 8, 8, 8, 2)).encode())
    if digest.hexdigest() != (SOURCE / "fingerprint").read_text():
        raise ValueError("Expected the original v4 dataset and trainer")
    with (ROOT / "model/model.safetensors").open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != WEIGHTS:
            raise ValueError("Unexpected base weights")
    budget.check("start", mx)
    model = Verifier(ROOT / "model", 8, 8)
    model.prepare(extra, budget, cache)
    for i, row in enumerate(rows):
        model.states[id(row)] = (SOURCE / "cache" / f"{i - i % 2}.safetensors", i % 2)
    model.restore(SOURCE / "round-2")
    return model, rows[:23600], rows[23600:24880], rows[24880:]


def margins(model, rows, budget):
    model.model.eval()
    scores = []
    for i in range(0, len(rows), 2):
        start = time.monotonic()
        logits = model.logits(model.model, *model.inputs(rows[i : i + 2]))
        scores.extend((logits[:, 1] - logits[:, 0]).tolist())
        budget.yield_gpu(start, "scoring", mx)
    return scores


def errors(rows, scores, threshold):
    fp = fn = 0
    for row, score in zip(rows, scores, strict=True):
        if row["supported"]:
            fn += score <= threshold
        else:
            fp += score > threshold
    return fp, fn


def calibrate(rows, scores, baseline=None):
    # Allow at most two percentage points of additional false rejections
    # separately on the broad and numeric validation sets.
    parts = [(rows[:400], scores[:400]), (rows[400:], scores[400:])]
    reference = scores if baseline is None else baseline
    limits = [
        errors(r, s, 0)[1] + sum(x["supported"] for x in r) // 50
        for r, s in ((rows[:400], reference[:400]), (rows[400:], reference[400:]))
    ]
    candidates = []
    for threshold in {0, *(s for s in scores if s > 0)}:
        counts = [errors(r, s, threshold) for r, s in parts]
        if all(fn <= limit for (_, fn), limit in zip(counts, limits, strict=True)):
            candidates.append(
                (sum(x for x, _ in counts), sum(y for _, y in counts), threshold)
            )
    return min(candidates, default=None)


if __name__ == "__main__":
    with lock_run():
        budget = Budget(OUT / "memory.jsonl")
        model, _, dev, _ = load_v4([], OUT / "empty", budget)
        scores = margins(model, dev, budget)
        if errors(dev, scores, 0) != (35, 45):
            raise ValueError("Could not reproduce v4 validation")
        print("validation fp, fn, threshold", calibrate(dev, scores))
        save_report(OUT / "baseline.json", scores)
