# Mirage Lens

**Can you spot the extra $6 on this receipt?** Two readers agree on the printed total of $135.60. The charges add up to $129.60.

[Try Mirage Lens](https://atharvdhiman.github.io/Mirage-Lens/) · [Watch the 96-second walkthrough](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [Inspect the experiment](tools/vision/investigate/README.md) · [Mobile view](submission/ASSETS/investigator-mobile.png)

[![Mirage Lens highlighting the receipt total and independently checking the arithmetic](submission/ASSETS/investigator.png)](https://atharvdhiman.github.io/Mirage-Lens/)

Lens helps someone reviewing a receipt, transfer confirmation or closed trade check what a screenshot actually says. QVAC VisionPsy2 reads the pixels. A second pass can read just one area or answer a question. An independent calculator shows which figures agree, which differ and which remain unreadable.

## Try it in a minute

1. Open **Receipt**. Choose **Original reader output** to see the untouched model response. Select **Total** to locate the figure. Compare the printed amount with the sum of the subtotal, tax and discount. Edit a field to see the calculation change and choose **Undo edits** to restore it.
2. Choose **Cropped total**. The first transcription ends in `$5?`. When asked about the same pixels, the model invented a more precise amount. Open **Where the model went wrong**. The total stays unresolved even after a focused read.
3. Check **Transfer** and **Trade**. The debit adds up. The trade's profit agrees, but the return shows 18% where the simple calculation gives 12%. The [evaluation](tools/vision/investigate/README.md) includes inputs, original answers, prompts, corrections, timings and failure analysis.
4. Upload, paste or drop a cropped English PNG or JPEG within 4 MiB and 8 megapixels. **Read with VisionPsy2** runs the visual model on demand. **Compare readers** shows unedited values. Choose a highlighted row or **Select area** and **Recheck with VisionPsy2**. The second answer never silently replaces your fields.
5. **Ask your screenshot** accepts free-text questions about the image. **Use reviewed fields** answers supported lookup and arithmetic questions locally. Download the printable report. Including identifying fields, raw text and question history is optional.

## Why use the model?

On [three additional fictional layouts](tools/vision/investigate/stress/README.md), both readers found all 11 dollar amounts. VisionPsy2 paired 11 with the correct labels and OCR paired 7. The difference came from one two-column receipt. OCR ran faster and kept the fictional notice on all three images. Choose **Why VisionPsy2?** to see the original readings and the calculator outcomes. These results describe only the supplied layouts.

## What runs on the device

| Feature | Implementation |
| --- | --- |
| Saved AI | Recorded [QVAC VisionPsy2-850M](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) desktop responses to the supplied fictional images. No model download needed. |
| Automatic scan | Tesseract.js reads new images locally, provides line locations and supplies an independent reading. Highlights locate evidence and can be inaccurate. |
| Live AI | A compatible WebGPU browser with shader-f16 runs a [pinned independent ONNX conversion](https://huggingface.co/cynthiateeters/VisionPsy2-850M-ONNX/tree/5ad0e427c20c9bb6b4c082f582412e0cdc16665b). First use requires about 810 MB of weights plus 28 MB of runtime downloads. Allow several minutes on slower hardware. |
| Focused reads and questions | A single worker reuses the model for the current case. Each question receives fresh pixels and its own prompt. Stop, clear or release the model to end the session. |
| Arithmetic | [The checker](apps/web/src/lens/audit.ts) uses fixed-point arithmetic on visible or edited fields. The calculated result never supplies a missing input. |

No camera, wallet, paid service, API key or sign-in is required. Images and questions stay on the device. The site fetches static resources. When you opt into WebGPU it also fetches model files from Hugging Face. Downloads can repeat if browser storage is limited. Share only images you have permission to use and inspect downloaded reports before sharing them.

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
```

[Run fresh desktop inference](tools/vision/investigate/README.md) · [Additional layout tests](tools/vision/investigate/stress/README.md) · [Deployment](docs/DEPLOY.md) · [Verification](docs/VERIFICATION.md) · [Notices](docs/NOTICES.md)

## Project history

This is a **pre-event prototype** for [VisionPsy Hackathon · Everyday Apps](https://dorahacks.io/hackathon/visionpsy/detail). [Scorecards](https://atharvdhiman.github.io/Mirage-Lens/#/lens), [Story](https://atharvdhiman.github.io/Mirage-Lens/#/mirage), [Compare](https://atharvdhiman.github.io/Mirage-Lens/#/compare) and [Casebook](https://atharvdhiman.github.io/Mirage-Lens/#/casebook/07) remain available from the original simulator.

[Mirage source](https://github.com/AtharvDhiman/Mirage/tree/e5714591dbdb0dc70ba89e6c495dc369e90edf70) · [Initial Lens version](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-2026-12-23) · [Submission draft](submission/DORAHACKS.md) · [January checklist](submission/READINESS.md)

The investigation workspace and experiments also predate January. A meaningful improvement during the official build window is still required. The original MagicBlock project has its own repository.
