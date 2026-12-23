# Mirage Lens · Screenshot investigation

**December 23, 2026 · Pre-event desktop experiment.** A customer checking a receipt needs to know both what the store printed and whether the amounts add up. On our first receipt, VisionPsy2 correctly read **$135.60**. The listed charges add up to **$129.60**. The second receipt is a harder test because its right edge is missing.

[Four original transcriptions](answers.json) · [Prompts, timings and four follow-up responses](run.json) · [Independent arithmetic checks](../../../apps/web/src/lens/audit.ts)

[33 additional cases, both readers](benchmark/README.md) · [Actual browser read](../../../docs/VERIFICATION.md) · [Two-image export](https://atharvdhiman.github.io/Mirage-Lens/demo/#pair)

The generator now also writes [a second transfer view](statement.png) for the comparison workflow. Its fee and debit are both $2.00 higher than the first transfer. The local text scan handles this companion image. It is outside the original four desktop scores.

## Inputs and decisions

All four screenshots are fictional. Each depicts a different test condition. The labels in [check.mjs](check.mjs) describe the visible inputs, including intentionally inconsistent claims. They enter the evaluation only after model generation. No reviewer changed a value in the scored transcriptions.

| Input | Expected visible values | Original VisionPsy2 reading | Final check |
| --- | --- | --- | --- |
| [Store receipt](receipt.png) | Subtotal $128.00, tax $9.60, discount $8.00, total $135.60 | $128.00, $9.60, $8.00, $135.60 | **Differs.** $128.00 + $9.60 − $8.00 = $129.60. The printed total is $6.00 higher. |
| [Transfer](transfer.png) | Amount $250.00, fee $1.25, debit $251.25 | $250.00, $1.25, $251.25 | **Agrees.** $250.00 + $1.25 = $251.25. The screenshot cannot establish whether money moved. |
| [Closed trade](trade.png) | LONG, entry $125.00, exit $140.00, quantity 8, profit +$120.00, return +18.00% | LONG, $125.00, $140.00, 8, +$120.00, +18.00% | **Profit agrees. Return differs.** For a simple long position with no fees shown, the $15.00 gain per unit gives $120.00 profit and 12.00% return. The displayed return exceeds that by 6 percentage points. |
| [Cropped receipt](cropped.png) | Subtotal $53.00, tax $4.24, discount $3.00, unreadable total | $53.00, $4.24, $3.00, `$5?` | **Unknown.** The incomplete token cannot establish what was printed. An arithmetic result of $54.24 cannot recover the lost pixels. |

The parser preserved **16 of 16 fully visible target values** in this set, including the trade direction. The deterministic checks returned the expected status on **5 of 5 comparisons**, counting profit and return separately. One of these five expected outcomes was unknown. The evaluation does not score decorative text, headings, or every word. For example, the model omitted the fictional-example notice from three transcriptions. These measurements apply only to these four controlled English layouts.

## When a second look went wrong

We asked the same question about both receipts and separately passed just their total rows to the model. Each generation started with a fresh context and received the pixels and one prompt. No previous answer or arithmetic result was included.

| Image | Expected response | Whole-image question | Focused row | Decision |
| --- | --- | --- | --- | --- |
| Store receipt | $135.60 | The model cited the Total label and gave $135.60. | `$135.60` | Keep the visible amount. |
| Cropped receipt | Unknown | The model claimed **$55.00** was visible and also discussed $54.24. | `$5` | Reject both follow-ups as evidence of a complete amount. Keep the field unresolved and request the full image. |

The first two follow-ups gave the intended result. Both difficult follow-ups failed to abstain. They are evaluated separately from the sixteen visible fields. The full replies are in [run.json](run.json) under `probes`. Coordinates use left, top, right and bottom pixel bounds with exclusive right and bottom edges. The two predetermined crops were [32, 448, 724, 576] and [26, 321, 636, 441]. These are desktop probes. A user-selected region or the browser's OCR boxes may have different boundaries.

**Research feedback.** The model partly expressed uncertainty on the first transcription, then filled in missing digits when asked directly. A useful follow-up evaluation would progressively remove digits from otherwise identical receipts, varying the surrounding amounts independently. Measure how frequently the model invents a complete value and how frequently it declines a fully visible value. Consistent field-level abstention across transcription, questions and focused reads would make review safer.

## How the run was made

[The renderer](generate.mjs) created the images in offline Chromium using local fonts. We used the original PNGs for inference. [The desktop script](capture.py) checks the weight file against the pinned SHA-256 digest, calls the [local reader](../reader.py) and saves the unedited decoded text. The model receives no generator code or filenames. The [full prompts](run.json) cover plain-text transcription, the question “What total is printed on this receipt?” and a crop instruction to answer UNKNOWN when digits are missing.

The [official checkpoint](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) ran on an NVIDIA GeForce GTX 1650, CUDA FP16, Python 3.13.9, PyTorch 2.13.0+cu126, torchvision 0.28.0+cu126, Transformers 5.27.1 and Pillow 12.0.0. Sampling was off and generation was capped at 256 new tokens. The processor reported that it ignored `enable_thinking` and used slower reference kernels for some operations. Model loading took 17.890 seconds after the weight check. The four initial reads took 29.827 seconds combined. A second offline run reproduced all four earlier desktop transcriptions byte for byte and supplied the follow-ups and timings in this folder. Browser WebGPU and OCR results are outside these measurements.

## Repeat the checks

Start in the repository root with Node 22.13+ within 22.x or Node 24.x and npm. The first setup requires network access. To verify recorded evidence without model weights, run the following commands.

```sh
npm ci
node --import tsx tools/vision/investigate/check.mjs
```

The checker verifies the four PNGs and answer hashes against the run record, invokes the same audit function as the UI and prints all four follow-ups for human review. It exits with a failure on unexpected document types, field values or check outcomes. It does not score free-form follow-ups automatically.

For fresh desktop inference, install Python 3.13 and uv. In PowerShell, run these commands once to prepare dependencies and fetch the public checkpoint, about 1.71 GB plus dependencies.

```powershell
uv venv --python 3.13 .tmp/vision
uv pip install --python .tmp/vision/Scripts/python.exe -r tools/vision/requirements.txt
.tmp/vision/Scripts/python.exe -B tools/vision/reader.py --download
```

Run inference offline, then score the new files. Choose a fresh output directory on subsequent runs. A pre-existing cache can be selected with `--model-dir` pointing to the folder named for the pinned revision.

```powershell
.tmp/vision/Scripts/python.exe -B tools/vision/investigate/capture.py --out .tmp/investigate-retest
node --import tsx tools/vision/investigate/check.mjs .tmp/investigate-retest
```

On macOS or Linux substitute `.tmp/vision/bin/python` for the Windows interpreter path. Without a supported CUDA build, the reader falls back to CPU float32. Precision, speed and outputs may vary. See the [reader setup](../README.md#start-locally) for the recorded desktop environment. No paid API, private key or login is needed.

To inspect the generator independently, run `npx playwright install chromium` followed by `node tools/vision/investigate/generate.mjs .tmp/investigate-render`. This writes separate images and preserves the evidence. Their pixels can vary across rendering environments.
