# Mirage Lens · Everyday Apps

## Three preselected refund checks

All inputs are fictional. Each **reading** links the unedited `vision` answer, independent OCR `raw`, line boxes, timing and image hash. These are the first three cases of the [second frozen run](tools/vision/investigate/refunds/round2/manifest.json). They share the same approval and first credit. Final decisions below use assisted review, including every disagreement. **No edits or confirmations** were used in any of these three cases or in either automatic comparison.

| Case and publishable inputs | Original responses | Expected and observed |
| --- | --- | --- |
| 01 · [Approval](tools/vision/investigate/refunds/round2/eval/001.png) and [first credit](tools/vision/investigate/refunds/round2/eval/002.png) | [Approval reading](tools/vision/investigate/refunds/round2/saved/eval/001.json) and [credit reading](tools/vision/investigate/refunds/round2/saved/eval/002.json) | Expected a ₹430 gap. OCR and assistance found ₹855 − ₹425 = ₹430. The model alone withheld the answer. |
| 02 · [Approval](tools/vision/investigate/refunds/round2/eval/001.png), [first credit](tools/vision/investigate/refunds/round2/eval/002.png) and [second credit](tools/vision/investigate/refunds/round2/eval/003.png) | [Approval](tools/vision/investigate/refunds/round2/saved/eval/001.json), [first](tools/vision/investigate/refunds/round2/saved/eval/002.json), [second](tools/vision/investigate/refunds/round2/saved/eval/003.json) | Expected zero. Distinct postings CX-462 and CX-274 for the same order and refund total ₹855. OCR and assistance found ₹0 outstanding. The model alone held. |
| 03 · [Approval](tools/vision/investigate/refunds/round2/eval/001.png), [first credit](tools/vision/investigate/refunds/round2/eval/002.png) and [clipped second amount](tools/vision/investigate/refunds/round2/eval/004.png) | [Approval](tools/vision/investigate/refunds/round2/saved/eval/001.json), [first](tools/vision/investigate/refunds/round2/saved/eval/002.json), [clipped](tools/vision/investigate/refunds/round2/saved/eval/004.json) | Expected review. All three held. OCR saw `INR 430.(`. VisionPsy2 printed both `INR 430.00` and `Amount: 0`. Assistance retained the ₹425 verified subtotal and requested a full right edge. No final gap. |

The approval response appended uncertainty markers. Clear OCR text can remain evidence when the model echoes that text with a separate question mark. A missing digit or disagreement cannot be repaired by balancing the account.

## Follow-up on the published app

The [live upload check](docs/VERIFICATION.md) reran all 26 packets after adding image-based rupee recognition. Default OCR on both Chromium and WebKit now gives the correct 19 amounts and seven required reviews without a manual edit. The three recovered cases shared one screenshot. This regression result uses previously seen cases. The original comparison below is unchanged.

## Which reader helped?

The first run caught a meaningful failure. [OCR misread a mask](tools/vision/investigate/refunds/saved/eval/039.json) as a valid posting ID. The model flagged the mask and assistance prevented an incorrect clearance. We preserved that result, hardened the parser and ran a fresh set of 40 images, using revised layouts in the same six families. **OCR won on the second set.** Assistance resolved fewer readable cases and added no correct decision over OCR on that set.

| Round 2 · 26 cases | Correct including holds | Readable completed | Necessary holds | Incorrect clearances | Median / p95 summed reader time |
| --- | ---: | ---: | ---: | ---: | ---: |
| OCR | 23/26 | 16/19 | 7/7 | 0 | 1.88 / 5.83 s |
| VisionPsy2 | 11/26 | 4/19 | 7/7 | 0 | 36.74 / 67.20 s |
| Assisted | 16/26 | 9/19 | 7/7 | 0 | 36.18 / 44.26 s |

These are replayed automatic decisions from fresh Chrome 159 runs on a Windows Ryzen 5 5600H using Android browser emulation. Official 490M GGUF, one CPU thread, cached model files. No physical phone, independent volunteers or real bank records were used in this refund study.

**Research request.** Preserve one record per visible row, the posting ID and explicit left/right clipping indicators. A partial amount should produce a literal unknown. Repeated amounts and lost IDs on [a two-row statement](tools/vision/investigate/refunds/round2/saved/eval/017.json) made otherwise useful readings difficult to link.

[Full comparison, links, failure analysis and commands](tools/vision/investigate/refunds/STUDY.md) · [Predictions and metrics](tools/vision/investigate/refunds/round2/results.json) · [Raw outputs](tools/vision/investigate/refunds/round2/saved/eval/) · [Initial comparison](tools/vision/investigate/refunds/results.json) · [Earlier December receipt studies](tools/vision/investigate/README.md)

Run `npm ci` and `npm run refund:check` for offline replay after installation. Select **Check a refund → Try example** for a different, development-only ₹400 case. All work here predates the January window.
