# Mirage Lens · Can you trust the plus sign?

**[VisionPsy Hackathon](https://dorahacks.io/hackathon/visionpsy/detail) · Everyday Apps · Pre-event draft**

[Try it](https://atharvdhiman.github.io/Mirage-Lens/) · [Watch the prototype](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [Source](https://github.com/AtharvDhiman/Mirage-Lens) · [Results](../tools/vision/EVALUATION.md)

People comparing simulated trades often share screenshots. A single sign can turn a loss into a gain. Mirage Lens transcribes a scorecard, lets the reviewer correct it, replays the original queue and produces a report someone else can inspect. Missing values stay unknown. Everything in the demonstration uses fictional orders.

## 1. Which model ran, where and how?

The [desktop reader](../tools/vision/README.md#start-locally) uses [qvac/VisionPsy2-850M](https://huggingface.co/qvac/VisionPsy2-850M/tree/f394118eec4441c9a3f3e282402778f550ca8241) on a GTX 1650 with CUDA FP16, Python 3.13.9, Transformers 5.27.1 and PyTorch 2.13.0+cu126. It receives one RGB image and this prompt.

> Transcribe the scoreboard. Return only a JSON object with keys strategy (name), net (signed dollar amount including the sign), filled (integer), total (total followers as an integer). Use null for any hidden or unreadable value. Do not guess.

The model sees no reference answer or replay values. [The parser](../apps/web/src/lens/extraction.ts) validates the output. Quality checks flag image problems. The reviewer can correct a value or leave it blank. [The comparison](../apps/web/src/lens/review.ts) uses the strategy and follower count to replay the simulated orders and compare net and fills. The report records the original reading, review and verdict.

On the public site, samples open with saved QVAC readings. New uploads use Tesseract.js automatically. For a fresh browser model run, expand **Run VisionPsy2** to opt into the independent WebGPU conversion with its large initial download. A [separate live WebGPU check](../docs/VERIFICATION.md#webgpu-check-on-the-public-site) reproduced the flipped-sign result on Chrome. The seven-card evaluation below uses the official desktop checkpoint exclusively.

## 2. What task did the user finish?

1. Choose **Flipped sign**. Check the original decoded response beside the screenshot. Run **Compare with replay**. The screenshot shows a gain while the queue produces a loss. Select **Download report** to retain both.
2. Choose **Cropped amount**. Inspect the incomplete response, leave the amount blank, confirm and compare. The reviewer can report a missing value without certifying a number the image never showed.
3. Select **All seven tests**. Filter by outcome, expand a card and select **Inspect in Lens**. Compare the raw answer with OCR on the same image, then return to the saved reading.

| Image and expected visual reading | Model output after parsing | Review and final result |
| --- | --- | --- |
| [Flash](../tools/vision/examples/flash.png) · −$2.00, 20 of 100 | Flash, −2.00, 20 of 100 | No edits. Both figures match. |
| [Reversed](../tools/vision/examples/reversed.png) · Flash, +$2.00, 20 of 100 | Flash, +2.00, 20 of 100 | No edits. The replay gives −$2.00 and 20 fills. |
| [Cropped](../tools/vision/examples/clipped.png) · Harbor, unreadable net, 37 of 37 | Harbor, missing, 37 of 37 | The reader returned `+$`. The parser left net blank. The replay gives +$7.40 and cannot establish what was cropped. |

The [full raw responses](../tools/vision/pre-event-2026-12-23.json), [example images](../tools/vision/examples) and [reproduction steps](../tools/vision/EVALUATION.md) cover seven cases. The 26 visible fields match after formatting. Four claims match the simulation, one differs, and two cannot be resolved. The controlled sample is too small for claims about general screenshots.

## 3. What was difficult and what should improve?

The covered card gave a useful `null`. The cropped card produced a currency prefix with no digits despite the explicit instruction to abstain. A partial answer is easy to mistake for a complete amount when imported into another tool. Explicit per-field uncertainty and consistent abstention on incomplete tokens would help. We also need to test less predictable layouts. A replay match cannot establish image authenticity.

## Prior work and credits

The simulator, 3D story, reader integrations, quality checks, review form, report and first seven cards came from [Mirage](https://github.com/AtharvDhiman/Mirage/tree/e5714591dbdb0dc70ba89e6c495dc369e90edf70). The separate Lens homepage, reader comparison, evidence explorer, rerun and short demonstration were also built in December. OpenAI Codex assisted with implementation, evaluation and production. QVAC supplied the model. The optional browser conversion is by [cynthiateeters](https://huggingface.co/cynthiateeters/VisionPsy2-850M-ONNX).

**Before filing**, add the actual event-week contribution and commit links, final team and roles, fresh results and updated video. Follow the [checklist](READINESS.md). No January development or submission is claimed here.
