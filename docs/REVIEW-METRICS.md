# Screenshot A review metrics

For an optional local snapshot, open **Review metrics · A only** under **Keep the evidence** and choose **Save review metrics JSON**. The button remains unavailable during processing. The separate detailed report checkbox has no effect on this file. No metrics are transmitted or written to browser storage.

## Read a snapshot

- `schema` is `mirage-review-v1`. The file contains the selected `source` (saved, ocr or model), an optional `reader` label for live AI, `documentType` (receipt, transfer, trade or other), and current `resolution` (match, different or unknown).
- `reviewed` records whether the user explicitly confirmed a visual check. `resolvedChecks` counts arithmetic checks with an answer. `totalChecks` includes unknowns. A difference can decide the overall result while another check remains unresolved.
- `correctedFields` counts distinct edited fields whose trimmed text currently differs from the selected reader’s original field. Restoring the original removes that field from the count. Clearing a nonempty field counts as a change. The accuracy of new values requires a separate review.
- `activeReviewSeconds` estimates foreground activity across the current screenshot A, rounded to tenths of a second. Interaction with the main review or question panel starts a window lasting up to 30 seconds after the latest interaction. The window ends early when the user interacts outside those panels, the page loses focus, the tab is hidden or processing starts. A new interaction resumes it. A replacement image or example resets the counter. Passive reading before the first interaction can be missed.
- `ocrMs` and `aiMs` are the supplied local OCR and full VisionPsy2 read durations in rounded milliseconds. Missing timings are null. These durations can include setup and are not comparable to model-only benchmark times.

The file omits images, filenames, amounts, field names and values, questions, answers, participant identifiers and timestamps. A measurement file is not proof of a real person, a valid transaction or a successful correction. Keep automated tests and repeated exports separate from voluntary human observations.
