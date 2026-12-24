# Refund Investigator · December follow-up

## Did the two fixes work?

Yes, on the 40 previously inspected fictional cases. The [first study](../round4/RESULTS.md) remains at 38/40. The [follow-up](summary.json) contains two new browser runs of those same images and a control. This is regression evidence after development. New screenshots and individual devices may behave differently.

| Reader | Correct decision and evidence | Readable | Necessary holds | Wrong or unsupported full matches |
|---|---:|---:|---:|---:|
| OCR | 33/40 | 23/30 | 10/10 | 0 |
| OCR plus VisionPsy2 | 40/40 | 30/30 | 10/10 | 0 |
| Same observations with model answers removed | 33/40 | 23/30 | 10/10 | 0 |

There were no human corrections, failures or exclusions. The two fresh passes had identical OCR inputs for 40/40. The model contributed seven wins, no losses and 33 ties against each control. All seven wins were on faint status words. Only eight of the 40 cases needed a call. Model-only responses from the original study are archived separately. We did not rerun full-page model-only inference for this follow-up.

### 21 · Count a completed credit once

[Approval](../round4/eval/427903.png) · [Statement](../round4/eval/933592.png) · [Before](before/assisted-21.json) · [OCR](captures/ocr-21.json) · [Assisted](captures/assisted-21.json)

The first whole-page scan read `Nz-487` with low confidence. A dedicated crop of the identifier and a second crop of the full row both read `NZ-487`, with confidence 91 and a minimum of 89 respectively. Both reads come from the same image. A change is allowed only when the reference letters agree apart from case, the row supports the exact same replacement and all remaining text and column positions agree. The ₹694 credit counted once. The adjacent debit and balance did not count. The second pass required no model call. A conflicting digit or unreliable crop still requires review.

### 39 · Hold an order conflict

[Approval](../round4/eval/451640.png) · [Posting](../round4/eval/109156.png) · [Before](before/assisted-39.json) · [OCR](captures/ocr-39.json) · [Assisted](captures/assisted-39.json)

The reference is shared by two different orders. The earlier reader excluded the unrelated transfer but reported a ₹1,000.50 shortfall. The current reader counts zero disputed credit and withholds the gap. Inspect both order IDs and request a posting with matching order and refund references. A separate confirmed posting for the correct order can establish the link. Removing that evidence restores the hold. A missing order on an approval cannot merge two orders into a full match.

### See the model help

On [06](captures/assisted-06.json) the answer was “Credited” and ₹439 counted. On [07](captures/assisted-07.json) it was “Pending” and ₹456.50 remained outstanding. Compare [OCR 06](captures/ocr-06.json) and [OCR 07](captures/ocr-07.json). The other gains occurred on [13](captures/assisted-13.json), [19](captures/assisted-19.json), [29](captures/assisted-29.json), [33](captures/assisted-33.json) and [38](captures/assisted-38.json). Inspect `calls[].raw`, `docs[].read`, `events` and `report` separately. [25](captures/assisted-25.json) stayed on hold even after a model call.

## Cost and latency

Windows, Ryzen 5 5600H, Chrome 159, Android emulation at 390 × 844, single-threaded CPU WASM, cached [QVAC 490M model details](../round4/acquisition.json). [Earlier build](before/acquisition.json) · [Follow-up build](captures/acquisition.json). The same [capture program](../round4/capture.mjs) drove the production file picker and confirmed exported JSON. No physical phone was involved.

| Upload to final result | n | Median | Nearest-rank p95 |
|---|---:|---:|---:|
| OCR | 40 | 2.30 s | 3.64 s |
| Assisted | 40 | 3.24 s | 23.46 s |
| Assisted, with a call | 8 | 17.22 s | 50.16 s |
| Assisted, no call needed | 32 | 2.91 s | 5.51 s |

The first useful output in the assisted run arrived after a median 1.37 s. The reader skips exact solid margins on automatic CPU status crops while retaining all differing pixels and a safety margin. Input pixels on the seven status checks fell from 1,120,588 to 528,057. The matched ten-case sample required eight calls instead of nine. Processing fewer pixels did not guarantee a shorter wait. On the seven status checks median end-to-end time rose from 12.03 s to 16.98 s during concurrent builds and tests. Case 13 took 50.16 s. These runs had different background loads. Each page reload started a fresh worker. They cannot establish a device-wide speedup or first-download time. See the dated release receipt for additional public checks.

## Reproduce

Run from the project root with the [pinned development environment](../../../../../docs/DEPLOY.md). The first two commands need no network after installation.

```sh
npm run refund:v4:replay
npm run refund:followup
npm run build
npm run refund:v4:capture -- --run-490m --arms=assisted,ocr
```

The last command explicitly opts into a real model download if weights are absent. Use unmetered Wi-Fi. Pass the actual output folder printed by the capture command to `npm run refund:followup -- <folder>`. It checks all 80 observations, compares every exported report to the evaluator and runs the no-response control. Do not replace the archived observations. Use the same Chrome version when comparing exact OCR reads.

The historical replay uses the original sealed files in a temporary copy. The [follow-up manifest](integrity.json) verifies the two runs, the comparison code and the reader sources. Its Refund.tsx digest refers to [the exact UI at capture](captured-ui.tsx.txt). The [release UI digest](release-ui.json) covers a subsequent wording and keyboard-focus change to the guided comparison. Both use the same recognition and reconciliation logic. Neither study trained on volunteer data. All images are fictional. No result verifies bank settlement.
