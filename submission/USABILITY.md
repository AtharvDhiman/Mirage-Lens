# Refund Investigator · Private volunteer exercise

Open the local build at `#/refund`. A volunteer should choose **Try volunteer exercise** without being told the expected result. A random pair of fictional documents opens. Find the approval, check the credit against its source and indicate whether the credit is short, exact, higher or unclear. Correct any reading only from the original. A facilitator can observe whether the participant locates both sources unaided. Do not supply real screenshots.

Record the choice once. Time runs from opening the packet through the final choice. Optional structured feedback avoids identifying free text. Download anonymous task only if the participant agrees. The JSON includes completion, elapsed seconds, selected result, current reader decision, number of review actions and feedback category. There is no automatic transmission. A reload loses unsaved data. Do not treat the app’s own answer as independent ground truth. Compare to the visible numbers separately. Report attempted and completed tasks, time, corrections and unassisted agreement separately from the model study. No independent results were collected in this release.

## Previous exercises

# Mirage Lens volunteer test

**Protocols only. No volunteer sessions or results are reported here.** The first exercise tests whether a person can check a text receipt. The second covers file upload, reading, review and export. Keep the results separate. Both use fictional documents. Neither can verify a payment.

Participation, sharing a file and allowing anonymous reporting are separate choices. A volunteer can skip a task or stop at any time. Do not ask for names, logins, personal records, device identifiers or screen recordings. Keep files on the volunteer's device unless they choose to share. Agree how long to keep any shared notes and honor requests to discard them.

## 1. Randomized text receipts

### For the volunteer

1. Open [Mirage Lens](https://atharvdhiman.github.io/Mirage-Lens/). Near the bottom, expand **Try a 60-second challenge** and choose **Volunteer test**. The separate **Start challenge** button reuses the gallery receipt for practice.
2. Optionally say whether you have seen this test or its answers before. Choose **Open first receipt**. Check the printed total against the subtotal plus tax minus discount. Use **Show Lens check** whenever you want help.
3. Choose your first answer, including **I’m not sure** if needed. Open the next receipt when ready. Complete three receipts at your own pace. Each timer runs from opening the receipt to answering it, including time spent away from the tab.
4. Review the calculations and optionally choose a device category and clarity rating. **Save feedback JSON** downloads a file to your device. Saving and sharing are separate choices. The site sends no responses. You can stop at any time with **Exit and clear test**. Closing the panel also clears the in-page exercise. Previously downloaded files remain on your device.

### For the facilitator

- Ask for voluntary participation before starting. Use the participant’s own device where possible. Do not ask for personal screenshots, logins or names. Do not show solutions, prompt the person to open checks or coach during a timed answer.
- Each run draws three distinct cards from a fixed nine-card pool without replacement. Repeated runs may reuse cards. The optional calculation uses the app’s receipt checker. A separate integer-cent comparison scores the first answer. Results appear only after the third response.
- Ask separately for permission to use a completed file in an anonymized summary. Accept at most the first completed run per volunteer. Do not publish raw files or personal details. An optional `mirage-volunteer.json` contains a fixed exercise version, prior exposure, device, clarity and three ordered responses with the fictional card number, answer, correctness, rounded-up seconds and check use. Skipped selections are null.
- Report volunteer and receipt counts separately. Report first-answer accuracy including unsure answers, median seconds, check opens and rating counts. Separate prior exposure and missing answers to that question, physical devices and emulation. Keep practice files and automated QA out of human outcomes. Check use is self-selected, so a score difference cannot establish causation.

## 2. Full upload, review and export

### Briefing for the volunteer

> Use each supplied fictional image once. Decide whether the figures agree, differ or need review. Say your first answer aloud, then check the figures against the image. You may zoom, compare readings and correct visible values. Leave unreadable amounts unresolved. Tell me your final answer and why. Save the report, open it and check whether it reflects your decision. You can stop or decline the optional model download at any time.

### Facilitator preparation

1. Use the [hosted app](https://atharvdhiman.github.io/Mirage-Lens/) or a [local production preview](../docs/DEPLOY.md#build-and-test). Record the build actually served, browser and physical device category or emulation profile. Ask whether the person has seen the examples or answers. Keep familiar or uncertain cases separate. Developers already know these six images. Use new, frozen inputs for an independent January evaluation.
2. Explain the download before asking for opt-in. Use an unmetered connection or previously cached weights. The mobile CPU reader uses about 358 MB plus up to 17 MB of runtime files. Desktop WebGPU uses about 810 MB plus 28 MB. Downloads can repeat. If the person declines, offer one OCR-only set and mark the comparison unavailable. Record unsuccessful or canceled model starts separately.
3. Prepare the PNGs from the facilitator key with neutral filenames. Keep solutions and case IDs out of the briefing. Leave **108-image study** closed because it explains two of the trials. For participants who opt into both modes, use each set once on the same device. To balance order and case difficulty, cycle through the four schedules below, starting at a randomly chosen row. Shuffle each set and record the order.

| Schedule | First set | Second set |
| --- | --- | --- |
| 1 | X with OCR | Y with OCR + live model |
| 2 | Y with OCR | X with OCR + live model |
| 3 | X with OCR + live model | Y with OCR |
| 4 | Y with OCR + live model | X with OCR |

### Running each set

1. Start with a fresh tab for each set. For **OCR**, leave auto-read off and use the text scan only. For **OCR + live model**, choose **Auto-read with VisionPsy2 → Read and enable** on the gallery receipt. Record the setup time separately, including any download. Wait for **Live 490M** or **Live 850M** and check that auto-read is on. The gallery warm-up is outside the scored tasks. Keep the tab visible.
2. Start a stopwatch at **Upload screenshot**. Let the volunteer choose the supplied file. Wait for processing to finish and record the first automatic verdict and actual reader before any edit or approval. In the model set verify the live label for each upload. Record fallback, errors and abandoned attempts. Do not count an OCR fallback as a completed model read.
3. Record the volunteer’s first answer and elapsed seconds. Observe without coaching. Count fields corrected or re-entered and note any confirmation, reader switch, help given and the final answer and time. Record the final on-screen verdict separately. The result can be **Needs review** even when the person knows the answer.
4. Under **Keep the evidence**, use **Download report** with the detailed option off. Have the volunteer open the downloaded HTML locally. Record whether it opens and whether the verdict, calculation and corrections match the final screen. Stop the timer when checked. A download prompt alone leaves export success unverified.
5. Optionally use **Review metrics · A only → Save review metrics JSON** before replacing the image. [Review metrics](../docs/REVIEW-METRICS.md) omit field values and count only changes still present. Re-entering an unchanged amount can count as zero. The activity estimate excludes processing and can miss reading time. Use the stopwatch for task duration. For the next trial upload the next file in the same tab. **Clear image** switches off auto-read.

### Facilitator key

<details>
<summary>Open the six source images and answers away from the volunteer</summary>

Use the [frozen labels](../tools/vision/investigate/fieldtest/cases.json) to score after the session.

| Set | Fictional input | Expected outcome and reason |
| --- | --- | --- |
| X | [001 · Receipt](../tools/vision/investigate/fieldtest/images/001.png) | Agree. $17.83 + $0.89 + $2.75 − $1.25 = $20.22. |
| X | [038 · Transfer](../tools/vision/investigate/fieldtest/images/038.png) | Needs review. The total debited is masked. |
| X | [072 · Trade](../tools/vision/investigate/fieldtest/images/072.png) | Differ. Profit is $24, but the return is 6% against 7% shown. |
| Y | [034 · Receipt](../tools/vision/investigate/fieldtest/images/034.png) | Differ. $48.52 + $3.88 + $1.55 = $53.95 against $51.45 shown. |
| Y | [062 · Transfer](../tools/vision/investigate/fieldtest/images/062.png) | Agree. $1,073.79 plus a zero fee matches the debit. |
| Y | [099 · Trade](../tools/vision/investigate/fieldtest/images/099.png) | Needs review. Only `$206.` is visible for the close price. Arithmetic cannot supply the hidden cents. |

</details>

### Recording and scoring

Copy this header into a private local worksheet. Use one anonymous session number per volunteer and one row per attempted file. Leave unobserved values blank. The app does not collect this worksheet.

```csv
session,build,browser,device_or_emulation,prior_exposure,schedule,order,case_id,assigned_mode,actual_reader,setup_seconds,expected,automatic,first_answer,first_seconds,fields_changed,fields_reentered,confirmed,final_reader,final_answer,final_screen,decision_seconds,export_opened,export_matches,elapsed_seconds,help_or_failure
```

- Report people, attempts and completions separately for each reader and device group. Count first and final correct answers, wrong clearances (agreement on a discrepancy or insufficient evidence), other wrong decisions, necessary holds and unnecessary holds on readable records. Report automatic and final app verdicts separately from volunteer answers.
- Count a complete task when the person and final screen give the expected answer and the reopened report matches. A justified hold can succeed. Report export successes over attempts, failures and incomplete sessions. Give medians for decision time, total time and changed fields with the number of observations. Keep setup time separate.
- Discuss unfamiliar layouts, confusing controls and missing data. Keep repeated trials, developer runs and simulated approvals out of volunteer counts. Report only consented aggregates. A small usability exercise cannot establish general model accuracy.
