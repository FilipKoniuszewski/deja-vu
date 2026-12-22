"""Run three isolated local trials sequentially, then score one finalist."""

import fcntl
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TRIALS = ((4, 8), (4, 16), (8, 8))


def choose(reports):
    # Same preference as the checkpoint picker. Never inspect test metrics.
    def key(config):
        report = reports[config]
        counts = report["validation"][report["best"]]["all"]
        return counts["fp"], counts["fn"], config

    return min(reports, key=key)


def run(root):
    root.mkdir(exist_ok=True, parents=True)
    with (root / "suite.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        run_locked(root)


def run_locked(root):
    digest = hashlib.sha256()
    for path in [HERE / "qwen.py", *sorted((HERE / "dataset/v4").glob("*.jsonl"))]:
        digest.update(path.read_bytes())
    marker = root / "suite.sha256"
    if marker.exists() and marker.read_text() != digest.hexdigest():
        raise ValueError("Use a new suite directory for changed inputs")
    marker.write_text(digest.hexdigest())

    def folder(config):
        layers, rank = config
        return root / f"layers-{layers}-rank-{rank}"

    def launch(config, *flags):
        layers, rank = config
        print("Starting", folder(config).name, *flags, flush=True)
        subprocess.run(
            [
                "/bin/bash",
                HERE / "run-qwen.sh",
                folder(config),
                "--v4",
                "--layers",
                str(layers),
                "--rank",
                str(rank),
                *flags,
            ],
            check=True,
        )

    reports = {}
    for config in TRIALS:
        output = folder(config)
        output.mkdir(exist_ok=True)
        report = output / "report.json"
        if not report.exists():
            # Only rank changes. Clone the completed frozen states on APFS.
            if config == (4, 16) and not (output / "cache").exists():
                temp = output / "cache-staging"
                temp.mkdir(exist_ok=True)
                subprocess.run(
                    ["cp", "-cR", folder((4, 8)) / "cache", temp], check=True
                )
                (temp / "cache").rename(output / "cache")
            launch(config)
        result = json.loads(report.read_text())
        if (result["layers"], result["rank"]) != config or result["dataset"] != "v4":
            raise ValueError("Unexpected trial configuration")
        reports[config] = result

    winner = choose(reports)
    print("Selected by validation", winner, flush=True)
    if not (folder(winner) / "challenge.json").exists():
        launch(winner, "--final")
    print("Suite complete", flush=True)


if __name__ == "__main__":
    os.umask(0o077)
    run(Path(sys.argv[1]).resolve())
