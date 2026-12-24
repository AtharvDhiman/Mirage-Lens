# Mirage Lens · Refund Investigator

**Track 01 · Everyday Apps · Draft for owner review, 24 December 2026.** All features and results described here predate the January event. Add dated event-week changes and verify links before filing. [Open the app](https://atharvdhiman.github.io/Mirage-Lens/#/refund) · [Source](https://github.com/AtharvDhiman/Mirage-Lens) · [Readiness](READINESS.md).

A shopper has a refund approval and several bank screenshots. Which credits reached the right account? How much remains unexplained? Lens inspects individual rows, shows why a posting counted or was excluded, and prepares a redacted question for the merchant. A ₹400 approval with a ₹250 credit and ₹150 marked *Initiated* still leaves ₹150 to check. If accounts conflict, the disputed credit contributes zero and the final gap stays hidden. Screenshots alone cannot establish settlement.

## 1. What model ran and how did you use it?

I used Tether AI Research’s official [QVAC VisionPsy2-490M GGUF](https://huggingface.co/qvac/VisionPsy2-490M-GGUF/tree/6cf5815fe06c87445e4870523d0d27b4225416c9) under Apache 2.0. The Q4_K_M-imat weights and Q8_0 projector run through wllama 4.1.0 in single-threaded CPU WebAssembly. Chrome 159 on a Windows Ryzen 5 5600H emulated a 390 × 844 Android browser. The separate WebGPU option uses an [independent 850M ONNX conversion](https://huggingface.co/cynthiateeters/VisionPsy2-850M-ONNX/tree/5ad0e427c20c9bb6b4c082f582412e0cdc16665b) by cynthiateeters. See [model files and licenses](../docs/NOTICES.md).

Tesseract.js 7 reads the text and its position. After opt-in, assisted review can ask up to four questions about uncertain pixels. One [exact prompt](../apps/web/src/lens/refund/routing.ts) is “What is the transaction status? Return the exact words around credited, including any future wording. Use ? if unreadable.” Lens tests the response against the row, heading, dates, references, direction and destination. The ledger calculates in integer paise. A model observation cannot override a conflicting recipient. A separate image-only mode transcribes the whole page and requires a manual check before accepting an apparent match.

## 2. Where are the results and what did the shopper learn?

[Start with the three cases](../RESULTS.md), then open the [40-case paired comparison](../tools/vision/investigate/refunds/round4/RESULTS.md) and [reproduction instructions](../tools/vision/investigate/refunds/STUDY.md). Upload both images of a pair using **Use my screenshots**. Choose **OCR only** or **Assisted review** and inspect **Why this row?**. The links below distinguish full-page model output from the selective reader’s final decision. No human edits were used in scoring. A selective capture with zero calls means OCR and document checks supplied the decision.

| Fictional input pair | Expected outcome | Original observations and decision |
| --- | --- | --- |
| 03 · [Approval](../tools/vision/investigate/refunds/round4/eval/720875.png) and [bank row](../tools/vision/investigate/refunds/round4/eval/694239.png) | Both show ₹388.50, but the destination differs. Count zero disputed credit and withhold the gap. | [OCR](../tools/vision/investigate/refunds/round4/captures/ocr-03.json) requested review. [Full-page model](../tools/vision/investigate/refunds/round4/captures/vision-03.json) copied two distinct accounts. [Assisted decision](../tools/vision/investigate/refunds/round4/captures/assisted-03.json). |
| 06 · [Approval](../tools/vision/investigate/refunds/round4/eval/566437.png) and [faint status](../tools/vision/investigate/refunds/round4/eval/629400.png) | The ₹439 posting is complete. Nothing remains outstanding. | [OCR](../tools/vision/investigate/refunds/round4/captures/ocr-06.json) held the case. [Full-page model](../tools/vision/investigate/refunds/round4/captures/vision-06.json) read “Status: Credited”. [Assisted decision and call trace](../tools/vision/investigate/refunds/round4/captures/assisted-06.json). |
| 39 · [Approval](../tools/vision/investigate/refunds/round4/eval/451640.png) and [conflicting order](../tools/vision/investigate/refunds/round4/eval/109156.png) | One refund reference appears with two different orders. Ask for evidence linking the posting to the approval before stating a gap. | [OCR](../tools/vision/investigate/refunds/round4/captures/ocr-39.json) gave a false shortfall. [Full-page model](../tools/vision/investigate/refunds/round4/captures/vision-39.json) returned different order IDs. [Assisted decision](../tools/vision/investigate/refunds/round4/captures/assisted-39.json). |

In the [follow-up](../tools/vision/investigate/refunds/followup/README.md) the reader held [the conflicting order](../tools/vision/investigate/refunds/followup/captures/assisted-39.json) and counted [the ₹694 posting](../tools/vision/investigate/refunds/followup/captures/assisted-21.json) once. Both improvements came from local evidence checks. Inspect the paired OCR and visual answers on the same files to see which decisions actually needed the model.

On the [original 30 known packets](../tools/vision/investigate/refunds/round3/RESULTS.md), both readers got 26 decisions and 24 strict evidence matches. The [fourth-round rerun](../tools/vision/investigate/refunds/round4/regression.json) got 30/30 on both measures for OCR and assisted review, including all eight required holds. Assisted median and p95 fell from 19.18 and 31.15 seconds to 2.25 and 5.22 seconds. Calls fell from 34 to zero. Improved OCR and routing explain this change. Use the separate 40-case results for model contribution and timing on cases that actually invoked it. These are fictional cases from project-authored layouts. Independent user and current physical phone results are pending.

## 3. Which difficult case should Research improve?

In case 39 the full-page model read the order IDs as PL-778 and PK-578 while repeating the same refund ID. The OCR workflow correctly excluded the credit but still reported ₹1,000.50 unaccounted for. I expected a review with no amount until the shopper supplied a matching statement. The decision error belongs to reconciliation. For Research, I would like source boxes on each returned field, including the heading and row linked to each ID, and an explicit unreadable marker for damaged characters. Those would help the app show the conflicting evidence and distinguish an unreadable reference from a genuinely different order.

### Prior work and ownership

December work includes the screenshot reader, samples, review and export, refund ledger, currency and amount checks, row inspection, recipient checks, selective model questions, studies and test tools. OpenAI Codex assisted development and verification. See [build history](../docs/BUILD_LOG.md), [setup](../README.md) and [privacy](../docs/PRIVACY.md). No account or submission action was taken.

## Archive · Earlier receipt-only draft and supporting evidence

# Mirage Lens · Spot the extra $6

**[VisionPsy Hackathon](https://dorahacks.io/hackathon/visionpsy/detail) · Everyday Apps · Pre-event draft**

[Try it](https://atharvdhiman.github.io/Mirage-Lens/) · [Watch the 108-second demo](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [Source](https://github.com/AtharvDhiman/Mirage-Lens) · [Reproduce results](../tools/vision/investigate/README.md)

A customer receives a screenshot of a receipt. The amount looks plausible and two readers agree on the total. But the store's own figures add up to $6 less. Mirage Lens helps people check that kind of discrepancy without sending the image to an external AI service. You can see where each value came from, zoom into a disputed line, ask the model about the image and export the calculations.

## 1. What ran and how?

The [desktop experiment](../tools/vision/investigate/README.md) uses [qvac/VisionPsy2-850M](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) on an NVIDIA GTX 1650 with CUDA FP16. The [run record](../tools/vision/investigate/run.json) includes version pins, hardware, exact prompts, crop coordinates and decoded follow-ups. The first request supplies only the image and this instruction.

> Read this screenshot as plain text. Copy each visible label and its value on one line. Keep signs, decimal places, currency and percent symbols. Use ? for missing digits. Do not calculate or guess. No markdown.

The gallery starts with saved desktop answers. A new upload starts with local Tesseract.js OCR for text and line positions. **Read with VisionPsy2** runs the model on demand. **Auto-read with VisionPsy2 → Read and enable** reads the current image, then runs OCR followed by VisionPsy2 on new uploads. The first download depends on the device.

| Live reader | Model and execution |
| --- | --- |
| **Live 490M** on mobile | The [mobile worker](../tools/vision/vision-worker-mobile.mjs) runs the official [qvac/VisionPsy2-490M-GGUF](https://huggingface.co/qvac/VisionPsy2-490M-GGUF/tree/6cf5815fe06c87445e4870523d0d27b4225416c9) with Q4_K_M-imat weights and the Q8_0 vision projector. Single-threaded CPU WebAssembly via wllama 4.1.0 and llama.cpp. About 358 MB of model files plus up to 17 MB of runtime files. |
| **Live 850M** on desktop | The [WebGPU worker](../tools/vision/vision-worker.mjs) runs the [independent ONNX conversion by cynthiateeters](https://huggingface.co/cynthiateeters/VisionPsy2-850M-ONNX/tree/5ad0e427c20c9bb6b4c082f582412e0cdc16665b) with Transformers.js and ONNX Runtime Web. Requires shader-f16. About 810 MB of weights plus 28 MB of runtime files. |

The browser fetches weights from Hugging Face on opt-in. **Recheck with VisionPsy2** uses a selected crop. **Ask VisionPsy2** uses the image and question. Both run in the local worker using [separate prompts](../apps/web/src/lens/investigation.ts). See [setup and hardware](../README.md#reproduce) and [third-party notices](../docs/NOTICES.md#screenshot-reading).

The [calculator](../apps/web/src/lens/audit.ts) separately checks labeled amounts using fixed-point arithmetic. A user can correct fields with the source in view. The app preserves original readings. A model answer to a follow-up question never silently overwrites the evidence.

## 2. What task did the person complete?

This December walkthrough uses fictional records. It demonstrates the review steps. Independent volunteer completion has yet to be measured.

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

The [33-image comparison](../tools/vision/investigate/benchmark/README.md) covers 11 receipts, 11 transfers and 11 trades. With the same calculator, the desktop model gave 29 correct outcomes versus 27 for Tesseract. Both withheld a verdict in all seven deliberately ambiguous cases. Of 26 solvable images the model resolved 22 and OCR resolved 20. [A separate browser run](../docs/VERIFICATION.md) on a two-column upload took 308.4 seconds including the first model download. The reviewer then confirmed the figures without edits. The video shortens the waiting time.

The [original outputs](../tools/vision/investigate/answers.json) preserve all four cases. No manual corrections were made in scoring. The desktop run recovered all 16 fully visible target values on these controlled examples. All five expected decisions were reproduced, including the unknown result. [Separate layout tests](../tools/vision/investigate/stress/README.md) compare the readers on additional inputs.

## 3. What went wrong?

On the second receipt the right edge cuts through the total. We expected the model to abstain. The first transcription preserved uncertainty. Asked directly, it invented $55.00. Shown just the row, it gave $5. The raw responses are available in the app and [run record](../tools/vision/investigate/run.json). Consistent abstention across prompts and explicit support for partially visible digits would make these decisions safer.

The app checks arithmetic on a limited set of English labels. A screenshot cannot prove a payment, trading outcome or image authenticity. Real-world accuracy remains unmeasured.

## Additional pre-event evidence

**The missing cent.** On [transfer 017](../tools/vision/investigate/fieldtest/images/017.png), OCR copied `$0.71` as `$0.7`. That made a $317.49 charge look right in the raw calculation. The [850M WebGPU reading](../tools/vision/investigate/fieldtest/cent.json) retained the digit. [Live 490M on a physical Android phone](../docs/VERIFICATION.md) also retained it, but Lens initially grouped four amounts into one field. After the parser change and visual confirmation on the phone, the calculated **$317.50** differed from the printed **$317.49** by one cent.

**What the model added and missed.** The [108-image study](../tools/vision/investigate/fieldtest/README.md) used fictional English documents in 12 layouts. On 12 preselected examples the WebGPU 850M model paired 44/51 visible values correctly and OCR paired 41/51. With the same calculator and no human edits, the model gave 9/12 correct document decisions and OCR gave 10/12, including four appropriate holds each. OCR made one false match.

**Automatic decisions before review.** At the [December audit baseline 0a12206d](https://github.com/AtharvDhiman/Mirage-Lens/tree/0a12206d865b1fd093538bb849fc4724ce5f8957), [default uploads](../tools/vision/investigate/fieldtest/uploads.json) yielded 48 correct decisions and 60 holds, including 42 readable images. On the same 12 study IDs, OCR alone correctly resolved 4/8 readable records. With live 490M on a PC emulating Android, Lens resolved 2/8. Both paths held all four ambiguous images. Neither made a wrong automatic decision on this subset.

**A mistaken confirmation.** On [099](../tools/vision/investigate/fieldtest/images/099.png) only `$206.` was visible. The 490M model guessed the cents. At the audit baseline, a scripted document-level confirmation changed a hold into an unsupported match. This exposed the need to check the disputed field separately. The [mobile study](../tools/vision/investigate/fieldtest/mobile/README.md) distinguishes the original runs from later regression checks on these known images.

## Prior work and credits

The simulator, scorecard reader, initial UI and report came from [Mirage](https://github.com/AtharvDhiman/Mirage/tree/e5714591dbdb0dc70ba89e6c495dc369e90edf70). Pre-event Lens work includes the investigation workspace, calculator, questions, crops, two-document comparison, OCR, both model workers, automatic reads, parsing and review safeguards, reports, fixtures, studies, [volunteer protocols](USABILITY.md), [local review metrics](../docs/REVIEW-METRICS.md), website and December video. The 108-second rehearsal predates the 108-image study and mobile release.

Tether AI Research supplied the QVAC models. The desktop browser conversion is by cynthiateeters. The mobile browser uses [wllama](https://github.com/ngxson/wllama) and [llama.cpp](https://github.com/ggml-org/llama.cpp). OpenAI Codex assisted with code, design, evaluation and video production.

**Before filing**, document the actual event-week changes, source links, contributors and roles, fresh results and final video. See [the January checklist](READINESS.md).
