"""Run the seven fixed Lens cards offline, or rescore a previous capture."""

import argparse
from datetime import UTC, datetime
import hashlib
from importlib.metadata import version
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
from time import perf_counter

import reader

HERE = Path(__file__).resolve().parent
CARDS = ("flash", "harbor", "covered", "reversed", "ticket", "blurred", "clipped")
WEIGHTS = "bdf263427062f5db29127a40411503cdb52a9b57a30d972c4f5a77c323c90de3"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def capture(model_dir):
    # Only the cache directory is configurable. Use the app's unmodified loader,
    # prompt, decoding, image processing and parser. Never call --download.
    reader.MODEL_DIR = model_dir.resolve(strict=True)
    require(reader.MODEL_DIR.name == reader.REVISION, "Expected the pinned revision folder")
    with (reader.MODEL_DIR / "model.safetensors").open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    require(digest == WEIGHTS, "Unexpected model weights")
    started = datetime.now(UTC).isoformat(timespec="seconds")
    t0 = perf_counter()
    torch, _, model = reader._engine()
    load_seconds = round(perf_counter() - t0, 3)
    runtime = {
        "python": platform.python_version(),
        **{p: version(p) for p in ("torch", "torchvision", "transformers", "numpy", "Pillow")},
        "architecture": type(model).__name__,
        "device": model.device.type,
        "dtype": str(model.dtype),
    }
    if model.device.type == "cuda":
        runtime.update(cuda=torch.version.cuda, gpu=torch.cuda.get_device_name(model.device))
    print(f"Loaded {reader.MODEL_ID} on {model.device} in {load_seconds}s", file=sys.stderr)
    cards = {}
    for name in CARDS:
        image = (HERE / "examples" / f"{name}.png").read_bytes()
        t0 = perf_counter()
        answer = reader.read_card(image)
        elapsed = round(perf_counter() - t0, 3)
        cards[name] = {
            "pngSha256": hashlib.sha256(image).hexdigest(),
            "seconds": elapsed,
            **answer,
        }
        print(f"  {name} {elapsed}s", file=sys.stderr)
    return {
        "startedUtc": started,
        "model": reader.MODEL_ID,
        "revision": reader.REVISION,
        "weightsSha256": digest,
        "prompt": reader.PROMPT,
        "runtime": runtime,
        "loadSeconds": load_seconds,
        "cards": cards,
    }


def score(data):
    require(data["model"] == reader.MODEL_ID and data["revision"] == reader.REVISION,
            "Different checkpoint")
    require(data["weightsSha256"] == WEIGHTS, "Unexpected recorded weight digest")
    require(data["prompt"] == reader.PROMPT, "Prompt changed")
    require(set(data["cards"]) == set(CARDS), "Expected the seven original examples")
    for name, result in data["cards"].items():
        image = (HERE / "examples" / f"{name}.png").read_bytes()
        require(result["pngSha256"] == hashlib.sha256(image).hexdigest(), f"{name}: input changed")
        parsed = reader.parse_answer(result["raw"])
        require(all(result[k] == v for k, v in parsed.items()), f"{name}: parser output changed")
    # Keep the answer key and replay completely outside the inference step.
    run = subprocess.run(
        ["node", "--import", "tsx", "tools/vision/score.mjs"],
        cwd=HERE.parents[1],
        input=json.dumps(data["cards"]),
        stdout=subprocess.PIPE,
        encoding="utf-8",
        check=True,
        env={**os.environ, "TSX_DISABLE_CACHE": "1"},
    )
    return json.loads(run.stdout)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--model-dir", type=Path, default=reader.MODEL_DIR,
                     help="Existing local checkpoint directory named by its revision")
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--save", type=Path, help="Write a new capture, never overwrite a file")
    mode.add_argument("--check", type=Path, help="Recompute scores without loading any model")
    args = cli.parse_args()
    if args.check:
        data = json.loads(args.check.read_text(encoding="utf-8"))
        require(data["score"] == score(data), "Stored score differs from the current replay")
        print("Rescored saved responses only. No inference performed.", file=sys.stderr)
    else:
        if args.save and args.save.exists():
            cli.error("Choose a new filename. Captures cannot be overwritten.")
        data = capture(args.model_dir)
        data["score"] = score(data)
        if args.save:
            with args.save.open("x", encoding="utf-8", newline="\n") as file:
                json.dump(data, file, ensure_ascii=False, indent=2)
                file.write("\n")
    print(json.dumps(data["score"] if args.check or args.save else data, indent=2))
    return int(bool(data["score"]["issues"]))


if __name__ == "__main__":
    sys.exit(main())
