# Mirage Lens

**The screenshot shows a $2 gain. The same queue produces a $2 loss.** Which step went wrong?

[Open Lens](https://atharvdhiman.github.io/Mirage-Lens/) · [Watch the 89-second demo](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [Inspect seven test cases](tools/vision/EVALUATION.md) · [DoraHacks draft](submission/DORAHACKS.md)

[![A fictional Flash scorecard, the four fields read by VisionPsy2 and the replay control](submission/ASSETS/lens.png)](https://atharvdhiman.github.io/Mirage-Lens/)

Lens helps people reviewing screenshots of a trading simulator catch a misleading sign or an impossible fill count. QVAC VisionPsy2 reads the pixels. You check its four suggestions before an independent replay calculates what happened in the simulated queue.

## Try it in a minute

1. Choose **Flipped sign**. The saved model response reads +$2.00 and 20 fills. Select **Compare with replay**. The simulation returns −$2.00 for Flash with 100 followers. Both fill counts agree. **Download report** preserves the disagreement and any edits.
2. Choose **Cropped amount**. The model only saw `+$`. Leave the net blank, confirm your review and compare. The replay cannot supply the missing evidence.
3. Select **All seven tests** and filter the cases. Each includes the input, visible values, raw answer, review and result. **Compare with OCR** lets you compare two readers on the same image. Selecting another image clears previous readings.

## Which reader ran?

| Path | What you get |
| --- | --- |
| Saved example | The recorded QVAC desktop response is available immediately. |
| Choose, drop or paste a PNG or JPEG | Tesseract.js reads English text automatically in the browser. Limit of 4 MiB and 8 megapixels. General screenshots get a text summary. |
| Run VisionPsy2 | On compatible WebGPU devices, an optional independent ONNX conversion downloads about 810 MB of weights and 28 MB of runtime files. |
| [Desktop setup](tools/vision/README.md#start-locally) | The official [QVAC VisionPsy2-850M checkpoint](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) runs on your computer. The local server listens on loopback. |

No wallet, camera, paid API or sign-in is required. Choose a cropped, non-sensitive image. Check the exported HTML before sharing it. VisionPsy2 reports include the decoded response. Only Flash and Harbor under the original simulation settings can be checked. Agreement cannot establish image authenticity or verify real trading results.

## Reproduce the prototype

Use Node 22.13+ within 22.x or Node 24.x, npm and Python 3.11+ for the optional score check. Install dependencies from the repository root.

```sh
npm ci
npm run build
npm run preview
```

Open the address printed by Vite. The homepage is Lens. [Story](https://atharvdhiman.github.io/Mirage-Lens/#/mirage), [Compare](https://atharvdhiman.github.io/Mirage-Lens/#/compare) and [Casebook](https://atharvdhiman.github.io/Mirage-Lens/#/casebook/07) explain the underlying simulator. For offline manual review, open `dist/Mirage.html`.

```sh
npx playwright install chromium
npm run check
python -B tools/vision/evaluate.py --check tools/vision/pre-event-2026-12-23.json
```

The Python command checks image hashes, parses recorded answers and runs the actual comparison logic. [Reproduce fresh inference](tools/vision/EVALUATION.md#reproduce) separately. The December 23 desktop run read **26 of 26 fully visible fields** across seven synthetic examples after normalization. Four matched the replay, one differed, and two had unreadable amounts. One raw response returned a fragment when it should have abstained. This small controlled set tells us little about performance on unfamiliar screenshots.

## Project history

This independent repository is a **pre-event prototype** for [VisionPsy Hackathon · Everyday Apps](https://dorahacks.io/hackathon/visionpsy/detail). It starts from [the original Mirage Lens snapshot](https://github.com/AtharvDhiman/Mirage/tree/e5714591dbdb0dc70ba89e6c495dc369e90edf70). The [import commit](https://github.com/AtharvDhiman/Mirage-Lens/commit/5f94a2bf6c9a9d0ce8ebb443f94b178d4d91d118) preserves that source tree. The MagicBlock Arena project stays in its original repository.

The Lens homepage, guided review, reader comparison, evidence explorer, repeatable evaluation and demo also predate the event. A substantive event-week improvement is still required. See the [January plan and disclosure](submission/READINESS.md) and [event rules](docs/RULES.md).

[Mobile view](submission/ASSETS/lens-mobile.png) · [Release checks](docs/VERIFICATION.md) · [Model and prompt](tools/vision/RESULTS.md) · [Replay method](docs/METHOD.md) · [Publish this site](docs/DEPLOY.md) · [Third-party notices](docs/NOTICES.md)
