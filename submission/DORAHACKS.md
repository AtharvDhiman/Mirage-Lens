# Mirage Lens · Refund Investigator

**Everyday Apps · Owner review draft, 24 December 2026.** All work below predates the published January event. Add the actual event-week work, dates and tested public links before filing. The local build contains selective row reading. The [public prototype](https://atharvdhiman.github.io/Mirage-Lens/#/refund) is the earlier currency-recognition release.

## 1. What ran and how?

I used the official qvac/VisionPsy2-490M-GGUF checkpoint at `6cf5815fe06c87445e4870523d0d27b4225416c9`, Q4_K_M-imat weights and Q8_0 projector, with wllama 4.1.0 and single-threaded WebAssembly. Chrome 159 on a Windows Ryzen 5 5600H emulated a 390 × 844 Android browser. A separate desktop subset used the cynthiateeters/VisionPsy2-850M-ONNX conversion at `5ad0e427c20c9bb6b4c082f582412e0cdc16665b` with WebGPU. These are computer measurements.

Tesseract.js 7 reads the words and their positions. The visual reader checks original pixels after consent. One [question](../apps/web/src/lens/refund/routing.ts) was “What is the transaction status? Return the exact words around credited, including any future wording.” A separate mode uses only VisionPsy2 for full-page transcription. The deterministic ledger checks references, dates, directions, currency, reversals and integer paise. Playwright observes the production upload, decision and export. The [research guide](../tools/vision/investigate/refunds/STUDY.md) includes model settings, all prompts, per-packet evidence and reproducible commands.

## 2. What task did the person complete?

A shopper compares a refund approval with statement screenshots, finds the remaining amount and prepares a redacted question for the merchant. In the built-in fictional case, ₹400 was approved, ₹250 was credited and ₹150 was only initiated. An additional resized copy leaves ₹150 outstanding. A later confirmed ₹150 posting closes the gap. The shopper can open **Why this row?**, compare the crop to its full page, review the status, correct a field, undo an edit and save a printable summary. Lens cannot establish settlement.

In an automatic [development example](../tools/vision/investigate/refunds/round3/development-captures/assisted-06.json), OCR missed a low-contrast status beside a visible posting ID and amount. VisionPsy2 read CREDITED and resolved the ₹740 case. In the pending variant the model correctly left ₹740 outstanding. These two cases informed development and are excluded from the final score.

## 3. What went wrong?

On the separate 30-packet evaluation, assisted mode made 26 correct decisions, including all eight required holds, and 24 had the correct supporting evidence. Four readable cases still needed review. On those same pixels the strong OCR control had the same results, with no decision wins or losses from adding VisionPsy2. The model alone got 23/30 decisions right and gave one false shortfall when it separated posting IDs from amounts. The benefit of the targeted design over the earlier whole-page flow was different. On six preselected packets it reduced median end-to-end time from 32.31 to 12.72 seconds while correct decisions rose from four to six. Calls fell from 14 to seven. This measures workflow time, including skipped calls and renewed workers. See [results and all three examples](../RESULTS.md), [the scorecard](../tools/vision/investigate/refunds/round3/RESULTS.md) and [the complete answers](../tools/vision/investigate/refunds/round3/captures/). There were no human corrections in the scoring run. No independent usability result or physical handset measurement is claimed.

A status word can be correct while an amount, direction or ID is missing. A repeated model line can look like another payment. I would ask the model team for per-field bounding boxes, literal column headings, explicit empty cells and a distinct unreadable marker for a damaged edge or masked identifier. Users should see why a disputed subtotal was withheld.

### Reuse and ownership

The December prototype already included a local screenshot reader, saved samples, review, export, the multi-page refund investigation, currency checks and selective reading. OpenAI Codex assisted development and verification. Fictional screens were created for this project. See [history](../docs/BUILD_LOG.md), [installation](../README.md), [privacy](../docs/PRIVACY.md) and [pending steps](READINESS.md). No account or public submission action was taken.

## Earlier receipt-only draft and supporting evidence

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
