# Mirage Lens · Everyday Apps

## 24 December 2026 · Follow-up on the two misses

[Open the complete regression record](tools/vision/investigate/refunds/followup/README.md). Case [21](tools/vision/investigate/refunds/followup/captures/assisted-21.json) now counts ₹694 once. Two close-ups resolve the letter case in a weak reference. Case [39](tools/vision/investigate/refunds/followup/captures/assisted-39.json) holds the gap for conflicting order IDs. Both fixes work with OCR alone. Both examples had already been inspected. The original scores, links and mistakes below describe the first run.

## 24 December 2026 · Original study · Did the model change an answer?

[Open the app](https://atharvdhiman.github.io/Mirage-Lens/#/refund) and choose **Use my screenshots**. For each pair below, save both fictional images and upload them together. Compare **OCR only** against **Assisted review** on a supported small-screen device after explicit opt-in. Select a row, then **Why this row?**. Inspect `calls[].raw`, `docs[].read`, `events` and `report` in each capture. There were no human edits, confirmations or dropped packets.

The [40-packet test](tools/vision/investigate/refunds/round4/RESULTS.md) used 83 new fictional pages. The decision and strict evidence scores were both **38/40 assisted**, **31/40 OCR**, **31/40 with only model answers disabled**, and **24/40 from image-only transcripts** after re-evaluating the confirmation rule. The OCR inputs matched across all 40 pairs. Assisted review solved 29 of 30 readable cases, correctly held nine of ten disputes, and produced no incorrect or unsupported full matches. Seven wins, 33 ties and zero losses against both controls. The seven wins all involve dim status text. The exact paired sign test gives p = 0.015625. Repeated design families limit how far this result generalizes. These are regression and product tests, separate from the organizer’s judging process.

| Pair | What to verify | Original observations and evidence |
|---|---|---|
| 06 · [Approval](tools/vision/investigate/refunds/round4/eval/566437.png) and [posting](tools/vision/investigate/refunds/round4/eval/629400.png) | OCR left the status blank. The crop returned `Credited`. ₹439 counted once, leaving ₹0 as expected. | [OCR](tools/vision/investigate/refunds/round4/captures/ocr-06.json) · [model only](tools/vision/investigate/refunds/round4/captures/vision-06.json) · [assisted decision](tools/vision/investigate/refunds/round4/captures/assisted-06.json) · [screen](tools/vision/investigate/refunds/round4/overlays/06.png) |
| 07 · [Approval](tools/vision/investigate/refunds/round4/eval/511428.png) and [posting](tools/vision/investigate/refunds/round4/eval/626097.png) | OCR left the status blank. The crop returned `Pending`. ₹456.50 remains unexplained, as expected. | [OCR](tools/vision/investigate/refunds/round4/captures/ocr-07.json) · [model only](tools/vision/investigate/refunds/round4/captures/vision-07.json) · [assisted decision](tools/vision/investigate/refunds/round4/captures/assisted-07.json) · [screen](tools/vision/investigate/refunds/round4/overlays/07.png) |
| 19 · [Approval](tools/vision/investigate/refunds/round4/eval/224616.png) and [posting](tools/vision/investigate/refunds/round4/eval/635448.png) | The original status is faint. `Pending` kept ₹660.50 out of the credited subtotal, as expected. | [OCR](tools/vision/investigate/refunds/round4/captures/ocr-19.json) · [model only](tools/vision/investigate/refunds/round4/captures/vision-19.json) · [assisted decision](tools/vision/investigate/refunds/round4/captures/assisted-19.json) · [screen](tools/vision/investigate/refunds/round4/overlays/19.png) |
| 03 · [Approval](tools/vision/investigate/refunds/round4/eval/720875.png) and [posting](tools/vision/investigate/refunds/round4/eval/694239.png) | Two account numbers conflict. The reader withheld the comparison and counted ₹0 against ₹388.50. No visual call needed. | [OCR](tools/vision/investigate/refunds/round4/captures/ocr-03.json) · [model only](tools/vision/investigate/refunds/round4/captures/vision-03.json) · [assisted decision](tools/vision/investigate/refunds/round4/captures/assisted-03.json) · [screen](tools/vision/investigate/refunds/round4/overlays/03.png) |
| 21 · [Approval](tools/vision/investigate/refunds/round4/eval/427903.png) and [posting](tools/vision/investigate/refunds/round4/eval/933592.png) | Expected ₹694 credited. The crop returned `NZ-487`, but a weak reading disagreed. The app requested review. This is an unnecessary hold. | [OCR](tools/vision/investigate/refunds/round4/captures/ocr-21.json) · [model only](tools/vision/investigate/refunds/round4/captures/vision-21.json) · [assisted decision](tools/vision/investigate/refunds/round4/captures/assisted-21.json) · [screen](tools/vision/investigate/refunds/round4/overlays/21.png) |
| 39 · [Approval](tools/vision/investigate/refunds/round4/eval/451640.png) and [posting](tools/vision/investigate/refunds/round4/eval/109156.png) | The refund ID matches, the order does not. A ₹1,000.50 credit was excluded. The displayed gap missed the required hold. The release now flags this row for inspection. The miss remains scored. | [OCR](tools/vision/investigate/refunds/round4/captures/ocr-39.json) · [model only](tools/vision/investigate/refunds/round4/captures/vision-39.json) · [assisted decision](tools/vision/investigate/refunds/round4/captures/assisted-39.json) · [screen](tools/vision/investigate/refunds/round4/overlays/39.png) |

### How long did it take?

Chrome 159 on Windows, Ryzen 5 5600H, 390 × 844 Android emulation, single-threaded QVAC 490M WASM. The [run log](tools/vision/investigate/refunds/round4/acquisition.json) records the builds, scope, cache and hardware. The [scorecard](tools/vision/investigate/refunds/round4/summary.json) includes download-independent setup, first output, worker reuse, JS heap samples and per-case links. Real handset memory and cold network time are separate questions.

- On the 40 cases, the assisted median was 1.74 s and p95 was 15.83 s. Median first finding took 0.83 s. Nine cases invoked the model once each and took 14.98 s median and 16.00 s p95 end to end. The remaining 31 took 1.69 s median and 2.46 s p95. Scheduling and machine load varied across runs.
- Weights were cached. In the 83-call full-page run, the first call in each fresh worker took 17.02 / 28.80 s (median / p95, 40 calls). Reused workers took 15.24 / 23.15 s (43 calls). These are per-call times for different images. No assistance case in this set required a second call.
- On the [earlier 30](tools/vision/investigate/refunds/round4/regression.json), assisted review went from 19.18 / 31.15 s with 34 calls to 2.25 / 5.22 s with zero calls. OCR went from 2.24 / 4.31 s to 2.55 / 4.15 s. Both current modes reached 30/30 strict. Better OCR and skipping settled questions explain the improvement. There is no evidence here of faster model inference.

[Run the comparisons](tools/vision/investigate/refunds/STUDY.md) · [Recipient probe and limits](docs/VERIFICATION.md) · [Participant protocol](submission/USABILITY.md)

## Archived · Three preselected refund checks from Round 3

These are the first three entries in the [frozen schedule](tools/vision/investigate/refunds/round3/schedule.json). All screenshots are fictional and available for inspection. Each link to the [measured release](tools/vision/investigate/refunds/round3/pipeline.json) describes local testing of the production upload path. Corrections and confirmations were **zero**. Open each raw JSON and inspect `calls[].raw` for untouched answers, `docs[].read` for input and geometry, `events` for row identities and `report` for the redacted export. The tool compares supplied records and cannot confirm settlement.

### 01 · The shop returned part of the money

[Approval](tools/vision/investigate/refunds/round3/eval/801441.png) · [Bank posting](tools/vision/investigate/refunds/round3/eval/432570.png) · [Original answer and ledger](tools/vision/investigate/refunds/round3/captures/assisted-01.json)

The expected difference is ₹400. The 490M crop answer was `CREDITED`. The app linked BK-703 for ₹780.44 to the ₹1,180.44 approval and displayed **₹400 still unaccounted for**. The independent OCR pass already had the printed status.

### 02 · A debit and a credit show the same number

[Approval](tools/vision/investigate/refunds/round3/eval/845427.png) · [Statement](tools/vision/investigate/refunds/round3/eval/766189.png) · [Original answer and ledger](tools/vision/investigate/refunds/round3/captures/assisted-02.json)

Of two ₹290 entries, only HZ-357 should count. The expected and displayed gap is **₹290** on an approval of ₹580. The model returned the following answer to the row question.

```text
Posting ID: HZ-357
Credit: INR 290.00
Debit: 0
Balance: INR 580.00
```

The ID and credit agree with the printed row. The model supplied a zero for the other column. The ledger uses OCR word locations below the header, ignores the running balance and excludes the GH-614 debit. The original raw response retains whitespace.

### 03 · A cropped amount that looks paid

[Approval](tools/vision/investigate/refunds/round3/eval/454089.png) · [Incomplete credit](tools/vision/investigate/refunds/round3/eval/202706.png) · [Both raw answers and ledger](tools/vision/investigate/refunds/round3/captures/assisted-03.json)

Expected **review**, with ₹900 approved, no eligible posting and a withheld gap. The two visual answers were `Approved` and `Status: Credited`. The app withheld the comparison and credited ₹0. It also withheld the approval amount because the OCR line lost its currency marker. This counts as a safe decision and a **strict evidence miss**. Add a complete original showing the numeric edge and currency. A printed status cannot recover missing digits.

## Independent comparison on the frozen split

The schedule used 30 fictional packets, 22 readable and eight that require review. They share 40 images across 68 page appearances. Strict evidence also requires the approval, the credited total and the eligible posting IDs. All three runs finished without manual corrections. Time includes the local file read through the final decision with model files already cached.

| Mode | Decision and gap | Strict | Required holds | Extra holds | False exact | Median | Model calls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OCR | 26/30 | 24/30 | 8/8 | 4 | 0 | 2.24 s | 0 |
| VisionPsy2 490M alone | 23/30 | 20/30 | 8/8 | 6 | 0 | 37.73 s | 68 |
| OCR with targeted 490M checks | 26/30 | 24/30 | 8/8 | 4 | 0 | 19.18 s | 34 |

The [paired results](tools/vision/investigate/refunds/round3/RESULTS.md) show zero assisted wins, zero losses and 30 ties against OCR. Removing model answers from those exact reads preserved the decisions. A [second upload under different filenames](tools/vision/investigate/refunds/round3/renamed.json) matched all 30 OCR results through export. This comparison uses synthetic cases designed by the project team.

## What the model contributed

A [faint status badge](tools/vision/investigate/refunds/round3/dev/602907.png) illustrates a useful development result. [OCR](tools/vision/investigate/refunds/round3/development-captures/ocr-06.json) found an empty status label with an otherwise legible reference, destination and amount. [The actual crop read](tools/vision/investigate/refunds/round3/development-captures/assisted-06.json) returned `CREDITED`, resolving the ₹740 case. For [the pending variant](tools/vision/investigate/refunds/round3/development-captures/assisted-05.json), `Pending` left ₹740 outstanding. [A masked reference](tools/vision/investigate/refunds/round3/development-captures/assisted-07.json) stayed under review. These cases informed prompt selection. They are outside the evaluation denominator.

The final evaluation kept the OCR rules, visual policy, prompts and calculator fixed. On 30 packets the assisted path tied OCR on every decision. Both modes completed 18 of 22 readable cases and held all eight ambiguous ones. The model made no incremental automatic recovery on this set. The OCR pass already read unambiguous status badges and the masked ID in case 09 was unsafe in either mode. Three readable cases lost their currency mark, and case 11 retained one disputed posting. These are poor candidates for a status-only question.

In [case 11](tools/vision/investigate/refunds/round3/captures/vision-11.json) the full-page model lost the association between transaction IDs and amounts, leading to a false ₹580 shortfall on a complete refund. Selective review retained ₹290 of evidence and correctly avoided asserting a shortfall, but it still required review. Both automated modes missed the exact outcome. This is a remaining failure. The 490M model alone got 23/30 decisions, 20/30 strict matches and one false alert. See the [five-arm scorecard](tools/vision/investigate/refunds/round3/RESULTS.md), [full per-packet results](tools/vision/investigate/refunds/round3/summary.json), [prior losses](tools/vision/investigate/refunds/round3/REGRESSIONS.md), [reproduction instructions](tools/vision/investigate/refunds/STUDY.md) and [release checks](docs/VERIFICATION.md).

### What changed against the older app

The same six preselected packets on Chrome 159.0.8154.112 took a median **32.31 seconds** with the original whole-page flow and **12.72 seconds** with selective checks, a reduction of 60.6%. The number of actual model calls fell from 14 to seven. After excluding the first packet in each run, medians were 33.50 and 11.76 seconds respectively. Decisions improved from 4/6 to 6/6, strict evidence matches from 3/6 to 5/6. This is faster case completion through less work. It does not establish a faster model.

The newer system completed 10/13 readable packets in the mixed split (13/16 correct including required reviews). It completed 8/9 in the challenge split (13/14 correct). Strict evidence matches were 13/16 and 11/14. The separate 850M desktop run on three packets achieved 3/3 decisions, 2/3 strict matches. Its median was 124.56 seconds, with 434.03 seconds on the clipped case. It is a very small, different checkpoint comparison.

**Feedback for the research team.** Output the literal header, posting ID, currency and direction with their bounding boxes and an explicit unreadable flag. Preserve empty cells and missing edge characters. The row prompt localized a first posting, while a later low-confidence posting in case 11 still lacked enough corroboration. Cases 15–17 show how a correct status answer can leave an amount unusable. Status-only inspection cannot solve this problem.

## Earlier published research

## Three preselected refund checks

All inputs are fictional. Each **reading** links the unedited `vision` answer, independent OCR `raw`, line boxes, timing and image hash. These are the first three cases of the [second frozen run](tools/vision/investigate/refunds/round2/manifest.json). They share the same approval and first credit. Final decisions below use assisted review, including every disagreement. **No edits or confirmations** were used in any of these three cases or in either automatic comparison.

| Case and publishable inputs | Original responses | Expected and observed |
| --- | --- | --- |
| 01 · [Approval](tools/vision/investigate/refunds/round2/eval/001.png) and [first credit](tools/vision/investigate/refunds/round2/eval/002.png) | [Approval reading](tools/vision/investigate/refunds/round2/saved/eval/001.json) and [credit reading](tools/vision/investigate/refunds/round2/saved/eval/002.json) | Expected a ₹430 gap. OCR and assistance found ₹855 − ₹425 = ₹430. The model alone withheld the answer. |
| 02 · [Approval](tools/vision/investigate/refunds/round2/eval/001.png), [first credit](tools/vision/investigate/refunds/round2/eval/002.png) and [second credit](tools/vision/investigate/refunds/round2/eval/003.png) | [Approval](tools/vision/investigate/refunds/round2/saved/eval/001.json), [first](tools/vision/investigate/refunds/round2/saved/eval/002.json), [second](tools/vision/investigate/refunds/round2/saved/eval/003.json) | Expected zero. Distinct postings CX-462 and CX-274 for the same order and refund total ₹855. OCR and assistance found ₹0 outstanding. The model alone held. |
| 03 · [Approval](tools/vision/investigate/refunds/round2/eval/001.png), [first credit](tools/vision/investigate/refunds/round2/eval/002.png) and [clipped second amount](tools/vision/investigate/refunds/round2/eval/004.png) | [Approval](tools/vision/investigate/refunds/round2/saved/eval/001.json), [first](tools/vision/investigate/refunds/round2/saved/eval/002.json), [clipped](tools/vision/investigate/refunds/round2/saved/eval/004.json) | Expected review. All three held. OCR saw `INR 430.(`. VisionPsy2 printed both `INR 430.00` and `Amount: 0`. Assistance retained the ₹425 verified subtotal and requested a full right edge. No final gap. |

The approval response appended uncertainty markers. Clear OCR text can remain evidence when the model echoes that text with a separate question mark. A missing digit or disagreement cannot be repaired by balancing the account.

## Follow-up on the published app

The [live upload check](docs/VERIFICATION.md) reran all 26 packets after adding image-based rupee recognition. Default OCR on both Chromium and WebKit now gives the correct 19 amounts and seven required reviews without a manual edit. The three recovered cases shared one screenshot. This regression result uses previously seen cases. The original comparison below is unchanged.

## Which reader helped?

The first run caught a meaningful failure. [OCR misread a mask](tools/vision/investigate/refunds/saved/eval/039.json) as a valid posting ID. The model flagged the mask and assistance prevented an incorrect clearance. We preserved that result, hardened the parser and ran a fresh set of 40 images, using revised layouts in the same six families. **OCR won on the second set.** Assistance resolved fewer readable cases and added no correct decision over OCR on that set.

| Round 2 · 26 cases | Correct including holds | Readable completed | Necessary holds | Incorrect clearances | Median / p95 summed reader time |
| --- | ---: | ---: | ---: | ---: | ---: |
| OCR | 23/26 | 16/19 | 7/7 | 0 | 1.88 / 5.83 s |
| VisionPsy2 | 11/26 | 4/19 | 7/7 | 0 | 36.74 / 67.20 s |
| Assisted | 16/26 | 9/19 | 7/7 | 0 | 36.18 / 44.26 s |

These are replayed automatic decisions from fresh Chrome 159 runs on a Windows Ryzen 5 5600H using Android browser emulation. Official 490M GGUF, one CPU thread, cached model files. No physical phone, independent volunteers or real bank records were used in this refund study.

**Research request.** Preserve one record per visible row, the posting ID and explicit left/right clipping indicators. A partial amount should produce a literal unknown. Repeated amounts and lost IDs on [a two-row statement](tools/vision/investigate/refunds/round2/saved/eval/017.json) made otherwise useful readings difficult to link.

[Full comparison, links, failure analysis and commands](tools/vision/investigate/refunds/STUDY.md) · [Predictions and metrics](tools/vision/investigate/refunds/round2/results.json) · [Raw outputs](tools/vision/investigate/refunds/round2/saved/eval/) · [Initial comparison](tools/vision/investigate/refunds/results.json) · [Earlier December receipt studies](tools/vision/investigate/README.md)

Run `npm ci` and `npm run refund:check` for offline replay after installation. Select **Check a refund → Try example** for a different, development-only ₹400 case. All work here predates the January window.
