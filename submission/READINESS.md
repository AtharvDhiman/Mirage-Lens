# Refund Investigator · Published prototype

[Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund) is live. The [three required examples](../RESULTS.md), [reproduction guide](../tools/vision/investigate/refunds/STUDY.md), [submission answers](DORAHACKS.md), [fictional volunteer task](USABILITY.md) and [staging procedure](../docs/DEPLOY.md) are in this repository. Read the [signed-out checks](../docs/VERIFICATION.md). Independent testing, registration and entry remain unconfirmed. The current date check fell back to [the December rules record](../docs/RULES.md) because DoraHacks was unavailable to the web reader.

### Next work in the published window

1. Recheck [the official brief](https://dorahacks.io/hackathon/visionpsy/detail) and confirm the organizer's current dates, track, account and team details. The recorded submission window is January 11 at 12:00 UTC through January 17 at 16:00 UTC, 2027. Preserve the actual last pre-event revision and disclose all December work.
2. Build and measure reference-preserving row reads for multi-row statements during the event. In December's second run three readable ledger cases remained unresolved in assisted mode. A useful improvement would segment individual statement rows, show the complete posting ID and debit/credit columns side by side and align the amount with its own row before arithmetic. Preserve the whole screenshot as context. Test on a new, independently frozen set and report any new false clearances as well as completions. Record actual dates and commits.
3. Update the results and submission answers with that work. Confirm contributors, publication authority and public access to the exact repository and hosted revision. Only the owner supplies the final video URL. Keep account and submission actions outside the development workflow. A real device and independent feedback would add evidence, neither was used for this release.

### Earlier December material

# VisionPsy · Readiness and build history

**23 December 2026 · Pre-event prototype.** This project targets [VisionPsy · Everyday Apps](https://dorahacks.io/hackathon/visionpsy/detail). Registration and team details are unverified. The project has not been submitted. Meaningful work during the January build window is still required.

| Material | What to inspect |
| --- | --- |
| [Website](https://atharvdhiman.github.io/Mirage-Lens/) | Try Receipt, Transfer, Trade and Cropped total. Compare the model with the text scan. Inspect one line, ask a question and export a report. |
| [Source](https://github.com/AtharvDhiman/Mirage-Lens) | The [readme](../README.md) includes setup, supported hardware and privacy limits. |
| [Experiment](../tools/vision/investigate/README.md) | Four inputs and four follow-ups. The cropped amount exposes two real model failures. |
| [Additional layouts](../tools/vision/investigate/stress/README.md) | Three held-out synthetic layouts. Compare recovered label–value pairs and arithmetic decisions. |
| [33-case benchmark](../tools/vision/investigate/benchmark/README.md) | Frozen labels, original images, both raw reader outputs, timings and uncorrected failures. |
| [108-image study](../tools/vision/investigate/fieldtest/README.md) | Full OCR set, preselected 12-image 850M WebGPU comparison and automatic upload decisions. Keep simulated confirmations separate. |
| [490M browser evidence](../tools/vision/investigate/fieldtest/mobile/README.md) | Live CPU inference in desktop Chrome with an Android profile, including the missing-cents failure. |
| [Device checks](../docs/VERIFICATION.md) | The physical Android retest found a one-cent discrepancy after visual review. The iPhone profile was browser emulation. Physical iPhone upload, live inference and report verification remain untested. |
| [Video](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [MP4](https://atharvdhiman.github.io/Mirage-Lens/demo/mirage-lens.mp4?v=3) | 108-second December rehearsal with English captions. The demonstration includes a fresh browser model read, shortened wait, human confirmation, a cropped amount and the two-document export. |
| [Build description](DORAHACKS.md) | Draft for reviewer questions with links, model critique and disclosure. |

## Pre-event history and reused work

The December audit used [source 0a12206d](https://github.com/AtharvDhiman/Mirage-Lens/tree/0a12206d865b1fd093538bb849fc4724ce5f8957) and [Pages 204c0b09](https://github.com/AtharvDhiman/Mirage-Lens/tree/204c0b094aeacbb2fda811edff6a943fc23a4562). That source is two commits past the field-study tag. The audit predates the latest receipt parsing, disputed-field review and mobile regression work. These changes also count as pre-event work.

| Milestone | Reused material |
| --- | --- |
| [Original Mirage](https://github.com/AtharvDhiman/Mirage/tree/e5714591dbdb0dc70ba89e6c495dc369e90edf70) and [first independent Lens version](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-2026-12-23) | Simulator, scorecard reader, interface, reports, recorded cases, browser reading and site. |
| [Investigation workspace](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-investigator-2026-12-23) | Fictional receipts, transfers and trades, calculator, crops, questions, evidence, reports and layout tests. |
| [Reconciliation](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-reconciliation-2026-12-23) | [Two-document comparison](ASSETS/pair.png), reader disagreement checks, 33-image experiment, practice challenge and 108-second rehearsal. |
| [Field study](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-field-study-2026-12-23) | 108 images, one-cent example, auto-read, review safeguards, device checks, [local review metrics](../docs/REVIEW-METRICS.md) and randomized volunteer exercise. |
| [Mobile CPU release](https://github.com/AtharvDhiman/Mirage-Lens/tree/39a2ee40f2f2a2a9a031d414510cbe4e26fd3648) and [first parser fix](https://github.com/AtharvDhiman/Mirage-Lens/commit/0a12206d865b1fd093538bb849fc4724ce5f8957) | Opt-in QVAC VisionPsy2-490M GGUF with wllama and the one-line transfer correction. The December video predates the field study and these mobile changes. |

## Volunteer test protocol

No volunteer outcomes are available. Both [test procedures](USABILITY.md) are optional. Ask separately for permission to use anonymous results.

- **Randomized text exercise.** Choose **Try a 60-second challenge → Volunteer test → Open first receipt**. Each run draws three distinct receipts from nine. The app times first answers and records optional use of **Show Lens check**. Device, prior exposure and clarity are optional. **Save feedback JSON** saves a local file. **Start challenge** reuses a familiar receipt for practice. The text exercise and practice challenge do not measure OCR or model quality.
- **Full upload workflow.** Use unfamiliar fictional files and observe review, corrections, decisions and reopened exports under OCR and opt-in live VisionPsy2. Record physical devices separately from emulation and keep automated runs out of human results. The facilitator’s examples are already known to developers.

## January checklist

1. **Before the window**, verify registration on the intended account, contributors, team details and [official dates](https://dorahacks.io/hackathon/visionpsy/detail). The December schedule lists **11 January 2027 at 17:30 IST through 17 January at 21:30 IST** for submissions. Registration and Build submission are separate steps.
2. **Immediately before event work starts**, mark the actual last pre-event source commit with a tag. Record the full commit ID, public link and corresponding deployed revision. Preserve earlier tags and include all intervening work in the prior-work disclosure. The final pre-event revision is still pending.
3. **During the event**, build and document a meaningful change with dated commits. One unbuilt idea is to link a multi-page bill to payments and refunds while holding duplicate or unclear references.
4. **Measure the change** on a newly frozen set of unfamiliar fictional images. Compare end-to-end OCR and VisionPsy2 outcomes, recording errors, holds, elapsed time, corrections and exports. For at least three examples show the input, expectation, unedited model response, final result and edits. Include a difficult or incomplete case and explain what the model could improve.
5. **Update the [Build draft](DORAHACKS.md)** with the public source, setup, prompts, versions, hardware, actual changes, contributors, credits and test limitations. Answer the three Build questions. Record the new workflow and tricky case in two minutes or less. Attach the public clip with **+ Video** and test playback and repository access signed out.
6. **Before filing**, check links and remove private details. With permission, optional Community Reach evidence can link to public feedback and the specific change it informed. Verify the entry on the intended account after submission.
