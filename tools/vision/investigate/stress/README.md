# Three new layouts · VisionPsy2 and OCR

**Pre-event comparison, December 23, 2026.** Both readers found all eleven dollar amounts. Which amount belonged to which label was harder. On a two-column receipt the VisionPsy2 transcript let Lens check the arithmetic. The OCR transcript left it unresolved.

[Images and expected fields](targets.json) · [Original desktop responses](desktop.json) · [Original OCR responses](ocr.json) · [Scoring code](check.mjs)

## What we tested

We fixed these three new fictional English screenshots and their [reference values](targets.json) before running the readers. All three are included, in the original order. They were held out of the [initial four examples](../README.md). The model received the same transcription prompt and settings as that earlier run. The OCR path used the app's existing English scanner. Each reader saw only the PNG pixels. For scoring, the same [Lens audit function](../../../../apps/web/src/lens/audit.ts) received each unedited transcript, with automatic document classification, no hand-selected type and no corrections.

| Image and expected outcome | VisionPsy2 paired values | OCR paired values | Outcome from VisionPsy2 / OCR |
| --- | ---: | ---: | --- |
| [Tilted café receipt](tilted.png), 536 × 440, rotated −3°. $35.80 subtotal + $2.87 tax + $5.00 tip = $43.67. | 4/4 | 4/4 | Match / match |
| [Compact transfer](compact.png), 304 × 204, muted text. $304.10 amount + $0.90 fee = $305.00. The displayed debit is $306.00. | 3/3 | 3/3 | Difference / difference |
| [Two-column receipt](columns.png), 628 × 378, total first. $80.00 subtotal + $6.40 tax − $12.00 discount = $74.40. | 4/4 | 0/4 | Match / unknown |
| **All three** | **11/11** | **7/11** | **3/3 expected checks / 2/3 expected checks** |

A paired value counts only when the app extracts the exact expected monetary string for its label. The checker separately counts complete monetary tokens found anywhere in the transcript, one occurrence per target, and complete dollar values in the extracted fields. For VisionPsy2 these counts were 11 and 11. For OCR they were 11 and 7. There were no wrong arithmetic verdicts, and one OCR case remained unresolved. A single layout accounts for the entire difference. This does not measure accuracy on arbitrary documents.

## Why the outcome changed

The [two-column image](columns.png) puts **Total** above **$74.40** on the left and **Discount** above **$12.00** on the right. The model returned these lines in [desktop.json](desktop.json).

```text
Total $74.40
Discount $12.00
Subtotal $80.00
Tax $6.40
```

Tesseract's single-block mode produced this [text](ocr.json).

```text
Total Discount
$74.40 $12.00
Subtotal Tax
$80.00 $6.40
```

The shared parser could not reliably bind either pair of labels to the line below. It returned **unknown**. We kept that outcome. A future OCR implementation could use word coordinates to resolve columns. This comparison covers the current app pipeline, including its parser and page segmentation. Other OCR layouts could perform differently.

## Where OCR did better

OCR preserved the **FICTIONAL** notice on all three images. VisionPsy2 omitted it on all three, despite the instruction to copy each visible label. On the compact transfer VisionPsy2 also separated labels and amounts with newlines. The parser accepted those consecutive lines. The model preserved the accented É in CAFÉ while OCR returned CAFE. These observations fall outside the eleven monetary targets. For research, evaluate retention of notices and disclaimers separately from numeric extraction, and expose uncertainty when a field has several possible neighbors.

| Recorded seconds | Tilted | Compact | Columns |
| --- | ---: | ---: | ---: |
| Desktop VisionPsy2 | 11.926 | 6.003 | 7.354 |
| Tesseract.js | 1.583 | 0.869 | 1.125 |

The desktop model also took 36.717 seconds to load before the three calls. The OCR timer includes a fresh worker per image. These are observations from one machine while other work was running. They exclude setup and downloads. The protocols differ, so the timings cannot establish a general speed ratio.

## Reproduce

Start from the repository root with Node 22.13+ within 22.x or Node 24.x and npm. The first command installs dependencies. The second checks the recorded PNG hashes, the model revision and prompt, and recomputes both scores without loading model weights.

```sh
npm ci
node --import tsx tools/vision/investigate/stress/check.mjs
```

For new readings, install Chromium with `npx playwright install chromium` and follow [the local model setup](../README.md#repeat-the-checks) for the Python environment and pinned checkpoint. The following commands use the existing PNGs and write to new files. Choose a fresh output directory for each run. Use `.tmp/vision/bin/python` on Linux or macOS.

```powershell
.tmp/vision/Scripts/python.exe -B tools/vision/investigate/stress/capture.py --out .tmp/stress-retest/desktop.json
node tools/vision/investigate/stress/scan.mjs .tmp/stress-retest/ocr.json
node --import tsx tools/vision/investigate/stress/check.mjs .tmp/stress-retest
```

[The desktop script](capture.py) calls the same [VisionPsy2 reader](../capture.py) with sampling off and a 256-token cap. It verifies the pinned weight digest before loading. The recorded run used CUDA FP16 on a GTX 1650, Python 3.13.9, PyTorch 2.13.0+cu126 and Transformers 5.27.1. The processor reported that it ignored `enable_thinking` and used reference kernels for some operations. This comparison used the official desktop checkpoint. Browser WebGPU results may differ.

[The OCR script](scan.mjs) starts a temporary server on 127.0.0.1 port 4397 and invokes [scanText](../../../../apps/web/src/lens/ocr.ts) in a clean Playwright Chromium tab. It accepts only local GET requests. The recorded run used Chromium 145.0.7632.6 and Tesseract.js 7.0.0 with English LSTM data and SINGLE_BLOCK mode. The optional [renderer](generate.mjs) writes a separate set of images with `node tools/vision/investigate/stress/generate.mjs .tmp/stress-render`. Font rasterization can vary between systems.
