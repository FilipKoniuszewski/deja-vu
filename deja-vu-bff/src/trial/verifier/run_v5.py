"""Run calibration.py first. Then run this script in the same local MLX venv."""

import hashlib
import json
import random
import time

from mlx_lm.tuner.trainer import grad_checkpoint

from calibration import (
    HERE,
    OUT,
    Budget,
    calibrate,
    errors,
    load_v4,
    lock_run,
    margins,
    mx,
    save_report,
)
from contrasts import contrasts
from report_cases import report_rows


def training_pairs(pool, extra):
    rng = random.Random(505)
    pairs = [extra[i : i + 2] for i in range(0, len(extra), 2)]
    for group in ("causation", "advice", "prediction", "direction", "note", None):
        starts = [
            i for i in range(0, len(pool), 4) if not group or pool[i]["group"] == group
        ]
        for i in rng.sample(starts, 8):
            a, b, c, d = pool[i : i + 4]
            pairs.extend([[a, c], [b, d]])
    rng.shuffle(pairs)
    return pairs


def fit(model, pairs, budget, folder):
    grad_checkpoint(model.model.model.layers[0])
    for i in range(0, len(pairs), 4):
        start = time.monotonic()
        loss = model.step([row for pair in pairs[i : i + 4] for row in pair])
        print("step", i // 4 + 1, "loss", loss, flush=True)
        budget.yield_gpu(start, "training", mx)
    model.save(folder)


def run():
    base = json.loads((OUT / "baseline.json").read_text())
    extra = contrasts()
    reports = report_rows()
    digest = hashlib.sha256(json.dumps(extra + reports).encode())
    for name in ("run_v5.py", "calibration.py"):
        digest.update((HERE / name).read_bytes())
    folder = OUT / digest.hexdigest()[:16]
    folder.mkdir(exist_ok=True)
    budget = Budget(folder / "memory.jsonl")
    model, pool, dev, _test = load_v4(extra + reports, folder / "cache", budget)
    if errors(dev, base, 0) != (35, 45):
        raise ValueError("Unexpected baseline")
    reference = folder / "reference.json"
    if not reference.exists():
        save_report(reference, margins(model, reports, budget))
    marker = folder / "trained.json"
    if marker.exists():
        model.restore(folder)
    else:
        pairs = training_pairs(pool, extra)
        fit(model, pairs, budget, folder)
        save_report(marker, {"pairs": len(pairs)})
    validation = folder / "validation.json"
    if not validation.exists():
        save_report(validation, margins(model, dev, budget))
    scores = json.loads(validation.read_text())
    old = calibrate(dev, base)
    new = calibrate(dev, scores, base)
    winner = "v5" if new and new[:2] < old[:2] else "v4"
    print("validation", old, new, "selected", winner, flush=True)
    # Freeze the decision before inspecting either independent report score.
    save_report(folder / "selection.json", {"v4": old, "v5": new, "winner": winner})
    before = json.loads(reference.read_text())
    after = margins(model, reports, budget)
    summary = {}
    for name, values, threshold in [
        ("v4", before, 0),
        ("v4-calibrated", before, old[2]),
        ("v5", after, 0),
        ("v5-calibrated", after, new[2] if new else None),
    ]:
        if threshold is None:
            continue
        fp, fn = errors(reports, values, threshold)
        summary[name] = {
            "fp": fp,
            "fn": fn,
            "mistakes": [
                r["claim"]
                for r, value in zip(reports, values, strict=True)
                if (value > threshold) != r["supported"]
            ],
        }
        print(name, "report errors", fp, fn)
    save_report(folder / "reports.json", summary)


if __name__ == "__main__":
    with lock_run():
        run()
