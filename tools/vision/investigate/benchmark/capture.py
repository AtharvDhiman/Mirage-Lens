"""Run the full investigator prompt on the locked PNGs, without network access."""

from argparse import ArgumentParser
from datetime import UTC, datetime
import hashlib
import json
from importlib.metadata import version
from pathlib import Path
import platform
import sys
from time import perf_counter

from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import capture as base  # noqa: E402


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, default=base.reader.MODEL_DIR)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    if args.out.exists():
        parser.error("Choose a new output file.")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    base.reader.MODEL_DIR = args.model_dir.resolve(strict=True)
    if base.reader.MODEL_DIR.name != base.reader.REVISION:
        parser.error("Unexpected revision folder.")
    with (base.reader.MODEL_DIR / "model.safetensors").open("rb") as fp:
        if hashlib.file_digest(fp, "sha256").hexdigest() != base.SHA256:
            parser.error("Weight checksum mismatch.")
    manifest = json.loads((HERE / "manifest.json").read_text(encoding="utf-8"))
    for item, meta in manifest["images"].items():
        path = HERE / "images" / f"{item}.png"
        if hashlib.sha256(path.read_bytes()).hexdigest() != meta["sha256"]:
            parser.error("Input changed before inference")
    utc = datetime.now(UTC).isoformat(timespec="seconds")
    start = perf_counter()
    torch, _, model = base.reader._engine()
    record = {
        "startedUtc": utc,
        "labelsSha256": manifest["labelsSha256"],
        "name": base.reader.MODEL_ID,
        "revision": base.reader.REVISION,
        "sha256": base.SHA256,
        "prompt": base.TRANSCRIBE,
        "maxNewTokens": base.MAX_TOKENS,
        "doSample": False,
        "python": platform.python_version(),
        "torch": version("torch"),
        "transformers": version("transformers"),
        "device": torch.cuda.get_device_name(model.device) if model.device.type == "cuda" else "CPU",
        "precision": str(model.dtype),
        "loadSeconds": round(perf_counter() - start, 3),
        "results": {},
    }
    for name in sorted(manifest["images"]):
        path = HERE / "images" / f"{name}.png"
        with Image.open(path) as src:
            image = base.reader.visible_image(src)
        start = perf_counter()
        answer = base.read(image, base.TRANSCRIBE)
        record["results"][name] = {
            "pngSha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "seconds": round(perf_counter() - start, 3),
            "raw": answer,
        }
        print(name, record["results"][name]["seconds"], flush=True)
    base.save(args.out, record)


if __name__ == "__main__":
    main()
