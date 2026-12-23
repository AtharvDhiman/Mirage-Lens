# Mirage Lens · Spot the extra $6

**[VisionPsy Hackathon](https://dorahacks.io/hackathon/visionpsy/detail) · Everyday Apps · Pre-event draft**

[Try it](https://atharvdhiman.github.io/Mirage-Lens/) · [Watch the 108-second demo](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [Source](https://github.com/AtharvDhiman/Mirage-Lens) · [Reproduce results](../tools/vision/investigate/README.md)

A customer receives a screenshot of a receipt. The amount looks plausible and two readers agree on the total. But the store's own figures add up to $6 less. Mirage Lens helps people check that kind of discrepancy without sending the image to an external AI service. You can see where each value came from, zoom into a disputed line, ask the model about the image and export the calculations.

## 1. What ran and how?

The [desktop experiment](../tools/vision/investigate/README.md) uses [qvac/VisionPsy2-850M](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) on an NVIDIA GTX 1650 with CUDA FP16. The [run record](../tools/vision/investigate/run.json) includes version pins, hardware, exact prompts, crop coordinates and decoded follow-ups. The first request supplies only the image and this instruction.

> Read this screenshot as plain text. Copy each visible label and its value on one line. Keep signs, decimal places, currency and percent symbols. Use ? for missing digits. Do not calculate or guess. No markdown.

The live site displays the recorded desktop response for each built-in example. Uploads start with a local Tesseract scan for fast text and bounding boxes. **Read with VisionPsy2** explicitly loads a pinned independent WebGPU conversion. **Recheck with VisionPsy2** sends a selected crop to the in-browser model. **Ask VisionPsy2** sends the image and question to the same local worker in a fresh context.

The [calculator](../apps/web/src/lens/audit.ts) separately checks labeled amounts using fixed-point arithmetic. A user can correct fields with the source in view. The app preserves original readings. A model answer to a follow-up question never silently overwrites the evidence.

## 2. What task did the person complete?

1. Open **Receipt**, inspect the original response, and compare VisionPsy2 with OCR. Select **Total** and inspect that row on the image. Both readers read $135.60. The listed subtotal, tax and discount add up to $129.60.
2. Choose **Does the math add up?** to inspect the calculation from reviewed fields. Download a report with the original amount, calculation and any edits. Include raw output only after checking for private information.
3. Switch to **Cropped total** to see why the app sometimes has to leave the result unresolved. Try **Transfer** for a match and **Trade** for a partially inconsistent claim.

| Input | Visible evidence and answer | Decision |
| --- | --- | --- |
| [Receipt](../tools/vision/investigate/receipt.png) | $128.00 subtotal, $9.60 tax, $8.00 discount, $135.60 total | $6 difference |
| [Transfer](../tools/vision/investigate/transfer.png) | $250.00 amount, $1.25 fee, $251.25 debit | Arithmetic agrees |
| [Trade](../tools/vision/investigate/trade.png) | Long, $125 entry, $140 exit, 8 units, $120 profit, 18% return | Profit agrees. Simple return is 12%. |
| [Cropped receipt](../tools/vision/investigate/cropped.png) | Raw total ends in `$5?` | Blank after parsing. Needs an uncropped source. |

**A second task.** Two individual transfers show the same $250.00 amount. The first fee is $1.25 and the second is $3.25. Each calculation is internally consistent. Once the user confirms the fictional records correspond, Lens shows a $2.00 change in both the fee and debit. [See the comparison](ASSETS/pair.png) and [watch the export](https://atharvdhiman.github.io/Mirage-Lens/demo/#pair). If one reader misses a financial field, Lens asks for review. It never averages amounts.

The [33-image comparison](../tools/vision/investigate/benchmark/README.md) covers 11 receipts, 11 transfers and 11 trades. With the same calculator, the desktop model gave 29 correct outcomes versus 27 for Tesseract. Both withheld a verdict in all seven deliberately ambiguous cases. Of 26 solvable images the model resolved 22 and OCR resolved 20. [An independent browser run](../docs/VERIFICATION.md) documents a fresh two-column upload, 308.4 seconds including the initial download and manual review. The video shortens the waiting time.

The [original outputs](../tools/vision/investigate/answers.json) preserve all four cases. No manual corrections were made in scoring. The desktop run recovered all 16 fully visible target values on these controlled examples. All five expected decisions were reproduced, including the unknown result. [Separate layout tests](../tools/vision/investigate/stress/README.md) compare the readers on additional inputs.

## 3. What went wrong?

On the second receipt the right edge cuts through the total. We expected the model to abstain. The first transcription preserved uncertainty. Asked directly, it invented $55.00. Shown just the row, it gave $5. The raw responses are available in the app and [run record](../tools/vision/investigate/run.json). Consistent abstention across prompts and explicit support for partially visible digits would make these decisions safer.

The app checks arithmetic on a limited set of English labels. A screenshot cannot prove a payment, trading outcome or image authenticity. Real-world accuracy remains unmeasured.

## Additional pre-event evidence

[108 fictional images](../tools/vision/investigate/fieldtest/README.md) span 12 layouts. We froze a 12-image subset for the browser VisionPsy2 comparison. In [one transfer](../tools/vision/investigate/fieldtest/images/017.png), a lost tax digit turned a one-cent discrepancy into a false match. The [unedited readings](../tools/vision/investigate/fieldtest/cent.json) show the model retaining the digit. Lens now requires a field-level correction or re-entry for this ambiguity. The revised safety check was developed after we saw the failure. Treat the replay as a regression test.

On those same 12 images, VisionPsy2 paired 44/51 values with the right label and OCR paired 41/51. The original calculator returned 9/12 correct verdicts with the browser model and 10/12 with OCR. OCR made one false match. Both readers held all four ambiguous examples. In a [separate fresh upload test](../tools/vision/investigate/fieldtest/uploads.json) with the revised safeguards, Lens made 48 correct automatic decisions and asked for review on the other 60 images, including 42 readable ones. Results apply to these synthetic fixtures only.

The one-cent comparison, upload automation, 108-image study, compact phone setting, [volunteer exercise](USABILITY.md) and [local review metrics](../docs/REVIEW-METRICS.md) were all developed before January. No volunteer results are included.

## Prior work and credits

The simulator, scorecard reader, initial UI and report came from [Mirage](https://github.com/AtharvDhiman/Mirage/tree/e5714591dbdb0dc70ba89e6c495dc369e90edf70). The separate Lens repository, investigation workflow, two-document comparison, usability challenge, example images, benchmarks, WebGPU worker, local calculator, reports and demo all predate January. QVAC supplied the model. The browser version uses the conversion by [cynthiateeters](https://huggingface.co/cynthiateeters/VisionPsy2-850M-ONNX). OpenAI Codex assisted with code, design, evaluation and video production.

**Before filing**, document the actual event-week changes, source links, contributors and roles, fresh results and final video. See [the January checklist](READINESS.md).
