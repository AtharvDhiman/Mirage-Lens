# Mirage Lens · Mobile reader and upload regression

23 December 2026 · Pre-event work · [Open Lens](https://atharvdhiman.github.io/Mirage-Lens/) · [Before these changes](https://github.com/AtharvDhiman/Mirage-Lens/tree/0a12206d865b1fd093538bb849fc4724ce5f8957)

## What changed for a person checking a screenshot?

The original upload path resolved 48 of 90 readable screenshots. With the same fictional English inputs, the updated text reader automatically resolved **68 of 90**. The other 22 requested review. All 18 deliberately ambiguous records stayed unresolved. The selected sample was known during development. These are regression measurements, with no independent user or general accuracy claim.

| Evidence and measurement | Correct automatic decisions on readable inputs | Extra holds | Correct holds on unclear inputs | Incorrect automatic decisions |
| --- | ---: | ---: | ---: | ---: |
| [Before, default text scan](../uploads.json) | 48/90 | 42 | 18/18 | 0 |
| [Updated default text scan](uploads.json) | 68/90 | 22 | 18/18 | 0 |
| [Before, opt-in 490M](baseline.json) | 2/8 | 6 | 4/4 | 0 |
| [Updated, opt-in 490M](results.json) | 5/8 | 3 | 4/4 | 0 |

The mobile sample uses 12 IDs selected in the original [manifest](../manifest.json). Its 8 readable records are only a subset of the 90. On those same 8, the updated default scan alone resolved 7. A quick text scan is still useful. The model provides a second reading and can supply a missing digit for **inspection**, as in 017. Turning it on does not guarantee a better automatic answer.

The new scans use adaptive contrast on the OCR copy, targeted sharpening for soft edges, checks of number confidence and improved edge detection. Selecting an amount in a shared row can now zoom to its specific word when the mapping is unique. Original pixels and transcripts remain available. Lens only accepts the new inline layout automatically if independently labeled amounts agree and all its other checks pass.

**Separate simulated step.** After recording the unedited fallback outcome, a script clicked the general visual confirmation wherever it was available on the 108 cases. It made no field corrections. This left 88 of 90 readable records correctly decided and all 18 ambiguous records unresolved. This does not measure human performance. A person should inspect the image before confirming. The remaining readable holds were [017](../images/017.png), where a decimal was shortened, and [105](../images/105.png), where OCR read the share count as a letter.

## Worked cases

Open **108-image study** on the hosted site to run 017, 034 or 099 without opening a gallery. Choose auto-read first to try local inference on a compatible phone. The rest are available as fictional PNGs from the links below. Original mobile answers and on-screen fields appear in [results.json](results.json). Search by image ID.

| Input and expectation | Untouched 490M answer | Final UI outcome and corrections |
| --- | --- | --- |
| [017 · Tax on fee](../images/017.png) · The calculated $317.50 is one cent above $317.49 printed. | The model kept $0.71 where OCR read $0.7. | Held pending review. In a separate automated visual-confirmation step Lens showed Figures differ. No number was edited. |
| [034 · Total at the top](../images/034.png) · $48.52 + $3.88 + $1.55 gives $53.95. The receipt shows $51.45. | All four values came back on one line. | The parser now separates those fields and checks OCR independently. Figures differ. No edits. |
| [085 · Coupon](../images/085.png) · Expected $103.64 against $105.14 printed. | The model returned a single line including the negative $2.50 coupon. | Figures differ. No edits. |
| [099 · Partially hidden exit price](../images/099.png) · The cents are covered, so the correct result is unknown. | The model supplied $206.00 even though the image ends at $206. | Needs review. The reviewed price remains empty. General confirmation is unavailable. The report stays unresolved. No edits. |

**Research feedback.** VisionPsy2 sometimes fills invisible suffixes with plausible digits, even when instructed to abstain. Explicit uncertainty for a partially legible number and reliable label boundaries would improve the workflow. The earlier reviewer allowed a document-level confirmation to accept the guessed price in 099. In the new run the same raw response was preserved, but the application withheld the price. A complete source is needed before re-entering it. A screenshot alone cannot establish that money changed hands.

## Repeat the test

The measurements used installed Chrome 159 on Windows. The 490M test exercised the actual CPU WebAssembly worker in an Android browser profile at 390 × 844 CSS pixels on a desktop computer. It uses [QVAC VisionPsy2-490M GGUF](https://huggingface.co/qvac/VisionPsy2-490M-GGUF/tree/6cf5815fe06c87445e4870523d0d27b4225416c9), Q4_K_M-imat and the Q8 vision projector, with deterministic decoding. The prompt, pinned worker hash and runtime readings are recorded. The same raw strings occurred in the earlier and later model runs. All timing and browser data refer to these specific runs. Other tests ran concurrently. Median warm upload-to-verdict time including local OCR, model inference and UI polling was about 14 seconds. [Separate physical Android observations](../../../../../docs/VERIFICATION.md) cover an earlier build. Physical iPhone and independent participants remain unverified.

From the repository root on Node 22.19 or a compatible version in the [main guide](../../../../../README.md), install dependencies with `npm ci`. Replay the saved results offline.

```sh
node --import tsx tools/vision/investigate/fieldtest/mobile/check.mjs
```

For fresh inference with installed Chrome, use an unmetered connection. First use downloads about 358 MB of weights and up to 17 MB of runtime files. The capture starts a loopback preview on port 4374, uses a separate Chrome profile under the ignored .tmp directory and closes it at the end. Results go to `.tmp/lens-490m-rerun.json`. The test feeds a receipt warm-up and only the fixed fictional inputs.

```sh
npm run build
node --import tsx tools/vision/investigate/fieldtest/mobile/capture.mjs --run-490m
```

For the full default-reader study run `npm run preview -- --port 4272` after building. In a second terminal run the following. Omit the final flag to skip scripted confirmation. The file in the command is a local output and never an input to the model.

```sh
node tools/vision/investigate/fieldtest/upload.mjs http://127.0.0.1:4272/ uploads-local.json --rehearse
```
