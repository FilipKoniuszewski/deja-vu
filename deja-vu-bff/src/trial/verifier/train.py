# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["torch==2.8.0", "transformers==4.57.3", "safetensors==0.6.2"]
# ///
"""Run from the BFF with uv run src/trial/verifier/train.py /tmp/new-output.
Only the built-in fictional generator supplies data. Never load production records.
"""

import json
import random
import subprocess
import sys
import time
from pathlib import Path

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

revision = "b95119ce93d3e065de6214e38cd4a97b0f2f2c6d"
repo = "cross-encoder/nli-MiniLM2-L6-H768"


def run(output, model_path):
    output.mkdir(exist_ok=False)
    rows = json.loads(
        subprocess.check_output(
            ["bun", "--no-env-file", "src/trial/verifier/examples.ts"]
        )
    )
    torch.manual_seed(42)
    rng = random.Random(42)
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    tokenizer = AutoTokenizer.from_pretrained(model_path, revision=revision)
    model = AutoModelForSequenceClassification.from_pretrained(
        model_path, revision=revision, use_safetensors=True
    ).to(device)
    yes = model.config.label2id["entailment"]
    no = model.config.label2id["contradiction"]

    def batches(items):
        for start in range(0, len(items), 16):
            batch = items[start : start + 16]
            inputs = tokenizer(
                [x["evidence"] for x in batch],
                [x["claim"] for x in batch],
                padding=True,
                return_tensors="pt",
            )
            if inputs.input_ids.shape[1] > 512:
                raise ValueError("Evidence exceeds the context window")
            yield inputs.to(device), batch

    @torch.inference_mode()
    def evaluate(stage):
        model.eval()
        for split in ("challenge", "pilot"):
            started = time.perf_counter()
            result = []
            for inputs, batch in batches(rows[split]):
                logits = model(**inputs).logits
                for item, verdict in zip(
                    batch, logits.argmax(-1).tolist(), strict=True
                ):
                    result.append({**item, "accepted": verdict == yes})
            elapsed = time.perf_counter() - started
            (output / f"{stage}-{split}.json").write_text(json.dumps(result, indent=2))
            for group in ["all"] + (
                sorted({r["group"] for r in result}) if split == "challenge" else []
            ):
                part = [r for r in result if group == "all" or r["group"] == group]
                good = [r for r in part if r["supported"]]
                bad = [r for r in part if not r["supported"]]
                print(
                    stage,
                    split,
                    group,
                    f"accepted true {sum(r['accepted'] for r in good)}/{len(good)}",
                    f"false {sum(r['accepted'] for r in bad)}/{len(bad)}",
                    f"{elapsed:.2f}s" if group == "all" else "",
                    flush=True,
                )

    print(device, len(rows["train"]), "training pairs", flush=True)
    evaluate("base")
    # Fixed schedule. Only the last transformer block and classifier are updated.
    model.roberta.requires_grad_(False)
    model.roberta.encoder.layer[-1].requires_grad_(True)
    params = [p for p in model.parameters() if p.requires_grad]
    optimizer = torch.optim.AdamW(params, lr=3e-5)
    model.train()
    for epoch in range(3):
        rng.shuffle(rows["train"])
        for inputs, batch in batches(rows["train"]):
            labels = torch.tensor(
                [yes if x["supported"] else no for x in batch], device=device
            )
            optimizer.zero_grad()
            loss = model(**inputs, labels=labels).loss
            loss.backward()
            torch.nn.utils.clip_grad_norm_(params, 1.0, error_if_nonfinite=True)
            optimizer.step()
        print("epoch", epoch + 1, flush=True)
    evaluate("tuned")
    model.save_pretrained(output / "tuned")
    tokenizer.save_pretrained(output / "tuned")


if __name__ == "__main__":
    run(Path(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else repo)
