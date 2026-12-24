# Mirage Lens

**Did the store send the whole refund?** A ₹400 approval, ₹250 credit and ₹150 marked *Initiated* still leave ₹150 to check. Select a statement row to see the evidence. Lens compares the documents you provide. It cannot establish that a bank settled a transfer.

[Three cases and results](RESULTS.md) · [Repeat the studies](tools/vision/investigate/refunds/STUDY.md) · [Desktop row](submission/row-review-desktop.png) · [Narrow row](submission/row-review-mobile.png) · [Privacy](docs/PRIVACY.md) · [Open Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund)

**Did the credit go to the right place?** Open [Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund) and select **Use my screenshots**. Add an approval and the corresponding bank posting. Look at **Why this row?** for the reference, amount, direction and excluded balance. A shared amount or the same last four digits cannot prove who received the money. A generic bank label only verifies the method. If two visible account numbers or UPI addresses differ, the disputed credit contributes zero and the app withholds the gap.

Use **OCR only** for a first pass. **Assisted review** can ask VisionPsy2 about an unresolved field locally. A separate checkbox requests a second look at a clear transfer. **VisionPsy2 only** requires manual checks before an apparent match can clear. See the [40-case comparison](tools/vision/investigate/refunds/round4/RESULTS.md) and [what was tested](docs/VERIFICATION.md). All December work predates the January event.

### Try a real on-device comparison

On [Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund), choose **Investigate a faint status**. Both fictional pages are read from pixels. Inspect the status, then choose **Compare with VisionPsy2**. If you have unmetered Wi-Fi, opt in and choose **Read all pages**. The 490M CPU reader works without WebGPU. The first download can take about 375 MB. The page shows the OCR result beside the current review when a visual question is answered. Clear the case and try **Faint status B** for a different outcome. These practice images come from the development set.

[Follow-up on both previously missed cases](tools/vision/investigate/refunds/followup/README.md) · [Inspect the original study](tools/vision/investigate/refunds/round4/RESULTS.md)

### Try two fictional cases

[Volunteer study](https://atharvdhiman.github.io/Mirage-Lens/#/refund/study) · [Test your device](https://atharvdhiman.github.io/Mirage-Lens/#/refund/device) · [Private return instructions](submission/USABILITY.md)

<img src="tools/vision/investigate/refunds/pilot/study.png" width="164" height="164" alt="QR code for the voluntary comparison study">

Participation is optional. Use the fictional examples provided. Check the download size before enabling the model. You can stop at any time. No answer is sent automatically. Do not post a private result in an issue.

In the initial study of 40 fictional cases, assisted review scored **38/40** on both decisions and supporting evidence. OCR and the disabled-response control each scored 31/40. Seven faint statuses accounted for all seven wins. The reader held a readable reference and displayed a gap on a disputed order. [Inspect both misses and the seven wins](RESULTS.md).

In the earlier [30-packet study](tools/vision/investigate/refunds/round3/RESULTS.md) both OCR and assisted review got 26 decisions and 24 strict evidence matches. All eight required holds were preserved. Four readable cases still needed review. The current reader rechecks these images separately. Its regression scores are distinct from performance on new material.

### Start locally

Use Node 22.13+ on 22.x or Node 24.x. The release was built on Node 22.19.0 with npm 11.6.2.

```sh
npm ci
npm run dev -- --open /#/refund
```

Or open the local Vite address and choose **Check a refund → Try example**. Select ₹150 initiated to see the source, the approximate OCR line and **Original reader answers**. The example uses saved VisionPsy2 and OCR outputs, re-parsed locally. Add a resized copy, undo it, then **Add posted ₹150**. The earlier status is superseded and both credits have links. Try a different order or cropped amount from a reset example. A matching, clearer posting can be linked under **Review links and clearer copies**. Only the documents are compared. This cannot establish that money moved.

**Use my screenshots** accepts English INR PNG/JPEG files by picker, drop or paste. Up to 12 pages, 4 MiB and 8 MP each, 32 MiB total, 16 records per page. Hide unrelated details first. Keep labels, complete amounts, destination, order/refund references and distinct posting IDs visible. Check each source before using the summary. A tax, item price or running balance cannot stand in for an approval. Ambiguous statuses, hidden digits, unsupported currencies and conflicting identities need review. Edit fields with the image open, use Undo, then copy a merchant question or download anonymized JSON and printable HTML. The reports retain amounts. Clearing or leaving the route discards the in-memory case. Downloads and clipboard copies are yours to manage.

**Rupee recognition.** When the English OCR reader returns ¥ on an amount line, Lens inspects the original pixels for the two bars and diagonal leg of ₹. It checks the printed digits and punctuation against the row layout. Weak readings need a matching second crop. The original OCR text remains available under **Original reader answers**. Genuine foreign currency and ambiguous marks still require review.

**If a currency looks wrong**, select the affected page and compare **Amount** to the original. Only when the original clearly shows rupees, type the full amount with the INR prefix under **Corrected amount** and choose **Apply correction**. Keep a genuinely different currency under review. The [live checks](docs/VERIFICATION.md) include both situations.

**New reads.** OCR starts by default. Select Assisted review or VisionPsy2 only and explicitly allow the model. Choose Read all pages for a full re-read. All pages receive OCR first in assisted mode. The reader selects up to four close-ups, with one automatic question per selected row. Open **Compare reads** to check calls and skips, then **Why this row?** to inspect the crop, heading, excluded balance and original answer. A targeted answer can resolve a printed badge or identify a conflict. It cannot fill hidden digits. A changed source needs fresh review. Undo restores prior edits. Use OCR or manual review after a timeout. No fallback downloads a different model. Serve the site for live readers. The standalone `dist/Mirage.html#/refund` supports the saved example and manual checks without a network.

**Reader pins.** Tesseract.js 7.0.0 provides independent English text and row positions. The measured path is official [490M GGUF](https://huggingface.co/qvac/VisionPsy2-490M-GGUF/tree/6cf5815fe06c87445e4870523d0d27b4225416c9), Q4_K_M-imat with Q8_0 projection on wllama 4.1.0, single-threaded CPU WASM. Mobile first use can fetch about 358 MB of weights and 17 MB of runtime. Refund Investigator also offers 490M on desktop. The desktop default uses the [independent 850M ONNX conversion](https://huggingface.co/cynthiateeters/VisionPsy2-850M-ONNX/tree/5ad0e427c20c9bb6b4c082f582412e0cdc16665b) on WebGPU with shader-f16, q4f16 decoder and embeddings, FP16 vision, Transformers.js 4.3.2, about 810 MB plus 28 MB. Use Wi-Fi. Hugging Face receives asset requests only. Cached weights may be evicted. The [versioned prompts](apps/web/src/lens/refund/prompts.ts) and fixed worker do no arithmetic. The [reconciler](apps/web/src/lens/refund/reconcile.ts) uses typed links and integer paise. The earlier official 850M CUDA study is separate.

**Verification.** `npm run refund:check` replays saved outputs with no network, GPU or model installation. See [the study](tools/vision/investigate/refunds/STUDY.md) for fresh model commands, per-case instructions, warm times and misses. `npm run check` includes all application tests. [Release instructions](docs/DEPLOY.md) cover the standalone page, source archive and nested local preview.

The earlier rupee-recognition prototype went live on 23 December 2026. Choose **Try example** for a saved case or **Use my screenshots** for a fresh read. See [live verification](docs/VERIFICATION.md) for the tested release and limitations. Hackathon submission is still pending.

## Earlier receipt investigation

**Can you spot the extra $6 on this receipt?** Two readers agree on the printed total of $135.60. The charges add up to $129.60.

[Try Mirage Lens](https://atharvdhiman.github.io/Mirage-Lens/) · [Watch the 108-second walkthrough](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [108-image study](tools/vision/investigate/fieldtest/README.md) · [Inspect 33 labeled cases](tools/vision/investigate/benchmark/README.md) · [Run 12 checks on your device](https://atharvdhiman.github.io/Mirage-Lens/check/) · [Mobile view](submission/ASSETS/investigator-mobile.png)

[![Mirage Lens highlighting the receipt total and independently checking the arithmetic](submission/ASSETS/investigator.png)](https://atharvdhiman.github.io/Mirage-Lens/)

Lens helps someone reviewing a receipt, transfer confirmation or closed trade check what a screenshot actually says. QVAC VisionPsy2 reads the pixels. A second pass can read just one area or answer a question. An independent calculator shows which figures agree, which differ and which remain unreadable.

## When should the reader stop?

On the [new upload and mobile checks](tools/vision/investigate/fieldtest/mobile/README.md), Lens automatically resolved 68 of 90 readable uploads, up from 48. It held all 18 ambiguous inputs. On a separate 12-image subset, the opt-in mobile model plus reviewer resolved 5 of 8 readable cases, up from 2. The updated text scan alone resolved 7 of those 8. The model is particularly useful when you need to inspect a disputed line. These are pre-event regression tests on familiar fictional examples, with the mobile model running on a PC under an Android browser profile.

In **108-image study**, try **Scan hidden price 099**. A masked amount must remain unresolved even when the reader fills in plausible cents. Only re-enter an amount from a complete original. On **Scan receipt 034**, compare the four separately labeled figures, even when the model places them on one line.

## Can a missing cent hide a discrepancy?

Open **108-image study**. On the [same fictional transfer](tools/vision/investigate/fieldtest/images/017.png), OCR copied $0.71 as $0.7. The independent WebGPU conversion of VisionPsy2 read $0.71. That changes the expected total from $317.49 to $317.50. The app now asks for the short amount to be re-entered before it can clear a check. Inspect both original outputs or select **Scan this example** to run OCR again. Results can vary by device.

- **Automatic AI.** Choose **Auto-read with VisionPsy2**, inspect the download notice and select **Read and enable**. After a successful read, both new A and B uploads get local OCR followed by AI. Stopping, releasing, clearing or leaving resets the mode. No model download starts on a fresh page until you opt in.
- **Phones.** Android and iOS use [QVAC VisionPsy2-490M](https://huggingface.co/qvac/VisionPsy2-490M-GGUF/tree/6cf5815fe06c87445e4870523d0d27b4225416c9) through [wllama](https://github.com/ngxson/wllama) on the CPU. Choose **Auto-read with VisionPsy2 → Read and enable** on Wi-Fi. Keep the tab visible. A successful new model read is marked **Live 490M**. The original image and OCR stay separate from the AI copy. Desktop WebGPU and the recorded 850M studies use a different model. Performance and results can differ.
- **Evaluation.** Download [review metrics](docs/REVIEW-METRICS.md) for image A separately from the normal report. Use the [volunteer protocol](submission/USABILITY.md) for a randomized exercise without personal screenshots. Nothing is submitted automatically. No independent human outcomes are claimed.

## Try it in a minute

1. Open **Receipt**. Choose **Original reader output** to see the untouched model response. Select **Total** to locate the figure. Compare the printed amount with the sum of the subtotal, tax and discount. Edit a field to see the calculation change and choose **Undo edits** to restore it.
2. Choose **Cropped total**. The first transcription ends in `$5?`. When asked about the same pixels, the model invented a more precise amount. Open **Where the model went wrong**. The total stays unresolved even after a focused read.
3. Check **Transfer** and **Trade**. The debit adds up. The trade's profit agrees, but the return shows 18% where the simple calculation gives 12%. The [evaluation](tools/vision/investigate/README.md) includes inputs, original answers, prompts, corrections, timings and failure analysis.
4. Upload, paste or drop a cropped English PNG or JPEG within 4 MiB and 8 megapixels. **Read with VisionPsy2** runs the visual model on demand. **Compare readers** shows unedited values. Choose a highlighted row or **Select area** and **Recheck with VisionPsy2**. The second answer never silently replaces your fields.
5. **Ask your screenshot** accepts free-text questions about the image. **Use reviewed fields** answers supported lookup and arithmetic questions locally. Download the printable report. Including identifying fields, raw text and question history is optional.

6. Choose **Compare screenshots → Try example pair**. Each transfer adds up in isolation. After confirming the fictional records belong together, look at the fee in B. It rose from $1.25 to $3.25. The debit moved by exactly the same $2.00. Use **Save comparison** to keep a text report.
7. With your own image open, choose **Compare screenshots → Upload screenshot B**. Check both references and dates before linking records. A stays in the main reviewer. B has its own optional VisionPsy2 read, original output, corrections and undo. Replacing A starts a fresh case. Switching readers resets edits.

[![A transfer confirmation and a statement disagree by two dollars](submission/ASSETS/pair.png)](https://atharvdhiman.github.io/Mirage-Lens/demo/#pair)

## Why use the model?

On **[33 newly labeled fictional screenshots](tools/vision/investigate/benchmark/README.md)**, VisionPsy2 on desktop plus the calculator got **29/33** expected outcomes. Browser OCR plus the same calculator got **27/33**. This counts seven deliberately unresolvable cases. Among the 26 solvable screenshots the readers resolved 22 and 20 respectively. Neither incorrectly cleared an inconsistent screenshot in this set. Both asked for review on a delivery bill. Three transfers were easier for OCR. These are single-reader benchmarks. The interactive app adds a separate check for disagreements.

In [one browser run](docs/VERIFICATION.md) on the [two-column image](tools/vision/investigate/stress/columns.png), the live WebGPU model recovered all four pairs. The initial download and generation took 308.4 seconds on the test machine. **Watch [the actual run](https://atharvdhiman.github.io/Mirage-Lens/demo/#layout)** with the wait shortened or start with the local text scan. The example gallery uses clearly labeled saved answers.

On [three additional fictional layouts](tools/vision/investigate/stress/README.md), both readers found all 11 dollar amounts. VisionPsy2 paired 11 with the correct labels and OCR paired 7. The difference came from one two-column receipt. OCR ran faster and kept the fictional notice on all three images. Choose **Why VisionPsy2?** to see the original readings and the calculator outcomes. These results describe only the supplied layouts.

## What runs on the device

| Feature | Implementation |
| --- | --- |
| Saved AI | Recorded [QVAC VisionPsy2-850M](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) desktop responses to the supplied fictional images. No model download needed. |
| Automatic scan | Tesseract.js reads new images locally, provides line locations and supplies an independent reading. Highlights locate evidence and can be inaccurate. |
| Mobile live AI | 358 MB of model files plus up to 17 MB of runtime on first use. Pinned Q4_K_M-imat weights and Q8 projector. Single-threaded WebAssembly, no WebGPU required. |
| Desktop live AI | A compatible WebGPU browser with shader-f16 runs a [pinned independent ONNX conversion](https://huggingface.co/cynthiateeters/VisionPsy2-850M-ONNX/tree/5ad0e427c20c9bb6b4c082f582412e0cdc16665b). First use requires about 810 MB of weights plus 28 MB of runtime downloads. Allow several minutes on slower hardware. |
| Focused reads and questions | The tab reuses loaded model weights across images. Each new prompt runs independently. Up to 12 identical crop or question results can be reused in the same case. Replacing an image drops that case. Stop, clear, release or leave the workspace to close the worker. |
| Arithmetic | [The checker](apps/web/src/lens/audit.ts) uses fixed-point arithmetic on visible or edited fields. The calculated result never supplies a missing input. |

No camera, wallet, paid service, API key or sign-in is required. Images and questions stay on the device. The site fetches static resources. When you opt into live AI it also fetches model files from Hugging Face. Downloads can repeat if browser storage is limited. Share only images you have permission to use and inspect downloaded reports before sharing them.

**Review safeguards.** A one-sided fee, disputed amount, uncertain OCR line or clipped edge can put the check on hold. Compare the originals before confirming. Possible layout corrections are opt-in edits. Incomplete or unsupported math stays unresolved even after confirmation. Follow-up answers that mention figures outside the reviewed fields carry a warning. Matching a number is insufficient to validate a model answer.

**Limits.** Lens checks labeled English amounts, additive transfer fees and simple unleveraged long trades. Mixed currencies, hidden fees, unfamiliar wording, incomplete screenshots or recognition mistakes can make a check unreliable. Confirm the labels and assumptions. A match cannot authenticate an image, establish that money moved or verify real trading performance.

## Reproduce

Use Node 22.13+ on 22.x or Node 24.x and npm. Run from this repository root.

```sh
npm ci
npm run build
npm run preview
```

Open Vite's local address. The standalone `dist/Mirage.html` also includes the recorded cases and manual checks for offline review. For automated verification and the four example checks, run the following.

```sh
npx playwright install chromium
npm run check
node --import tsx tools/vision/investigate/check.mjs
node --import tsx tools/vision/investigate/stress/check.mjs
node --import tsx tools/vision/investigate/benchmark/check.mjs
node --import tsx tools/vision/investigate/fieldtest/check.mjs
node --import tsx tools/vision/investigate/fieldtest/review.mjs
```

[Run fresh desktop inference](tools/vision/investigate/README.md) · [Additional layout tests](tools/vision/investigate/stress/README.md) · [Deployment](docs/DEPLOY.md) · [Verification](docs/VERIFICATION.md) · [Notices](docs/NOTICES.md)

## Project history

This is a **pre-event prototype** for [VisionPsy Hackathon · Everyday Apps](https://dorahacks.io/hackathon/visionpsy/detail). [Scorecards](https://atharvdhiman.github.io/Mirage-Lens/#/lens), [Story](https://atharvdhiman.github.io/Mirage-Lens/#/mirage), [Compare](https://atharvdhiman.github.io/Mirage-Lens/#/compare) and [Casebook](https://atharvdhiman.github.io/Mirage-Lens/#/casebook/07) remain available from the original simulator.

[Mirage source](https://github.com/AtharvDhiman/Mirage/tree/e5714591dbdb0dc70ba89e6c495dc369e90edf70) · [Initial Lens version](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-2026-12-23) · [Submission draft](submission/DORAHACKS.md) · [January checklist](submission/READINESS.md)

The investigation workspace and experiments also predate January. A meaningful improvement during the official build window is still required. The original MagicBlock project has its own repository.
