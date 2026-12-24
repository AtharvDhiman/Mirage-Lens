# Mirage Lens · Refund Investigator

On [the device page](https://atharvdhiman.github.io/Mirage-Lens/#/refund/device), the result includes a short build ID and the number of passing fixtures. Check the separate model line to distinguish a fresh local read from OCR fallback. A device diagnostic, guided practice or a test by the author cannot count as an independent study session.

## Volunteer study · version 2

[Start the voluntary two-case study](https://atharvdhiman.github.io/Mirage-Lens/#/refund/study) · [Open the on-device checks](https://atharvdhiman.github.io/Mirage-Lens/#/refund/device)

![Scan to open the two-case study](../tools/vision/investigate/refunds/pilot/study.png)

**Status on 24 December 2026.** No independent reports received. The target is three to five willing people. Physical Android and iPhone tests of this build remain pending. Automated checks and previous device results stay separate. No participant-derived fixes or retests can yet be reported.

### For volunteers

1. Use only the built-in fictional examples. Select independent participation if you are completing this without assistance from the project team. Otherwise choose practice. Indicate whether you have already seen these cases.
2. Read the consent text. The first visual check may need approximately 375 MB on the mobile reader or 838 MB on a compatible desktop. Use an unmetered connection. Prefer no model download? Leave the volunteer study and try the separate device check with its visual option off.
3. Compare each approval with its bank record. Pick what happened, then the evidence you would ask for next. Choose a difficulty category if useful. Stop a slow scan to keep a failed attempt or withdraw to clear the entire session.
4. At the end you can inspect the exact JSON. Saving a copy is optional and requires separate consent. Nothing is uploaded. To opt into analysis, return the downloaded file privately to the owner in person or via a channel you already share. There is no configured online collection endpoint. Keep the file private. No screenshots or names are needed. If you cannot or do not want to return it, delete it or keep it yourself.

### What gets compared

One randomized pair covers an account discrepancy and a pending bank entry. Two independent random bits give each case and condition equal chances of going first. This balances assignments in expectation, without guaranteeing equal group sizes in a small pilot. Both conditions perform fresh OCR. The visual condition asks one additional question about a bounded row. The reader never receives the scoring key. Source pictures and text stay on-device. An unavailable model stays flagged even when the person answers from the picture.

A session contains a fresh random ID, build, selected runtime, participation category, previous exposure, packet order, answers, timing, changes, failures and optional difficulty. The browser flags automated runs separately. Diagnostic exports use a different schema and record broad setup, browser family, UTC day, fixture outcomes and optional visual-call timing. No name, account number, image, raw transcript or stable device ID is exported.

### Private analysis for the owner

Use only voluntarily returned files. Keep one build per analysis. Save the two-case reports in `.tmp/private/pilot/` and diagnostic reports in `.tmp/private/devices/` inside the checkout. Both paths are ignored. Delete raw files when analysis is complete. A source ZIP extracted outside Git has no privacy protections from Git, so keep returned files separate from any deliverable.

```sh
node tools/vision/investigate/refunds/pilot/import.mjs
node tools/vision/investigate/refunds/pilot/import.mjs --device
npx vitest run tests/refund-intake.test.ts
npx playwright test tests/refund-pilot.spec.ts tests/refund-exercise.spec.ts
node tools/vision/investigate/refunds/pilot/browser.mjs
node tools/vision/investigate/refunds/pilot/browser.mjs --live
```

Run the browser checks after building. The local command serves the built files at the nested Pages path on loopback port 4392. The live command opens the public route in fresh Chromium and WebKit contexts. Add `--source=<expected-40-character-Git-revision>` to verify the exported build identifier. Neither browser run downloads models or records people. Recreate the six synthetic cards and the QR in a new folder with `node tools/vision/investigate/refunds/pilot/generate.mjs` on the Windows npm 11.6.2 setup, or pass the absolute path to the npm-bundled qrcode-terminal vendor/QRCode folder. Routine testing uses the supplied files.

You may also pass selected JSON paths after the command or after `--device`. An absent intake directory reports zero sessions. Mixed builds, unknown fields, invalid schemas, inconsistent attempts and conflicting duplicate IDs reject the batch. Identical repeated sessions count once. No raw ID, filename or individual response is printed. A random session ID cannot detect a person taking the study more than once. Independent participation and physical-device type are self-reported. A browser category alone cannot prove a phone was used.

Count the independent group only. Keep practice and automation out of all conclusions. Report users, completed pairs, task success over all attempts, correct next evidence, wrong clearances, failures, confusion, median load and answer times, and any changes followed by a retest. Times include pauses. Successful classification requires the mismatched destination to be identified as a different account and the incomplete posting to be identified as pending. The next record respectively needs a completed entry for the approved account or proof of posting. A wrong clearance is any final claim of a matching credit, including answers during fallback. Correct counts use completed reads only, with failed and stopped attempts still in the total. Inspect condition, packet, position and first-time breakdowns before interpreting differences.

### On-device checks

The separate diagnostic runs local OCR and the actual refund calculation on three fictional pairs. It checks a conflicting account, matching credit and pending entry. Optional visual consent requests two real reads of the pending record. The second bypasses the answer cache and keeps the current worker. First-call time can include initialization and downloads. A missing backend or unanswered model question is recorded separately from the OCR decision. The downloadable diagnostic is not evidence of independent participation. Complete the manual device checklist below before reporting a physical run.

### Earlier comparison · version 1

Independent evidence is pending. Automated checks use fictional screenshots in practice mode. They do not measure human accuracy, speed or ease of use.

Open **Compare two scans** in the footer of the refund page. This is separate from **Try volunteer exercise**, the earlier saved example. A comparison opens an isolated reader and leaves the main case untouched. Close the dialog to discard the exercise. The downloadable file stays on the device until you delete it.

**Task.** Read each approval and bank entry. Select Short, Equal, Higher or Unclear for the posted credit relative to the approval. You can change the choice before continuing. The comparison is complete only when both reads finish and both questions have answers. A failed or stopped read stays in the attempt counts even if you answer from the image.

- The browser draws two different pairs from the three fictional practice packets. It randomizes which comes first and independently assigns plain or targeted reading first. Both conditions perform fresh local OCR on both images. The targeted condition requests one VisionPsy2 check on the highest-priority eligible statement row. It shows the model's answer beside the OCR. If a safe crop or model answer is unavailable the attempt records that failure.
- A first model download requires explicit consent and an unmetered connection. Allow roughly 375 MB on mobile or 838 MB on desktop. The desktop reader requires compatible WebGPU. Processing stays local. Hosting and model providers can see ordinary asset requests. No account or personal financial images are needed.
- Choose previous exposure before starting. Leave independent mode unchecked for practice. Select it only for an unassisted human session. No feedback is uploaded. The optional export uses a separate checkbox followed by **Download comparison**. It contains only the two packet numbers in order, condition, prior exposure, practice or independent mode, attempt status, choices, load seconds, answer seconds and choice changes.
- Loading starts with each packet. Answer timing begins when the read ends and stops at Next or Finish. Times are rounded to seconds and include pauses. Changes count switches after the first choice. This exercise does not count field edits. The second task may benefit from practice, familiarity or warmed assets. Compare order and previous exposure separately. Different packets can vary in difficulty.

## Local analysis

Run the following from the repository root with the installed project dependencies. Pass only explicitly permitted comparison exports. Keep them outside the repository.

~~~sh
node tools/vision/investigate/refunds/round3/aggregate.mjs ./path/to/mirage-comparison.json ./path/to/another-export.json
~~~

The command validates each record, rejects extra fields and repeated file paths, and produces aggregate JSON on stdout. It accepts no raw screenshots. It cannot identify repeated people or copied files with new names. Use one export per independent session. Never publish a small group's raw exports or identify anyone.

Practice and independent counts are separate. Each arm reports attempts, completed answers, correct answers among completed attempts, failures and stops. A correct choice matches the printed amounts in that fictional pair. Unclear is a valid answer but does not earn a correct match on these readable pairs. Report both correct over attempted and correct over finished, along with order and first-time results. Timing medians and answer changes use finished attempts. Paired differences use completed pairs only. A positive time difference means the targeted condition took longer to answer. Loading time is separate. A result of null means no eligible data.

## Automated dry run

After a production build, run the comparison tests from the repository root.

~~~sh
npm run build
npx playwright test tests/refund-exercise.spec.ts
~~~

The dry run performs fresh OCR in a narrow browser. It deliberately makes desktop WebGPU unavailable and checks that the attempt is flagged, the plain scan remains usable, and consent is required before any export. It checks reset, interrupted reads, accessibility, local aggregation and rejection of malformed exports. Additional synthetic practice records check completed pairs in both orders. These checks do not stand in for live model inference or an independent participant.

---

## Printable device checklist

Print this section for one session. Use only fictional inputs. Record the tested build and broad environment. Omit account details, names, device identifiers, personal files and precise timestamps.

Build ____________________  Browser and version ____________________  OS ____________________

- [ ] Physical device  [ ] Browser emulation  [ ] Desktop
- [ ] First use  [ ] Warm cache  [ ] Previously seen packets
- [ ] Unmetered network available before opting into a download
- [ ] Cold start opens without fetching a model. Choose a reader and review consent.
- [ ] Upload fictional approval, payment, credit and pending pages. Watch progress. Confirm ₹400 approved, ₹250 posted and ₹150 outstanding.
- [ ] Confirm one source row and inspect its amount, posting reference and status in the original screenshot.
- [ ] Add a resized duplicate. Verify the gap stays ₹150.
- [ ] Correct one amount by ₹0.01. Verify the gap changes by ₹0.01 and Undo restores it.
- [ ] Approve local inference only if desired. Record which model actually ran, whether a row was checked and any error.
- [ ] Stop an active read. Retry it, then replace a page. Verify no stale worker answer overwrites the new case.
- [ ] Test keyboard focus, touch targets, zoom, portrait scrolling and landscape layout.
- [ ] Turn the browser offline after loading the case. Compare the visible decision, note, JSON and printable HTML. Check for leaked file names or posting IDs.
- [ ] Reset, reopen the same fictional case, and verify readings remain reproducible.
- [ ] Open the new device route and save an optional private report. Verify the account mismatch, exact credit, pending amount and any fallback. Confirm model timing is present only for successful visual calls.
- [ ] Open the two-case volunteer study in practice mode. Check the consent screen, withdrawal and anonymous preview before downloading.
- [ ] Run Compare two scans. Record order, any unavailable check and whether both answers were completed.
- [ ] Verify an export needs an additional opt-in. Close and reopen the exercise. Check that answers and consent are cleared.
- [ ] Remove any practice downloads after the checks. Keep permitted exports private.

Observed limitations or failed steps _______________________________________________________

__________________________________________________________________________________________
