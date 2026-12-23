# VisionPsy · Readiness and build history

**December 23, 2026.** This is an early prototype for [Everyday Apps](https://dorahacks.io/hackathon/visionpsy/detail). Entry status is unconfirmed. The prototype is not a completed hackathon entry.

## Available for review

| Material | What to verify |
| --- | --- |
| [Website](https://atharvdhiman.github.io/Mirage-Lens/) | Try Flipped sign and Cropped amount. Compare both, export a report and switch between saved and OCR answers. |
| [Source](https://github.com/AtharvDhiman/Mirage-Lens) | See the [reader guide](../tools/vision/README.md) for installation, model revision and device requirements. |
| [Evaluation](../tools/vision/EVALUATION.md) | Seven fictional inputs, original responses, independent labels, named hardware, timings and repeatable scoring. |
| [Walkthrough](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [MP4](https://atharvdhiman.github.io/Mirage-Lens/demo/mirage-lens.mp4) | 89 seconds. Two fresh desktop cases and the saved evidence table. English captions. This is the December rehearsal. |
| [Submission draft](DORAHACKS.md) | Answers about model setup, task results and difficult cases, with credits and prior work. |

## Before and during January

1. Confirm registration on the [event page](https://dorahacks.io/hackathon/visionpsy/detail), review the [rules](../docs/RULES.md) and verify the team and roles. The submission window runs from **11 January 2027 at 17:30 IST to 17 January at 21:30 IST**. Recheck the official schedule before filing.
2. Keep the [December baseline](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-2026-12-23) and identify any subsequent work before the event. The [import](https://github.com/AtharvDhiman/Mirage-Lens/commit/5f94a2bf6c9a9d0ce8ebb443f94b178d4d91d118) came from Mirage. The independent repository, homepage, reader comparison, evidence explorer, evaluation and demo also predate the event. A new repository alone does not meet the organizer’s requirement for meaningful work during the event.
3. **Proposed event-week improvement.** Let a reviewer select a difficult field and ask VisionPsy2 to read just that region again. Keep both decoded responses. Show uncertainty when they disagree. Keep values unknown when the relevant digits are absent. Never insert a replay value into the evidence. This is planned work.
4. During the event, compare the original flow with the new one on a separate set of unseen labeled cards. Include small signs, rotated receipts and actual missing digits. Measure readable-field accuracy, invented values on unreadable fields, corrections and time. Report regressions and failed attempts. Use at least three complete input-to-result examples, including a difficult one.
5. Link the actual event-week commits, new test set, corrections, model feedback, credits and final setup in the draft. Update the recording with the new work. Keep the public end-to-end video under two minutes, include a hard case, verify playback while signed out and attach it through **+ Video** on the Build form.
6. Check the live demo and links again before submission. Keep personal images and private information out of all evidence.
