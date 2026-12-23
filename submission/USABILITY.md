# Mirage Lens · Refund Investigator

## Independent comparison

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
- [ ] Run Compare two scans. Record order, any unavailable check and whether both answers were completed.
- [ ] Verify an export needs an additional opt-in. Close and reopen the exercise. Check that answers and consent are cleared.
- [ ] Remove any practice downloads after the checks. Keep permitted exports private.

Observed limitations or failed steps _______________________________________________________

__________________________________________________________________________________________
