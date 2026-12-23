# Mirage Lens · Refund Investigator

**Everyday Apps · Owner review draft · 23 December 2026.** The [public prototype](https://atharvdhiman.github.io/Mirage-Lens/#/refund) is available for testing. Include the actual event-week improvement and updated measurements before filing. Registration and submission are separate steps.

### What it does

I built a local screenshot investigator for shoppers trying to match a refund promise to their statement. Mirage Lens separates an approval from actual credits, follows individual installments, flags missing evidence and explains every excluded row. A shopper can review the original source, correct the reader and save a redacted summary or copy a question for the merchant. The app cannot verify settlement.

### Model and setup

I tested the official QVAC VisionPsy2-490M-GGUF revision `6cf5815fe06c87445e4870523d0d27b4225416c9` with Q4_K_M-imat weights and a Q8_0 projector. Chrome 159 on Windows used Android browser emulation on a Ryzen 5 5600H, wllama 4.1.0 and single-threaded CPU WebAssembly. Tesseract.js 7 provided an independent baseline. The [worker](../tools/vision/vision-worker-mobile.mjs) sends the image first with a [literal transcription prompt](../apps/web/src/lens/refund/prompts.ts). OCR, model-only and assisted outputs go through the same typed parser and exact paise calculation. The optional desktop browser path uses a separate independent 850M WebGPU conversion. These refund scores correspond to 490M.

### Results and reproducibility

See [RESULTS.md](../RESULTS.md) in the project root. Run `npm ci`, `npm run refund:check` and `npm run dev -- --open /#/refund`. The [full study](../tools/vision/investigate/refunds/STUDY.md) includes images, raw answers, commands, measured runtime and both frozen comparisons. On the second 26 synthetic cases, OCR made 23 correct decisions, the model alone made 11 and assistance made 16, including seven necessary holds for each. Assistance completed nine of 19 readable packets. OCR remains the default. No manual corrections are counted as automatic successes. After the comparison, I added a pixel check for ₹ when OCR reports ¥. A [fresh public browser run](../docs/VERIFICATION.md) on the same known set returned 19 correct amounts and seven necessary reviews in each of Chromium and WebKit. This is a regression result for the OCR workflow. The original model scores still stand.

### Difficult case and research feedback

In the first study OCR accepted a masked posting ID and incorrectly closed a refund. VisionPsy2 preserved the mask and the assisted workflow stopped that clearance. I then added a general placeholder check. On a fresh cropped entry the model supplied full digits and repeated an amount even though the right edge was missing. The app withheld the result. I would like row-level outputs with preserved identifiers, explicit truncation markers and a single grounded value per visible transaction.

### Credits and history

The source project is maintained under [AtharvDhiman](https://github.com/AtharvDhiman/Mirage-Lens). OpenAI Codex assisted with implementation, review, testing and documentation. Tether AI Research provided the QVAC checkpoints, cynthiateeters contributed the independent browser conversion and the runtime uses open-source OCR, wllama and llama.cpp. See [credits](../docs/NOTICES.md), [history](../docs/BUILD_LOG.md), [desktop](refund-desktop.png) and [mobile emulation](refund-mobile.png). This prototype reused the earlier Lens workers, static build and screenshot tools. Its multi-image ledger, comparison sets, privacy exports and tests were built in December. The owner will supply the final video link and confirm contributors.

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
