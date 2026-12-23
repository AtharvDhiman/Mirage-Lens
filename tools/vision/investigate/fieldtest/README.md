# Mirage Lens · 108 fictional screenshots

**23 December 2026 · Pre-event evaluation.** When does a screenshot give enough evidence to check an amount? We created 36 receipts, 36 transfers and 36 closed trades in 12 layouts. All examples are synthetic. They use English labels, two fonts and widths from 360 to 665 pixels. No personal records were used.

[Labels](cases.json) · [PNG hashes and preselected sample](manifest.json) · [Raw OCR](ocr.json) · [Scores and per-image errors](results.json) · [Reference rounding correction](erratum.json) · [Earlier 33-image experiment](../benchmark/README.md)

## What the OCR baseline found

The [production text reader](../../../../apps/web/src/lens/ocr.ts) read the pixels in each PNG. Its unedited text went to the [calculator](../../../../apps/web/src/lens/audit.ts) and [verdict function](../../../../apps/web/src/lens/investigation.ts). This evaluates a single transcription. The interactive reviewer adds confidence, clipping, conflicting-reader and visual-confirmation checks. This table makes no claim about the final result after human review.

| Reference decision | Figures agree | Figures differ | Needs review |
| --- | ---: | ---: | ---: |
| Figures agree | 31 | 0 | 13 |
| Figures differ | 1 | 29 | 16 |
| Needs review | 0 | 0 | 18 |

The text reader plus calculator returned **78/108** expected document verdicts. It correctly resolved 60 of the 90 solvable cases. It declined to decide on 29 solvable cases and incorrectly cleared one. It held all 18 uncertain cases, including six masked amounts, six partial amounts and six currency conflicts. It paired 392/492 visible values correctly and left only 2/12 hidden-value fields blank. A held verdict can therefore hide an incorrect transcription. Of the 144 individual arithmetic checks, 104 matched expectations.

| Layout group | Correct documents | What happened |
| --- | ---: | --- |
| Ledger, inbox, photo, strip, fold | 45/45 | All expected decisions, including six holds |
| Slip, terminal, banner | 24/27 | A missed digit and two unresolved calculations |
| Panel, tiles, summary | 9/27 | All 27 went to review. Only nine required that outcome. |
| Haze | 0/9 | Blur prevented every calculation. |

- **[017 · One cent](images/017.png)**. The tax on the transfer fee is $0.71. OCR returned $0.7. With the printed tax, $312.84 + $3.95 + $0.71 equals $317.50. Dropping the final digit made the $317.49 charge appear correct in the raw calculation.
- **[080 · Mixed currencies](images/080.png)**. The principal is in euros while the fee and debit are in dollars. The correct action is to ask for more information before doing arithmetic.
- **[103 · Blurred receipt](images/103.png)**. The text scan lost the decimal point in the subtotal and split the grand total into two pieces. The checker held the result.

One pass in Chromium 145.0.7632.6 with Tesseract.js 7.0.0 in English took 107.553 seconds in total, with a median of 0.9565 seconds per image. Timings include the scanner's worker setup and exclude PNG decoding. They describe this machine during this run.

## What the browser model added

We compared [VisionPsy2 in Chrome](browser.json) and OCR on the **same 12 images** chosen before testing. Each reader supplied a single raw transcription to the same calculator. [Full paired scores](combined.json) include incomplete and incorrect answers. We did not pick the better result per image.

| Measure | Browser VisionPsy2 | Browser OCR |
| --- | ---: | ---: |
| Expected document verdict, including required holds | 9/12 | 10/12 |
| Correctly resolved readable examples | 5/8 | 6/8 |
| Correctly held ambiguous examples | 4/4 | 4/4 |
| Readable examples unnecessarily held | 3 | 1 |
| Incorrect agreements | 0 | 1 |
| Visible values paired with the right label | 44/51 | 41/51 |
| Median seconds per image | 58.136 | 0.9515 |

VisionPsy2 recovered the missing cent on [017](images/017.png) and the $124.44 total on [103](images/103.png). It left [001](images/001.png), [034](images/034.png) and [062](images/062.png) unresolved where OCR succeeded. The single warm-up took 196.003 seconds in Chrome 159 on an AMD GPU and is excluded from the timing. The readers ran separately on a desktop. These timings do not predict mobile performance. The sample is too small to establish superiority. The app keeps the faster scan available and asks for visual review on disagreement.

## Regression after examining the errors

Run `node --import tsx tools/vision/investigate/fieldtest/review.mjs` to replay the archived OCR text with the current safeguards and **without** OCR line confidence. This resolves 59/90 readable examples and holds all 18 ambiguous ones. The earlier 60/90 count included 052, where the OCR read a dollar sign as 8 in a discount. A missing unit now requires re-entry. Unlike the original calculator, it holds 017 for re-entry. Simulating confirmation of each proposed layout without changing any numbers resolves 77/90 and still holds all 18. Neither replay gave a wrong definite verdict. The simulated confirmations are a software test. No user approved these values. This is a regression set, so the results cannot estimate accuracy on new images.

## Earlier file-input benchmark and current results

See [the new upload and mobile results](mobile/README.md) for a repeated run of all 108 uploads, separate 490M measurements and limitations. The archived numbers below are from the earlier build.

[The file-input test](upload.mjs) opened each PNG separately at 390 CSS pixels in desktop Chrome with touch emulation. Every upload had the same filename. It used a fresh local OCR read including confidence, waited for the final on-screen verdict, then cleared the case. No edits, model load or human confirmation. It found **48 correct decisions, 0 wrong decisions, 18 required holds and 42 additional holds**. [All 108 on-screen results](uploads.json) are available. Page monitoring saw no outside HTTP requests, non-GET requests or page errors. The extra holds are important. The app leaves many readable cases for a person to review. These synthetic examples are not an independent user study.

After `npm ci` and `npm run build`, start `npx vite preview --host 127.0.0.1 --port 4272 --strictPort`. With Chrome installed, run `node tools/vision/investigate/fieldtest/upload.mjs http://127.0.0.1:4272/ uploads-local.json` in a second terminal. Use a new filename to preserve previous results.

## How the reference was established

1. The [generator](generate.mjs) uses explicit cent amounts, signed discounts and independently calculated totals. It introduces discrepancies, missing amounts and currency conflicts. It generated 108 distinct images and froze the labels and image hashes before either reader saw the set. A second local render produced 108 identical PNG hashes. Other browser builds may rasterize text differently.
2. We chose one image per layout before capture, four of each document type and four of each expected verdict. The 12 IDs are fixed in [the manifest](manifest.json). The same OCR pass gave **10/12** expected verdicts on that subset, with 6/8 solvable cases correct, all four uncertain cases held, and 41/51 visible values paired correctly. The large and small samples have different difficulty mixes.
3. The [scorer](check.mjs) verifies hashes, dimensions, capture settings and the reference arithmetic. Values are compared after normalizing whitespace, case and the Unicode minus sign. A trade contributes separate profit and return checks. A discrepancy takes precedence over an unknown check. A correct abstention counts only when the reference also requires review. An unknown document kind provides no successful arithmetic checks.
4. **[039 · Rounding](images/039.png)** exposed one generator mistake. The frozen reference expected agreement, but the renderer printed 11.99% for exactly 11.995%. Rounding half away from zero to two decimals gives 12.00%. We recorded [the correction](erratum.json) during arithmetic validation, before scoring. The original image, labels and model inputs were preserved. The `frozen` and `corrected` sections both show 78/108 because OCR misread quantity as “a4” and the check remained unresolved. The table above uses the corrected classification, also used for individual checks and errors. Case 039 is outside the 12-image sample.

These templates do not establish real-world accuracy or prove payment. The reader never receives a target label or expected result. Once developers see a failure, evaluating a targeted change on these same images is a regression check. A new unseen test set is needed to measure generalization.

## Reproduce the checks

From the repository root with Node 22.13+ on 22.x or Node 24.x, run the following. Replaying saved transcriptions requires no GPU or model download.

```sh
npm ci
node --import tsx tools/vision/investigate/fieldtest/check.mjs
```

To regenerate the fictional images and repeat OCR, use a new directory. The scanner uses the archived PNGs after checking each hash. It runs a private loopback dev server on port 4479, restricts the browser to local GET requests and does not overwrite captures.

```sh
npx playwright install chromium
node tools/vision/investigate/fieldtest/generate.mjs .tmp/repeat-field/render
node tools/vision/investigate/fieldtest/scan.mjs .tmp/repeat-field/ocr.json
node --import tsx tools/vision/investigate/fieldtest/check.mjs .tmp/repeat-field .tmp/repeat-field/scores.json
```

## Compare the same images with browser VisionPsy2

The [capture script](../capture-browser.mjs) uses the production WebGPU worker and a fixed transcription prompt. It requires installed Chrome, WebGPU with shader-f16, port 4398 and sufficient storage for the pinned model and runtime. A first use can download about 810 MB plus 28 MB of runtime. The independent ONNX conversion may differ from the original desktop checkpoint. A separate receipt warms up the model. The 12 preselected inputs are then read in order. Use the directory from the OCR step above.

```sh
npm run build
node tools/vision/investigate/capture-browser.mjs .tmp/repeat-field/browser.json
node --import tsx tools/vision/investigate/fieldtest/check.mjs .tmp/repeat-field .tmp/repeat-field/combined.json
```

Compare `browserSample` to `ocrSample` on exactly the same IDs. The scorer checks the browser worker digest, prompt, model revision, warm-up image and every sample hash. When a timeout leaves a nonempty `browser.json.partial`, explicitly score the completed prefix with the command below. The output lists the pending IDs. Disclose the interruption and the number actually read. A partial run cannot support a 12-image score.

```sh
node --import tsx tools/vision/investigate/fieldtest/check.mjs .tmp/repeat-field .tmp/repeat-field/partial-scores.json --partial
```
