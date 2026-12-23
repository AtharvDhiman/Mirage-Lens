# VisionPsy · Readiness and build history

**23 December 2026.** This early prototype targets [Everyday Apps](https://dorahacks.io/hackathon/visionpsy/detail). Registration has not been verified and the project has not been submitted.

| Material | What to inspect |
| --- | --- |
| [Website](https://atharvdhiman.github.io/Mirage-Lens/) | Try Receipt, Transfer, Trade and Cropped total. Compare the model with the text scan. Inspect one line, ask a question and export a report. |
| [Source](https://github.com/AtharvDhiman/Mirage-Lens) | The [readme](../README.md) includes setup, supported hardware and privacy limits. |
| [Experiment](../tools/vision/investigate/README.md) | Four inputs and four follow-ups. The cropped amount exposes two real model failures. |
| [Additional layouts](../tools/vision/investigate/stress/README.md) | Three held-out synthetic layouts. Compare recovered label–value pairs and arithmetic decisions. |
| [33-case benchmark](../tools/vision/investigate/benchmark/README.md) | Frozen labels, original images, both raw reader outputs, timings and uncorrected failures. |
| [Video](https://atharvdhiman.github.io/Mirage-Lens/demo/) · [MP4](https://atharvdhiman.github.io/Mirage-Lens/demo/mirage-lens.mp4?v=3) | 108-second December rehearsal with English captions. The demonstration includes a fresh browser model read, shortened wait, human confirmation, a cropped amount and the two-document export. |
| [Build description](DORAHACKS.md) | Draft for reviewer questions with links, model critique and disclosure. |

## Additional work before the event

The [108-image study](../tools/vision/investigate/fieldtest/README.md), local auto-read, manual review safeguards for tabular layouts and partial decimals, [review metrics](../docs/REVIEW-METRICS.md), [volunteer test](USABILITY.md) and one-cent demonstration all predate the event. Preserve the actual last pre-event source revision when measuring January changes. The 108-second video covers the earlier December build. It does not show these additions.

## January checklist

1. Verify registration, team details and the [official rules](https://dorahacks.io/hackathon/visionpsy/detail). The published submission window runs from **11 January 2027 at 17:30 IST to 17 January at 21:30 IST**. Recheck it before filing.
2. Preserve the [first independent version](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-2026-12-23) and the [investigator baseline](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-investigator-2026-12-23). The original simulator, new workspace, focused reads, question flow, benchmarks, website and video are all prior work. A separate repository alone does not satisfy the organizer's requirement for meaningful work during the event.
3. [The two-image comparison](ASSETS/pair.png), reader safeguards, 33-case experiment, challenge and updated film are also December work. Preserve [this revision](https://github.com/AtharvDhiman/Mirage-Lens/tree/pre-event-reconciliation-2026-12-23). **Proposed event-week work** would link a multi-page bill to individual payments or refunds. Show which payments cover each line and keep partial, duplicate or ambiguous payments unresolved. This extension remains unbuilt.
4. Test new event-week changes on a separate set of labeled images with consent. Include an ambiguous pair, a cropped receipt and a difficult layout. Record incorrect matches, correct abstentions, time, human corrections and limitations. Document the inputs, expected outputs, raw model responses and final results.
5. Update [the draft](DORAHACKS.md) with actual commits, contributors, roles, credits, fresh evidence and feedback. Re-record the changed workflow, keep the video under two minutes and include the difficult case. Attach the public clip using **+ Video** and confirm signed-out playback.
6. Check every link and review the final entry before submitting. Exclude private images, credentials and personal identifiers from public material.


## Volunteer test protocol

Invite willing testers to use the built-in fictional receipt on their own phones. Under **Try a 60-second challenge** ask them to time their first answer and record whether they opened the check. Have them optionally choose device type and clarity, then save the local feedback file. Ask separately before using any result. The site does not collect responses or private uploads. A familiar receipt can bias performance. Record prior exposure, use new examples for independent evaluation and distinguish physical devices from browser emulations. No volunteer outcomes are claimed here.
