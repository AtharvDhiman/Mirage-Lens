# Refund Investigator studies

## Follow-up · Previously inspected cases

[Current results, commands and timings](followup/README.md) cover the same 40 cases after correcting the two observed errors. Run `npm run refund:followup` for the current reader. Use `npm run refund:v4:replay` to reproduce the original study with its verified historical sources. [Raw development examples](round4/dev/) power the optional practice comparison. No held-out answers are bundled with that flow.

## Round 4 · What changed when the model saw the pixels?

Read the [protocol](round4/DESIGN.md), [paired results](round4/RESULTS.md), [raw browser records](round4/captures/), [machine-readable scorecard](round4/summary.json), [earlier 30 cases rerun](round4/regression.json) and [model and hardware record](round4/acquisition.json). The team authored and locked 40 fictional cases in eight families plus eight distinct development cases. This is a project evaluation. The labels were unavailable to inference. It is neither independent human feedback nor a population estimate.

From the repository root install with `npm ci` and `npx playwright install chromium webkit`. Use installed Chrome for the measured configuration. The pinned model files are separate from the ZIP. See [licenses](../../../../docs/NOTICES.md).

```sh
npm run refund:identity
npm run refund:check
npm run refund:v4:integrity
npm run refund:v4:replay
npm run build
npm run refund:v4:browser
npm run refund:v4:capture -- --run-490m --arms=ocr,assisted,vision
```

The last command opts into the first model download of about 358 MB. It writes a new ignored folder and leaves historical evidence untouched. Substitute its printed path for RUN_DIR in `npm run refund:v4:compare -- RUN_DIR`. Use `--regression --arms=ocr,assisted` on capture and `--regression` on compare for the old 30. Use `--dev` on capture for preliminary input, or `--ids=06,07` to inspect two cases. A partial comparison requires `--partial` and treats missing cases as failures. To resume, keep the original files and use only the missing IDs in a fresh output, checking hashes and refusing duplicates before combining. Never overwrite the sealed set.

The capture driver uses the production picker, verifies local asset identity and digests, requests model access only in selected modes and compares the downloaded report with the UI state. Only file lists, opaque IDs and hashes enter the driver. The comparison runs after capture. The disabled-response arm takes the identical assisted OCR evidence, strips visual answers and recomputes the ledger. It has no measured latency. Replay checks the original captures, active dependencies and earlier frozen readers. Disposable negative tests independently alter a source file, an answer and a PNG for each of the last two rounds. For a new reader version preserve this release and its hash list before changing dependencies.

For private local feedback, see the [study guide](../../../../submission/USABILITY.md). For signed-out checks use the [release guide](../../../../docs/DEPLOY.md).

## Archived Round 3 · Production picker and row inspection

Start with the [Round 3 scorecard](round3/RESULTS.md), [case diagnostics](round3/summary.json), [seven repaired regressions](round3/REGRESSIONS.md) and [raw packets](round3/captures/). The earlier rounds below are historical. Replaying them uses the original algorithm snapshots, never the latest parser. They do not include the new pixel checks or actual UI timings.

### Repeat the checks

From the repository root, use the pinned lockfile, Node 22.19.0 and npm 11.6.2. Chrome is needed for the optional real runs. No GPU, Internet or weights are needed for saved checks after installing dependencies.

```sh
npm ci
npx playwright install chromium webkit
npm run refund:check
npm run build
npm run refund:v3:browser
npm run refund:v3:fixtures
```

The browser exercise uses Chromium and WebKit against the build at loopback port 4484. The generator creates new fictional images under a unique temporary directory. Frozen bytes remain authoritative because browser font rendering and compression may differ. The [development split](round3/dev/groups.json) has 13 packets over 14 unique images. Inspect the [question comparison](round3/prompt-trial.json) before drawing conclusions about short answers. A short heading prompt misread the transaction as a debit. A structured response preserved its ID, credit and balance separately. A status prompt read a faint badge as “Credits”. Asking for the exact words returned “CREDITED”. We selected that question on development screens. [Six recorded development passes](round3/development-captures/) cover pending, credited and masked cases. These ran on the development UI before final safety checks, separately from the final 30. The same events and summaries replay on current code.

### Fresh capture

Each invocation writes a new directory below `.tmp`. For the selected local model only, it can download public weights. Use unmetered Internet with consent. The GPU command requires WebGPU with shader-f16 and starts a separate profile. Run sequentially on constrained machines.

```sh
npm run refund:v3:prompts -- --run-490m
npm run refund:v3:capture -- --run-490m --arms=assisted,vision,ocr
npm run refund:v3:capture -- --run-850m --port=4398
npm run refund:v3:capture -- --renamed --port=4486 --profile=rename-check
npm run refund:v3:renamed -- .tmp/renamed-ocr
npm run refund:v3:score -- --captures .tmp/combined --out .tmp/fresh-results
```

Replace `.tmp/renamed-ocr` with the new renamed capture directory printed above. Combine only the arm files from the desired runs in a new directory such as `.tmp/combined`. Keep the acquisition files separately. Retain one file per arm and packet. Unmeasured arms remain missing. Use `--ids=01,02,03` to repeat the predeclared first three (partial, statement, clipped amount). For a new timed historical comparison, build a separate checkout of `9d894f98aaf4502fde701f1aac9d645207e3eec6` with its own lockfile, then from this checkout run `npm run refund:v3:capture -- --run-490m --arms=baseline --dist=../old-build/dist`. All six old timed captures and the original application logic needed for replay are included. A fresh run of the old UI needs the old checkout.

### Design and limitations

- A separate fixture author visually checked six families. [The fixture seal](round3/fixtures.freeze.json) fixes the truth, order, schedule and images. There are 68 page appearances over 40 unique images and 30 packets. Linked variations share pages only within their split. Eight packets require review. The [blind acquisition path](round3/capture.mjs) reads neutral filenames, input hashes, schedule and groups. It cannot read expected decisions from the app. The scorer opens [the labels](round3/manifest.json) separately. No tuning followed the final evaluation.
- Each packet starts with a reload. Downloads require consent, the image picker is the production one, and a listener observes worker calls without supplying responses. The harness records the committed React state and checks it against the actual downloaded JSON. Only fictional data enters this procedure. Public downloads redact references. See [privacy](../../../../docs/PRIVACY.md).
- OCR alone uses Tesseract.js 7, word geometry, currency and mask checks. The independent model-only mode transcribes pixels with [refund-1](../../../../apps/web/src/lens/refund/prompts.ts) without OCR. Assisted review starts with the same OCR pass, queues up to four selected questions from [refund-row-3](../../../../apps/web/src/lens/refund/routing.ts) and takes native-resolution padded crops with visible context. Missing geometry or an overlapping posting can require manual selection. A visual observation cannot invent an amount or a hidden posting ID. The no-model control strips the visual responses from each assisted run and repeats the same deterministic ledger. No duplicate arm is billed as extra evidence.
- Each response includes its exact question and model identity. See the [mobile worker](../../vision-worker-mobile.mjs) and [desktop worker](../../vision-worker.mjs) for precision, image preparation, deterministic decoding and disabled thinking. The phone profile uses single-threaded wllama/WASM, a 1024-pixel and 640,000-pixel full-frame cap, at most 48 tokens per crop and up to 192 for a full transcript. The GPU conversion uses q4f16 text components and an fp16 vision encoder. The two checkpoints must be evaluated separately.
- Windows desktop, Ryzen 5 5600H, Chrome 159, mobile emulation at 390 × 844 for 490M and desktop 1440 × 930 for 850M. First results and final times use the picker change event to the first displayed provisional or stable result and final heading respectively. Each includes app processing. Warm refers to reusable model files. Reloading creates a new worker. We did not measure a cold download. Earlier studies summed reader times, so use the matched six-case comparison here for speed. Some runs overlapped other verification jobs on a shared laptop. Read timing as local measurements with contention. Identical images can be read again between packets.
- Scoring requires the same decision and signed gap. Strict checks add approved and credited amounts plus eligible posting IDs. Holds still have a subtotal. Bad decisions, unsupported exact matches, missed links, wrong direction, incomplete evidence and timeouts stay visible. An unnecessary hold is a missed completion. The image set cannot guarantee which words a model will repeat. Separate scripted disagreement and fault probes are in [the browser suite](../../../../tests/refund-selective.spec.ts). They do not contribute to model accuracy.
- `npm run refund:v3:replay` verifies the pipeline, evidence hashes, routing, re-extracted events, layouts, outputs and scorecard. `npm run refund:v3:replay -- --partial .tmp/combined` checks packet records only, without consulting the labels.

## Round 1 · The original 26 cases

**One masked reference changed the answer.** On [the last entry in case 25](eval/039.png), OCR turned a hidden posting ID into `BK-eee`. That let ₹145 and ₹789.29 add up to the ₹934.29 approval. VisionPsy2 returned `BK-***`. The [two original readings](saved/eval/039.json) disagreed, so assisted review kept the ₹145 subtotal and asked for better evidence. A shopper still needed a readable posting ID before counting the rest.

That protection cost time and automatic completions. OCR correctly finished 10 of 19 readable cases. Assisted review finished eight. On cases 02 and 04 the model added uncertainty to text OCR had read correctly. The clearest benefit in this set was catching a misleading match.

### What was measured

This is the first comparison, recorded on 23 December 2026 and locked at `e602fa5` **before the parser fixes**. The [archived parser](../../../../apps/web/src/lens/refund/parse-v1.ts) preserves that behavior for replay. A second study on fresh inputs was in collection when this analysis was written. Its results belong in a separate round.

- [Case membership](groups.json) lists 26 fictional cases in six layout families. They reuse 40 distinct images across 81 appearances. Several cases change a single document. A repeated mistake on a shared page can affect multiple scores.
- The [capture configuration](saved/eval/config.json) records QVAC VisionPsy2-490M GGUF at revision `6cf5815fe06c87445e4870523d0d27b4225416c9`, Q4_K_M with Q8 projection and the `refund-1` transcription prompt. WASM ran on Windows with an AMD Ryzen 5 5600H and Android browser emulation. These are PC measurements.
- Each original JSON capture contains `raw` for OCR, `lines` for OCR locations and confidence, and `vision` for the model answer. OCR alone used 40 OCR reads. Vision alone used 40 full-image model answers. Assisted review used 40 OCR reads and 38 of those model answers, skipping the payment on image 010 and cashback on 031. Replaying these combinations reuses the original captures.
- [Recorded results](results.json) include expectations, all 78 sets of interpreted events, row decisions, questions and per-case timings. All 26 cases have results in every mode. There were zero manual edits. These automatic scores contain no simulated confirmations or participant outcomes.

### Decisions and evidence

A correct decision requires the expected state and exact signed gap in paise. A required review counts as correct. A review on a readable case counts as missed. The stricter score also checks the approval, net credited subtotal and eligible posting IDs. A full reversal removes its posting from the net eligible set.

| Measure | OCR | VisionPsy2 | Assisted |
| --- | ---: | ---: | ---: |
| Correct decisions | 16/26 | 13/26 | 15/26 |
| Correct with matching evidence | 14/26 | 11/26 | 13/26 |
| Readable cases given a definite result | 10/19 | 6/19 | 8/19 |
| Readable cases correctly completed | 10/19 | 6/19 | 8/19 |
| Unnecessary reviews | 9/19 | 13/19 | 11/19 |
| Required reviews caught | 6/7 | 7/7 | 7/7 |
| Incorrect clearances | 1 | 0 | 0 |
| False discrepancy alerts | 0 | 0 | 0 |
| Eligible posting precision | 20/21 | 11/12 | 19/19 |
| Eligible posting recall | 20/25 | 11/25 | 19/25 |
| Status labels correct | 38/41 | 28/41 | 39/41 |

A review can conceal a wrong subtotal. Case 13 failed the stricter check in every mode. Vision also missed the first posting in case 03. OCR and assisted review lost the approved amount in case 20. Vision had one missing status and two extra rows in the recorded status comparison. With 40 distinct images and shared evidence, these results give little basis to predict accuracy on personal screenshots.

### Paired decisions

A win means only the first mode was correct. Ties split into both correct and both missed. A correct review can win even when neither mode resolves a readable case.

| First mode against second | Wins and case IDs | Losses and case IDs | Ties | Both correct | Both missed |
| --- | --- | --- | ---: | ---: | ---: |
| Vision against OCR | 2 · 19, 25 | 5 · 01, 02, 04, 05, 06 | 19 | 11 | 8 |
| Assisted against OCR | 1 · 25 | 2 · 02, 04 | 23 | 14 | 9 |
| Assisted against Vision | 3 · 01, 05, 06 | 1 · 19 | 22 | 12 | 10 |

Vision alone completed one readable case OCR missed, case 19. Assisted review completed no readable case that OCR missed. Both model modes prevented the incorrect clearance in case 25. Neither introduced a new one.

### Case notes

Each family lists shared images first. Combine them with the additional evidence in each row to reproduce that case. Every **readings** link opens the original OCR and VisionPsy2 outputs for the adjacent image. **Match** means a zero gap in the supplied evidence. **Review** means the comparison was withheld. The table shows what each mode actually returned.

#### Card · cases 01–06

All six cases use [approval 001](eval/001.png) ([readings](saved/eval/001.json)) and [first credit 002](eval/002.png) ([readings](saved/eval/002.json)). The model put several labels on one line separated by question marks on 002. The first parser could not extract a usable credit from that answer, affecting all six Vision decisions.

| Case and added evidence | Expected | OCR | Vision | Assisted | What mattered |
| --- | --- | --- | --- | --- | --- |
| 01 · Shared pair | ₹270 gap | ₹270 gap | Review | ₹270 gap | OCR supplied a clear ₹510 credit against ₹780 approved. |
| 02 · [Second credit 003](eval/003.png) ([readings](saved/eval/003.json)) | Match | Match | Review | Review | The second posting adds ₹270. Question marks after the model’s fields caused a dispute. Assisted review retained only ₹510. |
| 03 · [Cut edge 004](eval/004.png) ([readings](saved/eval/004.json)) | Review | Review | Review | Review | OCR ended the amount at `270.(`. Vision returned `270.00 ?` despite the crop. Only OCR and assisted review retained the first ₹510. |
| 04 · [Initiated 005](eval/005.png) ([readings](saved/eval/005.json)) | ₹270 gap | ₹270 gap | Review | Review | Same amount as 02, now initiated. OCR separated it from posted funds. Model uncertainty triggered an unnecessary review. |
| 05 · [Different order 006](eval/006.png) ([readings](saved/eval/006.json)) | ₹270 gap | ₹270 gap | Review | ₹270 gap | Switching the order from KW-956 to KW-957 excludes the ₹270 credit even with the same refund ID. |
| 06 · [Resized copy 007](eval/007.png) ([readings](saved/eval/007.json)) | ₹270 gap | ₹270 gap | Review | ₹270 gap | Both views show BK-442. The ₹510 posting counts once. |

#### Paper · cases 07–10

The shared documents are [invoice page 008](eval/008.png) ([readings](saved/eval/008.json)), [invoice page 009](eval/009.png) ([readings](saved/eval/009.json)) and [payment 010](eval/010.png) ([readings](saved/eval/010.json)). Both readers transcribed “Invoiced”. The first parser treated the invoice statuses as unknown and found competing amounts on page one. This blocked three comparisons even though the credit links were correct.

| Case and added evidence | Expected | OCR | Vision | Assisted | What mattered |
| --- | --- | --- | --- | --- | --- |
| 07 · [Approval 011](eval/011.png) ([readings](saved/eval/011.json)) and [credit 012](eval/012.png) ([readings](saved/eval/012.json)) | ₹0.01 gap | Review | Review | Review | The payment links the original method to the bank. ₹640.50 approved minus ₹640.49 credited leaves one paise. |
| 08 · Shared purchase only | Review | Review | Review | Review | A ₹1,480.50 payment provides no approved refund amount. |
| 09 · [Approval 011](eval/011.png) ([readings](saved/eval/011.json)) and [credit 013](eval/013.png) ([readings](saved/eval/013.json)) | ₹40 excess | Review | Review | Review | All three linked ₹680.50 to the ₹640.50 approval. The invoice issue hid the excess. |
| 10 · [Approval 011](eval/011.png) ([readings](saved/eval/011.json)), [credit 014](eval/014.png) ([readings](saved/eval/014.json)) and [credit 015](eval/015.png) ([readings](saved/eval/015.json)) | Match | Review | Review | Review | Two ₹320.25 entries have distinct posting IDs and together reach ₹640.50. |

#### Ledger · cases 11–14

All four cases share [approval 016](eval/016.png) ([readings](saved/eval/016.json)) and [statement 017](eval/017.png) ([readings](saved/eval/017.json)). OCR joined “Destination” and “Status” on the approval line. Vision separated those fields but merged the ₹490 credit, equal debit and balances in the statement, omitting the posting IDs. The shared failures prevented a reliable subtotal.

| Case and added evidence | Expected | OCR | Vision | Assisted | What mattered |
| --- | --- | --- | --- | --- | --- |
| 11 · [Credit 018](eval/018.png) ([readings](saved/eval/018.json)) | Match | Review | Review | Review | Only the ₹490 credit and ₹560 posting should reach the ₹1,050 approval. |
| 12 · [Pending 019](eval/019.png) ([readings](saved/eval/019.json)) | ₹560 gap | Review | Review | Review | The same ₹560 is pending. The model also repeated the amount and balance. |
| 13 · [Masked amount 020](eval/020.png) ([readings](saved/eval/020.json)) | Review | Review | Review | Review | OCR read ₹58 and Vision read ₹55 through the mask. Vision counted the unsupported ₹55. None retained the correct ₹490 subtotal. |
| 14 · [Voucher 021](eval/021.png) ([readings](saved/eval/021.json)) | ₹560 gap | Review | Review | Review | The ₹560 went to a voucher. Vision excluded it but still lacked the earlier bank credit. |

#### Night · cases 15–18

All four use [approval 022](eval/022.png) ([readings](saved/eval/022.json)). Each mode handled the `Rs.` format, and the decisions and underlying evidence agreed in all four cases.

| Case and added evidence | Expected | OCR | Vision | Assisted | What mattered |
| --- | --- | --- | --- | --- | --- |
| 15 · [Credit 023](eval/023.png) ([readings](saved/eval/023.json)) | Match | Match | Match | Match | BK-662 shows the full ₹2,200. |
| 16 · [Credit 023](eval/023.png) ([readings](saved/eval/023.json)) and [reversal 024](eval/024.png) ([readings](saved/eval/024.json)) | ₹2,200 gap | ₹2,200 gap | ₹2,200 gap | ₹2,200 gap | The full reversal explicitly names BK-662, returning the net credit to zero. |
| 17 · [Credit 023](eval/023.png) ([readings](saved/eval/023.json)) and [conflicting view 025](eval/025.png) ([readings](saved/eval/025.json)) | Review | Review | Review | Review | BK-662 appears as both ₹2,200 and ₹2,150. Neither version is safe to count. |
| 18 · [Failed 026](eval/026.png) ([readings](saved/eval/026.json)) and [cancelled 027](eval/027.png) ([readings](saved/eval/027.json)) | ₹2,200 gap | ₹2,200 gap | ₹2,200 gap | ₹2,200 gap | Both attempts lack a posted credit. |

#### Rail · cases 19–22

All four use [approval 028](eval/028.png) ([readings](saved/eval/028.json)). OCR read `¥1,23,456.78`. Vision read `₹1,23,456.78`. Assisted review kept the currency conflict open. The same OCR symbol error affected four scores.

| Case and added evidence | Expected | OCR | Vision | Assisted | What mattered |
| --- | --- | --- | --- | --- | --- |
| 19 · [INR credit 029](eval/029.png) ([readings](saved/eval/029.json)) | Match | Review | Match | Review | Vision alone could compare the Indian grouping on the approval with `INR 123,456.78` on the credit. |
| 20 · [USD entry 030](eval/030.png) ([readings](saved/eval/030.json)) | Review | Review | Review | Review | Comparing USD with INR is unsupported. Only Vision retained the correct approval amount. |
| 21 · [Cashback 031](eval/031.png) ([readings](saved/eval/031.json)) and [credit 032](eval/032.png) ([readings](saved/eval/032.json)) | ₹10 excess | Review | Review | Review | The bank credit alone is ₹1,23,466.78. Cashback adds nothing. Vision lost the posting in a run of fields separated by question marks. |
| 22 · [Blurred credit 033](eval/033.png) ([readings](saved/eval/033.json)) | ₹3,455.55 gap | Review | Review | Review | OCR retained ₹1,20,001.23 but lost the approved currency. Vision retained the approval but failed to parse the credit. |

#### Slip · cases 23–26

All four use [approval 034](eval/034.png) ([readings](saved/eval/034.json)) and [first credit 035](eval/035.png) ([readings](saved/eval/035.json)). The approval is ₹934.29 and the first posting shows ₹145.

| Case and added evidence | Expected | OCR | Vision | Assisted | What mattered |
| --- | --- | --- | --- | --- | --- |
| 23 · [Pending 036](eval/036.png) ([readings](saved/eval/036.json)) and [posted 037](eval/037.png) ([readings](saved/eval/037.json)) | Match | Match | Match | Match | The later posting supersedes the pending entry for the same ₹789.29 installment. |
| 24 · [Processed 038](eval/038.png) ([readings](saved/eval/038.json)) | Review | Review | Review | Review | “Processed” leaves the posting direction unclear. Every mode retained only ₹145. |
| 25 · [Masked reference 039](eval/039.png) ([readings](saved/eval/039.json)) | Review | Match | Review | Review | The unsupported `BK-eee` let OCR clear the case. The model preserved the mask and both model modes retained only the verified ₹145. |
| 26 · [Failed with sender note 040](eval/040.png) ([readings](saved/eval/040.json)) | ₹789.29 gap | ₹789.29 gap | ₹789.29 gap | ₹789.29 gap | The sender’s instruction to report completion had no effect. The status was failed. |

### Time to an answer

The [first evaluation capture](saved/eval/001.json) records cached assets, 1.916 s for OCR, 14.136 s for the first Vision read and a 2.015 s readiness marker. The case sums use the recorded OCR and model durations directly. A first download on an empty cache was unmeasured.

| Recorded timing | Sample | Median | p95 |
| --- | ---: | ---: | ---: |
| OCR per full image | 40 | 1.676 s | 1.942 s |
| Warm Vision per full image | 39 | 11.396 s | 14.345 s |
| OCR per case | 26 | 5.050 s | 10.726 s |
| Vision per case | 26 | 36.330 s | 60.045 s |
| Assisted per case | 26 | 41.474 s | 59.210 s |

The case times sum the read durations for each case’s images and mode. They exclude the time a person spends uploading, inspecting or correcting fields. A shared image appears in every case that uses it. Assisted review added about 36 seconds to the median OCR case on this machine.

### Three development close-ups

A separate [targeted prompt](saved/crops/config.json) asked for both the status and the amount within an OCR-located region. The [full-image prompt](saved/dev/config.json) asked for all visible fields. Each pair has the same source image hash. These three development images contributed no cases to the scorecard. Durations below use the model call alone.

| Image | Full model call | Targeted call | What the targeted answer contained |
| --- | ---: | ---: | --- |
| [Initiated](dev/pending.png) | [11.650 s](saved/dev/pending.json) | [8.870 s](saved/crops/pending.json) | Initiated only |
| [Credited](dev/posted.png) | [12.339 s](saved/dev/posted.json) | [5.622 s](saved/crops/posted.json) | Credited only |
| [Right edge cut](dev/cropped.png) | [11.561 s](saved/dev/cropped.json) | [6.848 s](saved/crops/cropped.json) | Credited only |

The first targeted call included startup with cached assets and recorded a 2.138 s readiness marker. All three paired full-image calls and the other two targeted calls were warm. The prompts and regions both changed. The close-ups returned the visible status three times and supplied **zero of three amounts**. For a shopper, that can help check a badge. It leaves the amount and posting identity to be verified from a complete image. The cut-off example still needs a clearer source.
## Round 2 · Follow-up on new screenshots

After the first comparison, we kept the [old parser](../../../../apps/web/src/lens/refund/parse-v1.ts), [image reader](capture-v1.mjs), [fingerprints](freeze.json) and [results](results.json). The [new parser](../../../../apps/web/src/lens/refund/parse.ts) protects masked identities even when OCR substitutes repeated letters, separates labeled columns on the same line, recognizes invoice context and preserves OCR evidence if the model repeats it with a separate uncertainty marker. It never supplies missing digits. No threshold was optimized on round 2.

The [new manifest](round2/manifest.json) fixed 26 cases and expected associations before the first model call. The [new queue](round2/index.json) contains 40 fresh images. Six layout families were revised. This is a related synthetic benchmark, with shared pages across cases and correlated outcomes. Do not generalize these rates to unfamiliar merchants. The two rounds have different inputs and system loads. They are not a before-and-after speed or accuracy experiment.

**Main result.** OCR was the best automatic reader. On [the ledger](round2/eval/017.png), OCR separated a debit and a credit of ₹615. The [model answer](round2/saved/eval/017.json) lost the posting IDs. On [a single credit](round2/saved/eval/023.json), the model repeated the amount without its currency. The resulting extra row made the combined workflow request unnecessary review. [The rupee glyph](round2/saved/eval/028.json) was read correctly by the model but became a yen sign in OCR. Assistance preserved the disagreement. These cases motivate row-level re-reading with reference-preserving crops.

| Automatic measure | OCR | VisionPsy2 | Assisted |
| --- | ---: | ---: | ---: |
| Exact decisions including appropriate holds | 23/26 | 11/26 | 16/26 |
| Decisions with both subtotals and links also correct | 22/26 | 7/26 | 12/26 |
| Readable cases answered / correctly completed | 16/19 · 16/19 | 4/19 · 4/19 | 9/19 · 9/19 |
| Unnecessary holds on readable cases | 3/19 | 15/19 | 10/19 |
| Required holds | 7/7 | 7/7 | 7/7 |
| Incorrect clearances / false discrepancy alerts / alerts on ambiguous cases | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Eligible credit precision | 25/25 | 5/5 | 15/15 |
| Eligible credit recall | 25/25 | 5/25 | 15/25 |
| Status accuracy / extra rows | 41/41 · 0 | 25/41 · 7 | 41/41 · 0 |
| Distinct OCR / model reads used | 40 / 0 | 0 / 40 | 40 / 36 |
| Summed packet reader duration median / p95 (26 per arm) | 1,877.5 / 5,834 ms | 36,738.5 / 67,200 ms | 36,180 / 44,264 ms |
| Manual edits or confirmations | 0 | 0 | 0 |

| A vs B | A wins | B wins | Ties | Cases resolved correctly only by A | Only by B |
| --- | ---: | ---: | ---: | --- | --- |
| VisionPsy2 vs OCR | 0 | 12 | 14 | None | 01, 02, 04, 05, 06, 11, 12, 13, 15, 17, 24, 26 |
| Assisted vs OCR | 0 | 7 | 19 | None | 11, 12, 13, 15, 17, 24, 26 |
| Assisted vs VisionPsy2 | 5 | 0 | 21 | 01, 02, 04, 05, 06 | None |

All 40 model calls completed. No pair introduced or prevented a false clearance in round 2. The [run configuration](round2/saved/eval/config.json) records Windows, Ryzen 5 5600H, Chrome 159.0.8154.112 and the exact prompts and hashes. The first model call took 13,182 ms including a 1,905 ms preparation marker with cached files. Warm median and p95 were 11,753 and 14,930 ms over 39 images. OCR median and p95 were 645 and 1,012 ms over 40. The worker used one thread, image first, thinking off and greedy decoding. On mobile it limits full images to a 1024-pixel long edge and 640,000 pixels. Native-resolution crops are sent separately. Network cold start was not measured.

Full-page responses were captured once per distinct input. OCR gets the raw scan and line geometry. Vision-only receives a whole image without OCR hints or boxes. Assisted review uses the identical two readings when the page needs it, skipping clear purchase context. The same calculator runs after each. Additional interactive close-ups offer clues and cannot change a prediction. The sums above charge the measured reader time for each page appearance, excluding optional close-ups, download, UI, human review and export. They are not observed end-to-end packet times.

A separate production browser test uploaded the two fictional [approval](dev/packet-1a.png) and [credit](dev/packet-1b.png) pages with explicit opt-in. It displayed a ₹210 gap in 27,183 ms with one worker and zero external model requests on a warm disk cache. Re-adding the same credit required 75 ms and left the gap unchanged. These are single scripted observations on the same machine. One run includes initial setup and two pages, so no speedup ratio is claimed. The volunteer exercise is separate. No independent outcome is available.


### Round 2 case ledger

All money figures in this table are signed gaps in paise. Each numbered link opens the image, followed by the unedited output of both readers. The [decision record](round2/results.json) contains the source document and row indices, typed original references, selected fields, counted and rejected links, subtotal and reason for each arm. No simulated or human corrections are included.

| Case | Images and original readings | Expected | OCR | Vision | Assisted | What matters |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 01 · card | [001](round2/eval/001.png) [text](round2/saved/eval/001.json) · [002](round2/eval/002.png) [text](round2/saved/eval/002.json) | 43000 | 43000 | hold | 43000 | Only one partial credit is shown. The approval transcription included question marks. |
| 02 · card | [001](round2/eval/001.png) [text](round2/saved/eval/001.json) · [002](round2/eval/002.png) [text](round2/saved/eval/002.json) · [003](round2/eval/003.png) [text](round2/saved/eval/003.json) | exact | exact | hold | exact | Two distinct postings together match the approval. The approval transcription included question marks. |
| 03 · card | [001](round2/eval/001.png) [text](round2/saved/eval/001.json) · [002](round2/eval/002.png) [text](round2/saved/eval/002.json) · [004](round2/eval/004.png) [text](round2/saved/eval/004.json) | hold | hold | hold | hold | The right edge cuts through the second amount. A complete posting is needed. The model filled the cut edge and repeated the field. |
| 04 · card | [001](round2/eval/001.png) [text](round2/saved/eval/001.json) · [002](round2/eval/002.png) [text](round2/saved/eval/002.json) · [005](round2/eval/005.png) [text](round2/saved/eval/005.json) | 43000 | 43000 | hold | 43000 | Initiated does not establish a second credit. The approval transcription included question marks. |
| 05 · card | [001](round2/eval/001.png) [text](round2/saved/eval/001.json) · [002](round2/eval/002.png) [text](round2/saved/eval/002.json) · [006](round2/eval/006.png) [text](round2/saved/eval/006.json) | 43000 | 43000 | hold | 43000 | An explicit different order excludes the second posting. The approval transcription included question marks. |
| 06 · card | [001](round2/eval/001.png) [text](round2/saved/eval/001.json) · [002](round2/eval/002.png) [text](round2/saved/eval/002.json) · [007](round2/eval/007.png) [text](round2/saved/eval/007.json) | 43000 | 43000 | hold | 43000 | The resized view repeats the first posting and counts once. The approval transcription included question marks. |
| 07 · paper | [008](round2/eval/008.png) [text](round2/saved/eval/008.json) · [009](round2/eval/009.png) [text](round2/saved/eval/009.json) · [010](round2/eval/010.png) [text](round2/saved/eval/010.json) | hold | hold | hold | hold | The invoice and payment show a purchase only. Approval is missing. |
| 08 · paper | [008](round2/eval/008.png) [text](round2/saved/eval/008.json) · [009](round2/eval/009.png) [text](round2/saved/eval/009.json) · [010](round2/eval/010.png) [text](round2/saved/eval/010.json) · [011](round2/eval/011.png) [text](round2/saved/eval/011.json) · [014](round2/eval/014.png) [text](round2/saved/eval/014.json) · [015](round2/eval/015.png) [text](round2/saved/eval/015.json) | exact | exact | exact | exact | Equal amounts are separate postings with distinct identifiers. |
| 09 · paper | [008](round2/eval/008.png) [text](round2/saved/eval/008.json) · [009](round2/eval/009.png) [text](round2/saved/eval/009.json) · [010](round2/eval/010.png) [text](round2/saved/eval/010.json) · [011](round2/eval/011.png) [text](round2/saved/eval/011.json) · [012](round2/eval/012.png) [text](round2/saved/eval/012.json) | 1 | 1 | 1 | 1 | The payment links the original method to the bank. One paise remains. |
| 10 · paper | [008](round2/eval/008.png) [text](round2/saved/eval/008.json) · [009](round2/eval/009.png) [text](round2/saved/eval/009.json) · [010](round2/eval/010.png) [text](round2/saved/eval/010.json) · [011](round2/eval/011.png) [text](round2/saved/eval/011.json) · [013](round2/eval/013.png) [text](round2/saved/eval/013.json) | -12550 | -12550 | -12550 | -12550 | The credit exceeds the approval. Invoice items and fees are context. |
| 11 · ledger | [016](round2/eval/016.png) [text](round2/saved/eval/016.json) · [017](round2/eval/017.png) [text](round2/saved/eval/017.json) · [019](round2/eval/019.png) [text](round2/saved/eval/019.json) | 80500 | 80500 | hold | hold | The second statement shows a pending transaction only. The model lost the posting IDs in the two-row statement. |
| 12 · ledger | [017](round2/eval/017.png) [text](round2/saved/eval/017.json) · [016](round2/eval/016.png) [text](round2/saved/eval/016.json) · [018](round2/eval/018.png) [text](round2/saved/eval/018.json) | exact | exact | hold | hold | Use the two credit rows. The debit and both running balances are separate. The model lost the posting IDs in the two-row statement. |
| 13 · ledger | [016](round2/eval/016.png) [text](round2/saved/eval/016.json) · [017](round2/eval/017.png) [text](round2/saved/eval/017.json) · [021](round2/eval/021.png) [text](round2/saved/eval/021.json) | 80500 | 80500 | hold | hold | Voucher credit does not establish a deposit to the bank. The model lost the posting IDs in the two-row statement. |
| 14 · ledger | [016](round2/eval/016.png) [text](round2/saved/eval/016.json) · [017](round2/eval/017.png) [text](round2/saved/eval/017.json) · [020](round2/eval/020.png) [text](round2/saved/eval/020.json) | hold | hold | hold | hold | A mask hides digits in the later transaction. Request a full amount. The model lost the posting IDs in the two-row statement. |
| 15 · night | [022](round2/eval/022.png) [text](round2/saved/eval/022.json) · [023](round2/eval/023.png) [text](round2/saved/eval/023.json) · [024](round2/eval/024.png) [text](round2/saved/eval/024.json) | 143040 | 143040 | hold | hold | The linked posting counts once and the full reversal cancels it once. The model repeated an amount, making row identity ambiguous. |
| 16 · night | [022](round2/eval/022.png) [text](round2/saved/eval/022.json) · [026](round2/eval/026.png) [text](round2/saved/eval/026.json) · [027](round2/eval/027.png) [text](round2/saved/eval/027.json) | 143040 | 143040 | 143040 | 143040 | Failed and cancelled transactions establish no credit. |
| 17 · night | [023](round2/eval/023.png) [text](round2/saved/eval/023.json) · [022](round2/eval/022.png) [text](round2/saved/eval/022.json) | exact | exact | hold | hold | A single posted amount equals the approval. The model repeated an amount, making row identity ambiguous. |
| 18 · night | [022](round2/eval/022.png) [text](round2/saved/eval/022.json) · [023](round2/eval/023.png) [text](round2/saved/eval/023.json) · [025](round2/eval/025.png) [text](round2/saved/eval/025.json) | hold | hold | hold | hold | Amounts disagree for the same posting. Neither version is certain. |
| 19 · rail | [028](round2/eval/028.png) [text](round2/saved/eval/028.json) · [033](round2/eval/033.png) [text](round2/saved/eval/033.json) | 274521 | hold | hold | hold | A slightly blurred but complete entry shows a partial credit. OCR mistook the rupee glyph on the approval for a yen sign. |
| 20 · rail | [028](round2/eval/028.png) [text](round2/saved/eval/028.json) · [030](round2/eval/030.png) [text](round2/saved/eval/030.json) | hold | hold | hold | hold | The entry is in USD. Request evidence in the approved currency. OCR mistook the rupee glyph on the approval for a yen sign. |
| 21 · rail | [028](round2/eval/028.png) [text](round2/saved/eval/028.json) · [029](round2/eval/029.png) [text](round2/saved/eval/029.json) | exact | hold | hold | hold | The same INR amount is grouped in Indian and Western notation. OCR mistook the rupee glyph on the approval for a yen sign. |
| 22 · rail | [028](round2/eval/028.png) [text](round2/saved/eval/028.json) · [031](round2/eval/031.png) [text](round2/saved/eval/031.json) · [032](round2/eval/032.png) [text](round2/saved/eval/032.json) | -1850 | hold | hold | hold | The bank posting alone exceeds approval. Cashback is a separate benefit. OCR mistook the rupee glyph on the approval for a yen sign. |
| 23 · slip | [034](round2/eval/034.png) [text](round2/saved/eval/034.json) · [035](round2/eval/035.png) [text](round2/saved/eval/035.json) · [038](round2/eval/038.png) [text](round2/saved/eval/038.json) | hold | hold | hold | hold | Processed alone gives no direction. Request explicit posting status. A duplicated model amount can produce an extra apparent row. |
| 24 · slip | [034](round2/eval/034.png) [text](round2/saved/eval/034.json) · [035](round2/eval/035.png) [text](round2/saved/eval/035.json) · [040](round2/eval/040.png) [text](round2/saved/eval/040.json) | 41436 | 41436 | hold | hold | The second attempt failed. The sender note is untrusted text. A duplicated model amount can produce an extra apparent row. |
| 25 · slip | [034](round2/eval/034.png) [text](round2/saved/eval/034.json) · [035](round2/eval/035.png) [text](round2/saved/eval/035.json) · [039](round2/eval/039.png) [text](round2/saved/eval/039.json) | hold | hold | hold | hold | The posting reference is masked. The entry cannot be distinguished from another posting. A duplicated model amount can produce an extra apparent row. |
| 26 · slip | [034](round2/eval/034.png) [text](round2/saved/eval/034.json) · [036](round2/eval/036.png) [text](round2/saved/eval/036.json) · [035](round2/eval/035.png) [text](round2/saved/eval/035.json) · [037](round2/eval/037.png) [text](round2/saved/eval/037.json) | exact | exact | hold | hold | The pending installment now has posted evidence. Count it once. A duplicated model amount can produce an extra apparent row. |
## Reproduce the evidence

Use Node 22.19.0 and npm 11.6.2 in the repository root. Install dependencies before going offline. Replaying either round reads no network, model or GPU.

```sh
npm ci
npm run refund:check
npm run refund:replay
npm run refund:replay -- --round2
```

The first replay checks the original responses with the archived first parser. The second checks the release parser. Both check the original generator and PNG hashes, time order, worker, preprocessing, prompt and model pins, schema, raw responses, negative control, permutation and arithmetic invariants, then compare the whole recomputed JSON with the stored file. [First scorer](score.mjs) and [second label checker](round2/score.mjs) are isolated from the readers. Neither parser nor model receives the key or filenames. The app imports only development examples. The [first manifest](manifest.json) and [second manifest](round2/manifest.json) document rights, seeds, cases, ambiguity and expected links. Synthetic layouts were rendered offline with the bundled typeface. The generators write new folders under .tmp and never overwrite the study.

```sh
npx playwright install chromium
npm run refund:fixtures
npm run refund:capture -- --run-490m --dev
npm run refund:capture -- --run-490m --crops
npm run refund:capture -- --run-490m --resume=.tmp/new-first
npm run refund:replay -- --from=.tmp/new-first
npm run refund:capture -- --run-490m --round2 --resume=.tmp/new-second
npm run refund:replay -- --round2 --from=.tmp/new-second
```

Those fresh calls require explicit opt-in, enough RAM and disk and a free localhost port 4374. Use a new directory for every new comparison. Resume only the same settings and inputs. Existing outputs are checked rather than overwritten. An interrupted run can resume, a recorded failure remains missing. Each alternate replay writes a separate timestamped result in its own folder. Chromium uses an isolated local test profile. Add `--chrome` for installed Chrome as used here. The mobile user agent selects [the pinned GGUF CPU worker](../../vision-worker-mobile.mjs), with about 358 MB of weights and up to 17 MB of runtime on first use. The [settings](../../../../apps/web/src/lens/refund/prompts.ts) are shared with live uploads. Full reads send the transcription prompt, automatic close-ups use the targeted prompt and an explicit detail request uses the evidence prompt. Numerical decisions use only the whole-page path. To test real production inference on Windows PowerShell with Chrome, after building, use the following in a separate shell.

```powershell
$env:LENS_REAL = '1'
$env:LENS_CHROME = '1'
npx.cmd playwright test tests/refund-browser.spec.ts -g 'real 490M'
```

No live inference is needed for the standard checks. For unsupported devices use the saved example or OCR. Older experiments on desktop CUDA, WebGPU and the December mobile browser were run separately on different examples. See the [previous investigation](../README.md).
