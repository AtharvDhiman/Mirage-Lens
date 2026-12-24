# Refund Investigator · Track 01, Everyday Apps

**24 December 2026 · Pre-event baseline.** A shopper needs to know which credits count, whether they reached the right destination, and what to ask for next. [Open the investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund) · [Read the draft answers](DORAHACKS.md) · [See the results](../RESULTS.md) · [Repeat the tests](../tools/vision/investigate/refunds/STUDY.md).

The [organizer’s rules](https://dorahacks.io/hackathon/visionpsy/detail) allow an early prototype. **A meaningful change during the event is mandatory.** December work includes the row reader, amount and currency checks, destination comparisons, selective model calls, all four studies, the volunteer exercise and the device check. All are prior work. Registration and team details are unverified. No entry has been filed as part of this release.

## Reader follow-up

[Repeat the recheck](../tools/vision/investigate/refunds/followup/README.md) of 40 previously inspected cases. The frozen first pass preserves the two failures. The live comparison uses two distinct development examples. An Android or iPhone result must carry the build tested. Phone Link alone does not count as a handset run.

## What a reviewer can verify

| Organizer criterion | Evidence and limits |
| --- | --- |
| Task completion · 40 | Try the ₹400 example. Distinguish a posted ₹250 from an initiated ₹150. Inspect the evidence behind a row and export the redacted follow-up. The [ten destination controls](../tests/refund-identity.test.ts) and [image uploads](../tests/refund-identity.spec.ts) cover a different risk, counting someone else’s credit. Screenshots cannot prove settlement. |
| VisionPsy2 contribution · 25 | The official QVAC 490M model runs locally after consent. The [new 40-case comparison](../tools/vision/investigate/refunds/round4/RESULTS.md) separates assisted, OCR, image-only and disabled-response results. Inspect actual calls and paired errors. The earlier 30 cases now pass on OCR alone. |
| Reproducibility · 20 | Follow the [installation guide](../README.md), run `npm run refund:check` for the recorded studies and `npm run refund:identity` for destination tests. Build before running `npm run refund:v4:browser`. The [study guide](../tools/vision/investigate/refunds/STUDY.md) separates fresh model runs from offline replay. |
| Difficult cases · 10 | Compare faint status, account conflict and conflicting order references in the [examples](DORAHACKS.md). The [previous 30 packets](../tools/vision/investigate/refunds/round4/regression.json) are known regression cases. They include 22 readable tasks and eight necessary holds, all correct with strict supporting evidence on the rerun. |
| Demonstration clarity · 5 | The owner still needs to verify a signed-out public demonstration of the event-week workflow, including a tricky case, within the two-minute limit. The earlier receipt walkthrough belongs to the December prototype. |

### Evidence still needed

- **Independent feedback** · Zero independent returns so far. Target 3–5 volunteers. [Try two fictional cases](https://atharvdhiman.github.io/Mirage-Lens/#/refund/study) and follow the [optional private return instructions](USABILITY.md). Run `npm run refund:pilot:intake` to aggregate consenting returns by build. Success, confusion, timing and retest outcomes remain unknown. Exclude practice and automation.
- **Physical devices** · Current Android Chrome and iPhone Safari checks remain outstanding. [Open the device check](https://atharvdhiman.github.io/Mirage-Lens/#/refund/device) and use the [manual checklist](USABILITY.md). Run `npm run refund:device:intake` separately. Record whether real inference ran or OCR continued alone. Desktop profiles, WebKit and earlier phone work cannot establish current handset performance.

## January release checklist

1. Confirm registration, contributor details, track and dates with the organizer. The listed submission window runs from **11 January 2027 at 12:00 UTC through 17 January at 16:00 UTC** (17:30 to 21:30 IST on those dates). Registration alone does not submit a Build.
2. One local continuation is scheduled for **11 January 2027 at 17:45 IST**. It needs the project computer and Codex available. Record the actual starting source and deployed revisions, including intervening work. Document dates, a before/after comparison on newly frozen images and the event-week diff.
3. The planned new capability is following statement transactions onto a page with no repeated column headers. Require consistent account, sequence, continuity and visible columns. Test ambiguous links, repeated payments, overlapping rows and unknown model answers. Make each link reviewable and preserve the reason for a hold in the export. This feature has yet to be built.
4. Repeat regression, real model and signed-out release checks after the change. Update the three answers with measured results, public links and prior-work disclosure. Include three permission-cleared examples with images, expectations, original model answers, final results and any edits. Check source access, demo playback and privacy before filing. The owner confirms the final submission materials and files the Build. Optional community evidence requires separate permission to publish.

## Archive · 23 December receipt prototype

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
