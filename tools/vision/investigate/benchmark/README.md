# Two readers, one calculator

**Pre-event experiment, 23 December 2026.** Which figures survive long enough to check? On 33 new fictional English screenshots, [VisionPsy2 desktop](desktop.json) handled all three two-column layouts. [Browser OCR](ocr.json) resolved three transfers where the model pipeline requested review. Both missed a discrepancy in a delivery bill. Every screenshot and response is included.

| Outcome | VisionPsy2 desktop | Tesseract.js browser |
| --- | ---: | ---: |
| Correct screenshot verdicts including expected review | 29/33 (87.9%) | 27/33 (81.8%) |
| Decisions among all screenshots | 22/33 (66.7%) | 20/33 (60.6%) |
| Decisions among 26 resolvable screenshots | 22/26 (84.6%) | 20/26 (76.9%) |
| Asked for review, including seven required | 11/33 | 13/33 |
| Correctly requested review on unresolved inputs | 7/7 | 7/7 |
| Correctly flagged inconsistent screenshots | 11/13 | 10/13 |
| Incorrectly flagged consistent screenshots | 0/13 | 0/13 |
| Incorrectly cleared inconsistent screenshots | 0/13 | 0/13 |
| Correct individual checks including nine required abstentions | 40/44 | 36/44 |
| Exact visible field/value pairs after parsing | 123/136 (90.4%) | 120/136 (88.2%) |
| Masked fields left blank by parser | 5/5 | 1/5 |
| Median read time | 5.382 s | 0.479 s |

A correct verdict can hide a bad field. OCR read the striped bars as letters in four cases. The calculator declined to use those strings as amounts. In [case 27](images/27.png), OCR missed a return sign, but the incorrect profit was enough to flag the whole trade. [All scores](results.json) include confusion matrices, individual errors and timings.

## How to read the cases

[Labels](cases.json) specify expected field/value pairs and arithmetic results. The [manifest](manifest.json) records the label digest and all 33 PNG hashes at 09:09:03 UTC, before desktop inference at 09:09:24 and OCR at 09:09:42. Each reader saw each PNG once, without a reference answer, correction or follow-up. The calculator was developed in parallel and frozen before scoring. The same [parser and arithmetic](../../../../apps/web/src/lens/audit.ts) and [verdict](../../../../apps/web/src/lens/investigation.ts) ran on both sets of original responses.

- **Receipt, 01–11.** Add applicable tax or GST, tip, shipping and handling to the subtotal, subtracting the discount magnitude.
- **Transfer, 12–22.** Compare the amount plus the fee with the debit. Mixed currencies without an exchange rate require review.
- **Trade, 23–33.** For these simple long positions, multiply the change in price by quantity and subtract listed fees. Divide by entry value for return. Score profit and return separately in that order. The unsupported short position requires review.
- **Review.** Five striped masks replace values entirely. The mixed currencies and short trade bring required review to seven screenshots. A difference takes precedence over an unresolved check. All checks must agree for an overall match.
- **Fields.** Compare parsed strings ignoring case and whitespace, treating a typographic minus as a hyphen. Preserve signs, punctuation, decimal places and currency marks. The five masked cells are excluded from the 136 visible values. The final column counts field errors including any filled masks, with desktop first. Decorative words are outside the scoring scope.

| Case | Layout | Expected | VisionPsy2 | OCR | Field errors |
| --- | --- | --- | --- | --- | ---: |
| [01 · Maple Market](images/01.png) | mobile | match | match | match | 0 / 0 |
| [02 · Pine Deli](images/02.png) | tilt | different | different | unknown | 0 / 1 |
| [03 · Studio Supply](images/03.png) | paper | match | match | match | 0 / 0 |
| [04 · Order overview](images/04.png) | grid | match | match | unknown | 0 / 4 |
| [05 · Cedar Kitchen](images/05.png) | compact | different | different | different | 0 / 0 |
| [06 · Evening Press](images/06.png) | night | match | match | match | 1 / 0 |
| [07 · Paper Basket](images/07.png) | paper | unknown | unknown | unknown | 0 / 0 |
| [08 · North Grocer](images/08.png) | blur | different | different | different | 0 / 0 |
| [09 · Delivery bill](images/09.png) | mobile | different | unknown | unknown | 1 / 1 |
| [10 · Willow Coffee](images/10.png) | night | unknown | unknown | unknown | 0 / 1 |
| [11 · Goods and services](images/11.png) | wide | match | match | match | 0 / 0 |
| [12 · Money sent](images/12.png) | mobile | match | unknown | match | 3 / 0 |
| [13 · Payment summary](images/13.png) | night | different | different | different | 0 / 0 |
| [14 · Transfer receipt](images/14.png) | tilt | match | match | unknown | 0 / 1 |
| [15 · Wallet statement](images/15.png) | compact | different | unknown | different | 1 / 0 |
| [16 · Payment confirmation](images/16.png) | paper | match | unknown | match | 2 / 0 |
| [17 · Money movement](images/17.png) | blur | unknown | unknown | unknown | 1 / 1 |
| [18 · Transaction overview](images/18.png) | grid | different | different | unknown | 0 / 2 |
| [19 · Conversion details](images/19.png) | wide | unknown | unknown | unknown | 0 / 0 |
| [20 · Transfer details](images/20.png) | mobile | match | match | match | 0 / 0 |
| [21 · Quick payment](images/21.png) | compact | different | different | different | 0 / 0 |
| [22 · Cash transfer](images/22.png) | night | unknown | unknown | unknown | 0 / 1 |
| [23 · Closed position](images/23.png) | night | match / match | match / match | match / match | 0 / 0 |
| [24 · Order closed](images/24.png) | mobile | match / match | match / match | match / match | 1 / 0 |
| [25 · Simulated position](images/25.png) | paper | different / different | different / different | different / different | 0 / 0 |
| [26 · Realized result](images/26.png) | wide | match / different | match / different | match / different | 0 / 0 |
| [27 · Position report](images/27.png) | tilt | different / match | different / match | different / unknown | 0 / 1 |
| [28 · Trade details](images/28.png) | grid | match / match | match / match | unknown / unknown | 0 / 6 |
| [29 · Payout summary](images/29.png) | compact | match / different | match / different | match / different | 1 / 0 |
| [30 · Trading history](images/30.png) | night | unknown / unknown | unknown / unknown | unknown / unknown | 1 / 1 |
| [31 · Trading summary](images/31.png) | blur | different / match | different / match | different / match | 1 / 0 |
| [32 · Account history](images/32.png) | paper | unknown / unknown | unknown / unknown | unknown / unknown | 0 / 0 |
| [33 · Position closed](images/33.png) | mobile | match / match | match / match | match / match | 0 / 0 |

## What went wrong

- [Delivery bill](images/09.png). Both readers transcribed $4.00 shipping and a $2.00 handling fee. The shared parser treated “Delivery bill” and “Shipping” as competing labels, left shipping blank and asked for review. The charges add up to $100.60 against a printed $98.60. In a separate diagnostic, replacing only the heading with “Store bill” restored the charge. All scores retain the original miss.
- [Money sent](images/12.png). VisionPsy2 put the values ahead of their labels. The parser associated the fee with the amount and could not complete the check. OCR kept the pairs together. Layout-aware pairing is worth testing on fresh examples.
- [Trade details](images/28.png). OCR grouped adjacent column labels on one line, followed by their values on the next. The model preserved the pairs. A future OCR comparison could use text boxes to group values by column.

The sample is small, synthetic and restricted to one language and font. It includes 306–690 px widths, a dark theme, small text, blur, tilted documents and two-column layouts. It cannot establish accuracy on private screenshots, real transaction validity or fraud. The desktop reading used the pinned official checkpoint in CUDA FP16 on a GTX 1650 with sampling disabled and a 256-token cap. **The browser's quantized VisionPsy2 model was not tested here.** Browser OCR used the application's English Tesseract.js 7.0.0 scanner in Chromium 145. Desktop reads took 174.367 s plus 17.871 s loading. OCR took 16.299 s including worker setup. These single-run timings overlap on one machine and describe this setup only.

## Replay

From the repository root after `npm ci`, run the saved-output check offline. No model download, API key or GPU is needed. The checker verifies the input lock, model settings, raw capture digests and recorded results. Calculator changes that alter the scores fail the comparison.

```sh
node --import tsx tools/vision/investigate/benchmark/check.mjs
```

To repeat inference, prepare [the local checkpoint and Python environment](../README.md) and install Playwright Chromium. Choose an unused output folder. In PowerShell, run the commands below. On macOS or Linux substitute `.tmp/vision/bin/python` for the interpreter. Use `--model-dir` to select a local cache directory named for the pinned revision. The OCR runner temporarily serves the app on loopback port 4397.

```powershell
.tmp/vision/Scripts/python.exe -B tools/vision/investigate/benchmark/capture.py --out .tmp/benchmark/fresh/desktop.json
node tools/vision/investigate/benchmark/scan.mjs .tmp/benchmark/fresh/ocr.json
node --import tsx tools/vision/investigate/benchmark/check.mjs .tmp/benchmark/fresh .tmp/benchmark/fresh/results.json
```

Both readers always use the archived PNGs. To regenerate separate images, run `node tools/vision/investigate/benchmark/generate.mjs .tmp/benchmark/render`. Rendering and inference may vary across environments. Preserve the original captures for comparison.
