# Mirage Lens verification

## 24 December 2026 · Follow-up on both failure modes

[New paired browser observations and limitations](../tools/vision/investigate/refunds/followup/README.md) · [Original errors](../tools/vision/investigate/refunds/round4/RESULTS.md). With official 490M WASM assistance the two earlier errors now pass on the same fictional images. The complete rerun contains 40/40 assisted versus 33/40 OCR and 33/40 with visual answers removed. The sample is known to the developers.

A separate fresh Windows Chrome run disabled WebGPU. Both practice pairs first required OCR review. With the 490M CPU engine, the first showed ₹388.50 credited, the second left ₹405 outstanding. The downloaded JSON agreed with both decisions. Current physical handset confirmation and independent volunteer results remain pending.

The browser tests support a separate local server via `LENS_TEST_PORT`. Each privacy assertion follows the configured local origin. The default is still port 4193. The [guided tests](../tests/refund-guided.spec.ts) check fresh images, 320px layout, keyboard focus, consent reset and both upload orders. Use the [release procedure](DEPLOY.md) for signed-out checks.

## 24 December 2026 · Recipient checks and production reader

[Open Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund) · [Examples](../RESULTS.md) · [Paired scores](../tools/vision/investigate/refunds/round4/RESULTS.md) · [Run the same checks](../tools/vision/investigate/refunds/STUDY.md)

The same ten fabricated ₹400 transcript pairs were run against `00f2c83` and the updated evaluator. The earlier version passed five. It wrongly cleared two different bank accounts, accounts with an identical suffix and two different UPI addresses. The updated check passed all ten. All seven disputes contribute zero and withhold the gap. Both matching identifiers and the generic Bank control preserve the full credit. The last control identifies a payment method only.

- [Permanent probes](../tests/refund-identity.test.ts) include 64 generated account variants, leading zeros, masked positions, role, provider, mixed references, corrections, retries, transaction and purchase dates. The [earlier 12 cases](../tests/refund-safety.test.ts) remain active.
- [Real uploads](../tests/refund-identity.spec.ts) render fresh account and UPI examples. Check both originals, the corrected version, rescan, HTML, JSON, redaction and removal. [Pixel checks](../tests/refund-reground.spec.ts) exercise OCR on renamed images, independently changed digits and missing currency. The approved amounts on 03 and 18 are recoverable, although the credits still require review.
- [Current results against the 30 known cases](../tools/vision/investigate/refunds/round4/regression.json) include the exact counted references and totals for each decision. OCR and assisted review both meet strict evidence requirements on all 30. On 11, two separate ₹290 credits make ₹580. On 15, ₹900 matches. On 16, ₹901 shown against ₹900 means a ₹1 excess. On 17, ₹900 pending leaves ₹900 unexplained. No human corrections.
- A WebKit scan stalled in an initial run. Repeated device-page checks also exposed a WebAssembly memory trap during OCR initialization. The reader can now switch once to its bundled scalar engine when initialization traps or a scan stalls, within the same 75-second allowance. An existing partial result is kept. User cancellation never starts another attempt. A separately injected worker stall exercises both exits.
- A row belonging to a different order is excluded even when its refund ID matches the approval. A new warning opens this original row. The [scored miss](../tools/vision/investigate/refunds/round4/captures/assisted-39.json) remains a miss because the ledger shows a gap while the expected decision is review. No model call was appropriate for the legible text.

The new measurements predate this timeout recovery and the explanatory warning. They retain original observations and wall times. The release verifier recomputes results and reports before checking the seal. See [deployment checks](DEPLOY.md) and the separate [participant and device protocol](../submission/USABILITY.md).

## Archived · 23–24 December 2026 · Local row review

Related [build history](BUILD_LOG.md), [study and controls](../tools/vision/investigate/refunds/STUDY.md) and [privacy notes](PRIVACY.md). The following observations describe the earlier local prototype.

| Before | Check on the next release |
| --- | --- |
| Baseline `9d894f9` passed the four existing refund suites (177 tests) and 17 browser checks. The separate ₹400 probe exposed ten false exact matches and two valid controls. | [The permanent probes](../tests/refund-safety.test.ts) require a real approval, compatible identity, posting IDs, subtotal, gap, outcome and report. All 12 pass. Additional generated tests cover phrasing, duplicates, ordering, incorrect dates and reversals. |
| Seven previously readable Round 2 cases were lost when full-page model answers dropped IDs or echoed fields. | Reprocessing the untouched answers through the current code [restores all seven](../tools/vision/investigate/refunds/round3/REGRESSIONS.md). This is regression evidence only. |
| After the earlier currency work, default OCR already got all 26 known cases right. | The production picker retained 19/19 readable amounts and 7/7 holds independently in Chromium and WebKit. No incorrect clearances or wrong totals. |
| Initial checks of interrupted reads depended on the selected page. | [Selective tests](../tests/refund-selective.spec.ts) verify later pages, cancellation, replacement, conflicting statuses and columns, retry, review, Undo and redaction. The [independent screenshot test](../tests/refund-pixels.spec.ts) also renders twelve versions of the ₹400 case, including conflicting printed statuses, and checks real browser OCR, UI, exported JSON and note. Five scripted worker paths inject faults or conflicting observations. They do not count as model runs. |

The focused refund test run passed 272 tests. The original four suites passed all 177 checks again. Both affected browser suites passed all seven checks after the viewer correction. A separate opt-in 490M browser test with cached model files took 18.143 seconds on the first upload and 0.218 on a repeat in the same session. It used one worker and made no external model requests. These timings are separate from the fresh packet results.

### Scope and reproduction

1. Start with `npm ci`, `npx playwright install chromium webkit` and `npm run check`. The default gate includes the two sealed replays, two negative integrity probes, scoring tests, current regressions and round 3 saved production traces. No model downloads in this gate.
2. Run `npm run refund:regression` then `npm run refund:regression -- --webkit` serially on port 4397. Run `npm run refund:v3:browser` after building for 320, 390, 768 and 1440 pixel widths, enlarged text, touch, keyboard focus, accessibility tree assertions, axe scans, a recovered ID, a one-paise edit and retry, a future clause, resized duplicate, later credit and offline exports. First visual inspection found the decorative receipt divider styling applied to the source thumbnail. The release scopes the styles to separate containers. The desktop source preview also covered the explanation while scrolling. The adjacent row selector now stays in its own column. The test checks the topmost element at the center of the crop. See [Chromium at 1440 px](../submission/row-review-desktop.png) and [WebKit at 390 px](../submission/row-review-mobile.png) using the [fictional statement](../tools/vision/investigate/refunds/round3/dev/571561.png). The frozen study includes the measured stylesheet and viewer. Two existing browser checks caught an additional image in the viewer even while row inspection was collapsed. The release mounts a crop only while its disclosure is open. The parser, routing, worker, ledger and report code are unchanged. The regression assertions were retained. In one walkthrough during concurrent measurement, WebKit at 390 px showed “Approval needed” after the five-page upload. A standalone rerun passed all eight profiles. The walkthrough also waits for an empty case after reset, the expected page count and completion of reading before checking each result. The original failure could not be attributed to a particular cause.
3. For voluntary 490M inference in Windows PowerShell use `$env:LENS_REAL='1'` and `$env:LENS_CHROME='1'` in a fresh session, followed by `npx playwright test tests/refund-browser.spec.ts -g "real 490M"`. Port 4374 and the synthetic Chromium profile must be free. See [the capture commands](../tools/vision/investigate/refunds/STUDY.md) for the independent comparison.
4. Reproduce the legacy observation checks with `node --import tsx tools/vision/investigate/check.mjs`. Repeat for `stress/check.mjs`, `benchmark/check.mjs`, `fieldtest/check.mjs`, `fieldtest/review.mjs` and `fieldtest/mobile/check.mjs`. All six returned success. Saved checks preserve the receipt, transfer, simulation and mobile evidence separately.
5. Follow [packaging and staged checks](DEPLOY.md). The source manifest and ZIP sidecar identify the committed build without needing a running service.

The computer restarted during initial captures. Every interrupted packet was rerun as a whole. Chrome 159.0.8154.112 completed baseline 01–06, assisted 01–20 and WebGPU 01–02. The resumed runs used Chrome 159.0.8154.113. The comparison of speed on packets 01–06 uses the earlier Chrome version for both flows. The same model-file cache and matched timing boundaries apply to both six-packet runs. Host restart and parallel work mean the full-set times should be interpreted as descriptive. Two image-first reads in the third 850M packet took roughly seven minutes end to end. These tests do not measure an actual phone. There was no authorized physical test phone visible and no independent usability participant for this checkout. Browser accessibility tree inspection does not certify a physical screen reader.

## 23 December 2026 · Rupee recognition on live uploads

The [Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund) update from [1f34207](https://github.com/AtharvDhiman/Mirage-Lens/commit/1f3420761192020ceea7aa0ad5fd21890be16bf7) went live in [2acb254](https://github.com/AtharvDhiman/Mirage-Lens/commit/2acb254a1c9a29a81822cefb6f2a8b3d323bbf18). The [Pages deployment](https://github.com/AtharvDhiman/Mirage-Lens/actions/runs/51377186868) succeeded. All 68 application files fetched from the public site matched the committed bytes. The existing demo tree was unchanged.

**Fresh browser OCR on the previously tested set.** The [browser regression](../tools/refund-regression.mjs) verified the hashes of all 40 synthetic images and used the normal picker with neutral names for all 26 packets. It compared every signed gap and the approved and credited amounts in the downloaded JSON with the frozen answers after all uploads completed. No saved responses, manual edits or confirmations were used.

- Chromium 145 and WebKit 26 on the public site each got **26/26** decisions right. Each browser resolved 19/19 readable cases and held 7/7 incomplete or conflicting ones. There were zero incorrect clearances, unexpected holds or subtotal mismatches.
- Cases 19, 21 and 22 now show a ₹2,745.21 gap, a zero gap and an ₹18.50 excess respectively. Case 20 still requires review because its credit is denominated in US dollars. All four share the same [approval](../tools/vision/investigate/refunds/round2/eval/028.png).
- The [currency check](../apps/web/src/lens/refund/currency.ts) uses the screenshot pixels. It requires two upper bars, a diagonal leg and separately aligned digits and punctuation. Weak text also needs a matching second OCR read of the row. The original transcript is retained in the viewer. The export flags a successful symbol check without embedding the source pixels or raw text.
- Run `npm run build` and `npm run refund:regression` locally, or `npm run refund:regression -- --live` for the public site. The [independent controls](../tests/refund-currency.spec.ts) use separate synthetic images. The two control tests passed in each browser on the public site. A real yen symbol, JPY, CNY, USD, a masked digit and clipped decimals stayed unresolved. The tests used the same Chromium-rendered synthetic PNGs in both engines.

The local release passed type checking, lint, 438 unit and property tests, six scorer tests, both archived replays, 20 in-memory contract checks, the production build and 114 browser tests. Desktop browser engines were used for this release. No physical phone or personal receipts were tested.

These cases were known during development. General accuracy on unseen screenshots remains unmeasured. The 23/26 below remains the measurement before the change. The archived model comparisons and recorded OCR transcripts have not been rewritten.

## 23 December 2026 · Initial Refund Investigator release

The [Pages build](https://github.com/AtharvDhiman/Mirage-Lens/actions/runs/51370125935) published [Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund) from [80f8380](https://github.com/AtharvDhiman/Mirage-Lens/commit/80f8380da8213223bdffe6ba90d108ff9fbddc3f) in Pages commit [95dc6da](https://github.com/AtharvDhiman/Mirage-Lens/commit/95dc6da0ada6bf903225a172f3d31c74905d5102). All 68 public application files matched the committed bytes, including the model workers and OCR data. The remaining file in the stage is the `.nojekyll` marker. The existing `demo/` tree was unchanged.

### Signed-out checks on the public site

- All 15 refund browser and privacy checks passed in Chromium against the nested Pages URL. They covered corrections, evidence links, duplicate and clipped screenshots, keyboard access, cancellation and printable, redacted reports. Two mobile fault tests deliberately intercepted the worker for error handling. The use of real models was tested separately.
- Chromium 145 with Pixel 5 emulation and WebKit 26 with iPhone 13 emulation passed 36 layout checks and six automated accessibility scans in total. Across both profiles, the OCR and saved example paths generated 137 same-site GET requests and zero external or write requests. No physical phone or independent participant was involved in these checks.
- Fresh OCR on fictional screenshots recovered ₹855 approved and ₹425 posted. Changing the posted amount to ₹425.01 reduced the gap to ₹429.99. Undo restored ₹430. A repeated document did not increase the total. Replacing a clipped amount with the full second posting closed the gap. Both browsers opened the sanitized report with network access blocked.
- The public upload flow also processed all [26 second-round packets](../tools/vision/investigate/refunds/round2/groups.json) with fresh browser OCR, clearing each case and opening the page anew. Each downloaded JSON matched the [prior OCR result](../tools/vision/investigate/refunds/round2/results.json) for decision and gap. A missing approval counts as a review. Against the expected answers, 23/26 decisions were correct, including all seven required holds. No incorrect clearance or false discrepancy was observed. Cases 19, 21 and 22 required an extra review.
- The three misses shared [one approval](../tools/vision/investigate/refunds/round2/eval/028.png). OCR read the rupee sign as ¥. A separate scripted correction used the visible INR amount, ₹2,36,745.21. Cases 19, 21 and 22 then showed a ₹2,745.21 gap, a zero gap and an ₹18.50 excess respectively. Case 20 still required review because the credit was in USD. Undo restored each review. These corrections are excluded from automatic scores.
- A separate opt-in test ran the official 490M CPU model in Chrome with Android emulation. Two synthetic uploads produced the expected ₹210 gap. A cold run including the initial model download took 59.887 s. Re-adding the same file took 146 ms and kept the amount unchanged. One worker handled the case. These are single observations.
- The desktop path used the separate 850M ONNX conversion in a fresh Chrome profile on AMD WebGPU with shader-f16. The [approval](../tools/vision/investigate/refunds/dev/packet-1a.png) and [credit](../tools/vision/investigate/refunds/dev/packet-1b.png) showed ₹920 and ₹710, respectively. Both OCR and the model read these amounts correctly and the app displayed a ₹210 gap. This cold run took about 241 s including model download. Other checks overlapped, so these runs do not establish comparative speed.
- All 11 earlier routes tested in Chromium opened directly and after reload. The [device checks](https://atharvdhiman.github.io/Mirage-Lens/check/) passed 12/12. The $6 receipt discrepancy, $2 comparison, cropped review, one-cent correction, scorecard handoff and Casebook replay worked.

### Local build and earlier evidence

Start from the [history](BUILD_LOG.md) and [measured results](../RESULTS.md). The web reader could not reopen the [event page](https://dorahacks.io/hackathon/visionpsy/detail) during this pass. Dates below follow [the existing rules check](RULES.md). No January improvement has been claimed.

- Windows, Node 22.19.0, npm 11.6.2. Original Lens base `e921dde`. First comparison `e602fa5`, second parser `c1ede8b`, integrated flow `a2126ee`, follow-up captures `4830b4a`. Source checks include 438 unit/property tests, six scorer tests, 20 in-memory contract checks with zero external writes, the Vite build and 112 Playwright tests. Re-run with `npm run check`. The initial integrated run exposed a low-contrast homepage link. A more specific foreground style restored dark text against its blue background. The home and receipt-comparison axe scan was repeated. See [the two browser suites](../tests/refund-browser.spec.ts) and [privacy controls](../tests/refund-privacy.spec.ts).
- The new routes cover 320, 390, 768, 1024 and 1440 CSS pixels, a 200% style zoom check, keyboard and axe checks. Real PNG uploads, mixed valid/invalid input, corrections, conflicting order evidence, an explicit clearer copy, interrupted and cancelled reads, offline report readback, navigation, replacement and source removal were exercised. Worker doubles cover fault paths only. The volunteer flow test is scripted. There were no independent testers for this release.
- Chromium 145 and WebKit 26 exercised nested static routes, reload and standalone saved and manual cases. WebKit blocks local files with its native offline switch, so local file navigation used HTTP and socket interception. Chromium ran natively offline. The local device page returned 12/12 on Chromium. The previous physical phone evidence belongs to the older Lens build.
- On the same nine synthetic edge-case receipts, two isolated builds read identical browser OCR text. The original made 3/9 correct decisions and the patched legacy receipt check made 9/9. [Regression inputs](../tests/refund-legacy.test.ts) include incomplete charges and masked or clipped digits. The old comparison workflow remains distinct from the typed refund ledger.
- The six existing investigation commands were re-run unchanged. The 33-image benchmark retains 29/33 for the model and 27/33 for OCR. The older 108-image OCR study retains 68/90 readable decisions and 18/18 required holds. The 12-image phone-emulation study retains 5/8 readable decisions with the mobile model compared to 7/8 for OCR. Those are archived readings. The [two refund runs](../tools/vision/investigate/refunds/STUDY.md) and additional production Chrome check used fresh 490M inference on synthetic inputs.

To verify a release, follow [the clean build procedure](DEPLOY.md) and run these unchanged checks at its root.

```sh
node --import tsx tools/vision/investigate/check.mjs
node --import tsx tools/vision/investigate/stress/check.mjs
node --import tsx tools/vision/investigate/benchmark/check.mjs
node --import tsx tools/vision/investigate/fieldtest/check.mjs
node --import tsx tools/vision/investigate/fieldtest/review.mjs
node --import tsx tools/vision/investigate/fieldtest/mobile/check.mjs
```

## December 23, 2026 · Audit baseline and later regression checks

The audit covered [source 0a12206d](https://github.com/AtharvDhiman/Mirage-Lens/tree/0a12206d865b1fd093538bb849fc4724ce5f8957) and [Pages 204c0b09](https://github.com/AtharvDhiman/Mirage-Lens/tree/204c0b094aeacbb2fda811edff6a943fc23a4562). The figures below describe that December prototype, before the follow-up changes to receipt parsing and disputed digits. See the [mobile results and reproduction steps](../tools/vision/investigate/fieldtest/mobile/README.md) for the comparison with later code. All study inputs were fictional and known to the developers.

| Check at the audit baseline | Observation |
| --- | --- |
| Fresh public checkout | Installation, production build, typecheck, lint and five saved-result checks passed. The main checkout passed 216 unit tests, 96 browser tests and 20 in-memory simulator checks. |
| Signed-out site | Chrome and WebKit completed 12/12 device checks and verified the $2 comparison export. An iPhone 13 browser profile selected the 358 MB reader. The checks canceled before model inference. No physical iPhone was tested. |
| [Default uploads](../tools/vision/investigate/fieldtest/uploads.json) | Public OCR results matched all 108 saved outcomes. Of 90 readable records, 48 received the correct decision and 42 required review. All 18 ambiguous records required review. |
| Live 490M in desktop Chrome with an Android profile | After warm-up, cached CPU weights ran on the local production build. On the same 12 study IDs, OCR alone correctly decided 4/8 readable images and OCR plus 490M decided 2/8. Both held all four ambiguous images with zero incorrect automatic decisions. Median upload time with AI was about 12 seconds on this PC, including OCR and the UI wait. |

**A failure after confirmation.** A second live 490M run reproduced four of the recorded answers on the same PC. A script pressed the document-level confirmation without editing fields. [017](../tools/vision/investigate/fieldtest/images/017.png) correctly showed a one-cent difference. [034](../tools/vision/investigate/fieldtest/images/034.png) and [085](../tools/vision/investigate/fieldtest/images/085.png) remained unresolved despite readable amounts. On [099](../tools/vision/investigate/fieldtest/images/099.png) the image showed only `$206.` and the model supplied `$206.00`. The app changed from **Needs review** to an unsupported **Figures agree** only after the scripted approval.

### What to verify after the audit

On the updated build, open **108-image study** to try 017, 034 and 099 without using personal files. A scan replaces the current case. To compare with live 490M, first enable auto-read on a compatible mobile browser and confirm the **Live 490M** label. New OCR or model answers can vary. Use the archived readings for a repeatable regression check.

- **099.** With the conflicting readings above, choose **Review Exit price in the image**. The hidden cents cannot be established, so leave the field empty. Check that a document-level acknowledgment cannot clear the disputed price. Open the downloaded HTML report and verify **Needs review**. Repeat with the detailed option on this fictional image and check both original transcripts.
- **017 and [001](../tools/vision/investigate/fieldtest/images/001.png).** Check the visible tax on 017 before accepting the one-cent difference. On 001 the model's discount lacked a currency sign. Compare the originals and enter the complete visible discount `-$1.25` in the field.
- **034 and 085.** Compare the separately labeled amounts with the original lines. On 034 the charges total $53.95 against $51.45 printed. On 085 the coupon and surcharge bring the sum to $103.64 against $105.14 printed. Check the [layout tests](../tests/phone-layout.test.ts) for the agreement and review conditions.

## December 23, 2026 · Physical Android and the one-cent retest

Chrome on one Android phone connected through Phone Link ran the official [QVAC 490M GGUF](https://huggingface.co/qvac/VisionPsy2-490M-GGUF/tree/6cf5815fe06c87445e4870523d0d27b4225416c9) locally in the [WebAssembly worker](../tools/vision/vision-worker-mobile.mjs). These observations came from the earlier handset session. The desktop audit did not repeat the phone test.

1. **Before the parser change, [39a2ee40](https://github.com/AtharvDhiman/Mirage-Lens/tree/39a2ee40f2f2a2a9a031d414510cbe4e26fd3648).** On Wi-Fi, **Auto-read with VisionPsy2 → Read and enable** changed the fictional receipt from Saved to **Live 490M**. The first read took about 245 seconds including download. The receipt showed $135.60. Subtotal, tax and discount gave $129.60, a $6.00 difference. **Read again with VisionPsy2** returned the same figures in about 18 seconds.
2. **Transfer failure.** **108-image study → Scan this example** sent the built-in [transfer 017](../tools/vision/investigate/fieldtest/images/017.png) through the upload path. OCR took about 7 seconds and read the tax as `$0.7`. Live 490M took about 18 seconds and retained `$0.71`. It put four labeled amounts on one line. Lens grouped them in one field and could not resolve the check.
3. **After the [parser change in 0a12206d](https://github.com/AtharvDhiman/Mirage-Lens/commit/0a12206d865b1fd093538bb849fc4724ce5f8957).** The physical phone retest separated the amounts. After checking the tax against the image and confirming the figures, Lens showed **Figures differ**. The calculation was $312.84 + $3.95 + $0.71 = **$317.50**, one cent above the printed **$317.49**. The decision required visual confirmation.

The timings describe one device and network. The phone test used fictional built-in images, with no camera, personal gallery, phone identifiers or volunteer data. It does not establish the behavior of later changes on a handset. The recorded 850M WebGPU study and the emulated 490M checks above are separate.

## December 23, 2026 · Live release 2fda7d0f

- **Physical Android through Phone Link.** Opened the [public app](https://atharvdhiman.github.io/Mirage-Lens/) in Chrome and selected **108-image study → Scan this example**. The local text scan took 7.3 seconds. It returned $0.7 for the $0.71 tax. Lens showed **Needs review** and asked for the tax to be checked. Entering the missing digit showed **Figures differ**, calculated $317.50 and printed $317.49. This used a fictional image, no gallery and no volunteer data.
- **Physical device suite.** On the same Android Chrome tab, **Check this device → Run checks** returned **12/12 passed**. The device page tests the local path and cancellation before a model download. It exercises the app with fictional file inputs in the browser and checks reports in memory. It does not test native gallery selection, saved files on disk or GPU inference.
- **Earlier phone WebGPU attempt on 2fda7d0f.** The phone selected compact mode by default. Running VisionPsy2 on the fictional receipt reached GPU preparation. Phone Link disconnected, and the reconnected tab showed a saved example with auto-read off. The cause and inference outcome on that build were unknown. Camera, gallery and personal files were not used.
- **Real compact model on desktop.** Ran the production build in Chrome with a touch viewport and previously downloaded model files. The first live read found the $6 receipt discrepancy in 56.5 seconds. The next upload automatically ran OCR (1.2 seconds) and the browser model (53.5 seconds). The model combined a transfer heading and Amount on one line. The calculator could not assign the amount confidently, so Lens requested review even though the number was in the raw text. Turning off auto-read released the model. The browser reported only local requests. These are single-run timings.
- **Signed-out checks.** Verified published file contents against GitHub, ran the one-cent correction, two-image comparison, device checks (12/12 on Chromium and WebKit) and checked chapter playback with all 22 caption cues. The automated checks ran on desktop browsers, including mobile emulation.

## December 23, 2026 · Optional automatic reads and the missing cent

- [The paired study](../tools/vision/investigate/fieldtest/README.md) uses 108 fictional images and 12 preselected WebGPU reads. The independent browser conversion recovered the missing tax digit on case 017. VisionPsy2 produced 9/12 correct document decisions and OCR produced 10/12 with the same calculator. That includes four correct holds by each. The faster reader made one incorrect match.
- [The default upload test](../tools/vision/investigate/fieldtest/uploads.json) applied the additional safeguards to fresh scans in a 390-pixel Chrome viewport. Of 90 readable examples, 48 got the right decision and 42 required review. All 18 ambiguous cases required review. There were no incorrect definitive results in this regression run. This does not estimate real-world accuracy.
- **Reproduce the correction.** Open **108-image study**, inspect the two original responses, then **Scan this example**. If the tax reads $0.7, Lens should ask for review. Compare the image before typing $0.71 in Tax. The expected result is a $0.01 difference.
- **Physical Android test.** On the preceding public version, the fictional receipt reached WebGPU processing but did not return a usable live model read. Smaller AI input is available for limited devices. It preserves the original and the text scan, but smaller characters can become harder to read. Passing the hardware check does not guarantee inference. The automated tests for cancellation, error fallback, reader conflicts and worker reuse use a controlled worker response. They do not measure phone inference.

## December 23, 2026 · Mobile comparison and corrections

- **Physical Android, Chrome via Phone Link.** On the preceding public build (`9aa3c195`), opened the receipt and tried the fictional transfer pair. The second image scanned in the browser. The debits were $251.25 and $253.25. Confirming the pair showed +$2.00 for both fee and debit. Chrome reported a completed text download. Editing B cleared the confirmation. Restoring the number did not restore approval.
- **Layout regression tests.** Browser emulation caught clipped amounts and hidden reading status. Checked the revised layouts at 15 viewport sizes with default and enlarged text (130%). Checked that a cleared optional fee stays editable and corrections invalidate previous confirmations.
- **Repeat on a device.** Open [Check this device](https://atharvdhiman.github.io/Mirage-Lens/check/), press **Run checks** and leave the tab visible. The 12 checks use fictional images, read the reports in memory and keep results on the page. They exercise OCR and cancellation before the optional model download. The native gallery, WebGPU inference, touch responsiveness and scrolling frame rate require separate tests.

## December 23, 2026 · Two documents and reader disagreements

**Reproduce the filmed browser read.** Download [the fictional receipt](../tools/vision/investigate/stress/columns.png), then upload it as a file on the [homepage](https://atharvdhiman.github.io/Mirage-Lens/). Expand the original OCR output. On a compatible WebGPU device, choose **Read with VisionPsy2** and review the download notice. The [layout chapter](https://atharvdhiman.github.io/Mirage-Lens/demo/#layout) condenses the wait. The images below were processed without using the name or an expected answer.

The recorded run used a local production preview during development, Chrome 159.0.8154.112, Windows, an AMD WebGPU adapter with shader-f16 and the pinned independent ONNX conversion. The [worker](../tools/vision/vision-worker.mjs) received the [full transcription prompt](../apps/web/src/lens/investigation.ts). Its 308.4 seconds include loading the model. At 218 seconds the reader was still downloading. This is a single cold run, not a throughput estimate. The monitor saw only the local preview, huggingface.co and us.aws.cdn.hf.co with no outbound request body or page error. After switching to the cropped example, **Release model** remained available.

| Input | Expected | Result |
| --- | --- | --- |
| Two-column layout | Total $74.40, discount $12.00, subtotal $80.00, tax $6.40 | WebGPU read all four amounts with labels. OCR copied the numbers but paired none correctly. |
| Unconfirmed result | Hold when the readers disagree | **Needs review**. The model's arithmetic remained provisional until a visual comparison. |
| After checking the image | $80.00 + $6.40 − $12.00 = $74.40 | Confirmed the four figures as printed. No field changes. |

**Browser text scan**

```text
SHOP RECEIPT FICTIONAL
Order summary
Total Discount
$74.40 $12.00
Subtotal Tax
$80.00 $6.40
```

**Browser VisionPsy2 output**

```text
SHOP RECEIPT
Order summary
Total $74.40
Discount $12.00
Subtotal $80.00
Tax $6.40
```

**Separate experiment.** [33 labeled fictional cases](../tools/vision/investigate/benchmark/README.md) measured desktop VisionPsy2 versus browser OCR before any user review. The respective results were 29/33 and 27/33. These scores exclude follow-up questions and the app's cross-reader guard. A [second look at the delivery bill](../tools/vision/investigate/benchmark/images/09.png) exposed a heading mistaken for an amount. The app now offers optional layout corrections for some ambiguous headers and reversed rows. Accepting a suggestion is an edit. The original missed cases remain in the scores. Reproduce the recovery controls with the [unit cases](../tests/safety.test.ts) and a freshly rendered [Tax Invoice browser test](../tests/pair.spec.ts).

**Two-screen check.** [A](../tools/vision/investigate/transfer.png) and [B](../tools/vision/investigate/statement.png) each add up independently. The [comparison](../submission/ASSETS/pair.png) requires an explicit link between records and displays +$2.00 on the fee and total debit. Chrome at 1440 px and touch WebKit at 390 px both exercised the example, two fresh file uploads, download prompt cancellation, local comparison export and clearing. Both comparison accessibility scans returned zero violations. [Mobile capture](../submission/ASSETS/investigator-pair-mobile.png) uses browser emulation. No physical device or volunteer outcome is included in this measurement.

**Release checks.** TypeScript and ESLint passed, along with 179 unit tests, 15 Python tests and 20 in-memory simulator checks. Six new real browser OCR cases cover both correct and incorrect totals with handling, GST and tip. After the final scan scheduling change, all 80 browser tests passed, including five focused pair and layout tests. The scripted disagreement test stubs the reader to force a deterministic conflict. The WebGPU run above used the actual model.

**Current film.** [108-second walkthrough](https://atharvdhiman.github.io/Mirage-Lens/demo/) in H.264 at 1920 × 1080, 30 fps, 3,240 decoded frames, original stereo music, 22 English cues and four chapters. SHA-256 of the [MP4](https://atharvdhiman.github.io/Mirage-Lens/demo/mirage-lens.mp4?v=3) is b0cc6fbde37e5aa51d3b5afcb977b19744286f75d2a15dfdc0c15aae41aedf48.

## December 23, 2026 · Earlier screenshot investigation

- [Four examples and two follow-up tasks on each receipt](../tools/vision/investigate/README.md) document fresh desktop reads. [Three additional layouts](../tools/vision/investigate/stress/README.md) compare label pairing. All seven images are controlled examples.
- Chrome 159.0.8154.112 on the AMD WebGPU adapter ran the actual browser worker in a local production preview. A fresh upload of the receipt gave a $135.60 total, a calculated $129.60 and a $6 difference. The same session returned $135.60 for the selected total row. The question “What total is printed on this receipt?” yielded “The total printed on this receipt is $135.60.” Checking the detailed export and then clearing the case succeeded.
- Elapsed times including browser polling were about 176 seconds for the initial run including downloads, 58 seconds for the crop and 131 seconds for the question on this machine under concurrent load. These are single observations. No image or prompt was submitted. The only network requests observed were local assets and model downloads from Hugging Face and its CDN.
- The default export omitted the question and raw text. The detailed export escaped markup. Mobile browser emulations covered 320 and 390 pixel widths. A physical phone was unavailable.
- The first integrated run passed 112 unit tests and 64 browser tests before adding the separate layout comparison dialog. After the dialog was added, the updated eight-test investigation suite passed, including the evidence comparison. Strict TypeScript, ESLint and the release archive check passed. The 96-second captioned walkthrough uses saved desktop answers and a fresh on-device OCR upload.

## December 23, 2026 · Earlier scorecard prototype

[Source build 375883b](https://github.com/AtharvDhiman/Mirage-Lens/commit/375883bf609abfc8ef77a854d09cc7d658f347fb) · [Pages release 33b9cc1](https://github.com/AtharvDhiman/Mirage-Lens/commit/33b9cc174372d5225c2a0789874a5d4706c92193) · [Site](https://atharvdhiman.github.io/Mirage-Lens/) · [Desktop retest](../tools/vision/EVALUATION.md)

- Strict TypeScript, ESLint, 67 unit tests, 20 in-memory simulator checks and 15 Python reader and server tests passed. The in-memory checks made no external writes.
- A full 56-test browser run passed. After the last mobile layout and OCR warning fixes, the 11 Lens tests passed on the release build, including a new regression test for confirming a cropped card after a second read.
- Mobile Chromium and WebKit checks covered uploads, the cropped and blurred confirmation steps, switching readers, evidence and layout. Ten automated accessibility scans across these states found no violations. These scorecard checks used browser emulation only.
- Signed-out Chrome and mobile WebKit opened the deployed site, checked the flipped sign and incomplete example, read a fresh Flash PNG with Tesseract and opened Story and Compare. Chrome also downloaded the HTML report, loaded the [89-second walkthrough](https://github.com/AtharvDhiman/Mirage-Lens/blob/33b9cc174372d5225c2a0789874a5d4706c92193/demo/mirage-lens.mp4) at 1920 × 1080 and played the missing-digits chapter. The video has English captions and no audio.

## WebGPU check on the public site

In a fresh Chrome 159.0.8154.112 session, the browser reported an AMD WebGPU adapter supporting shader-f16. I uploaded the bytes of [the reversed card](../tools/vision/examples/reversed.png) as a new PNG. Tesseract suggested +2.00. I then explicitly chose **Run VisionPsy2 on this device**. The [pinned worker](../tools/vision/vision-worker.mjs) fetched the independent ONNX conversion from Hugging Face and its CDN. The test observed no outgoing requests with an image body. The four decoded values were as follows.

```json
{
    "strategy": "Flash",
    "net": "+2.00",
    "filled": 20,
    "total": 100
}
```

The new browser reading produced **Figures differ**. The same 20 fills yielded −$2.00 in replay. This is one separate WebGPU check on a controlled image. It is excluded from the seven-card desktop score.

## Reproducing the checks

The [desktop VisionPsy2 evaluation](../tools/vision/RESULTS.md) records seven inputs, saved readings and independent comparisons. Follow the [reader instructions](../tools/vision/README.md) to run a fresh measurement. Record the model, build, runtime, device, cold or warm start and any corrections. Keep desktop 850M, browser OCR, browser WebGPU 850M and browser CPU 490M results separate. Record emulation, scripted confirmations and [volunteer observations](../submission/USABILITY.md) separately.

For each release check the [browser workflow](../tests/labs.spec.ts) and [deployment checklist](DEPLOY.md#publish-the-static-site). Verify clean, flipped, masked, cropped and blurred inputs. Check that a reviewer can clear uncertain figures and that the downloaded report preserves their corrections alongside the original answer. A matching comparison checks the simulation’s figures only.

## Browser readers

On 21 December 2026, a local Chrome run using WebGPU on an AMD adapter read
[`flash.png`](../tools/vision/examples/flash.png) with the pinned ONNX weights.
The decoded object was `{"strategy":"Flash","net":"-2.00","filled":20,"total":100}`.
All four fields agreed with the card. This was one browser check. The seven-card desktop
evaluation uses a different runtime. Chrome reported insufficient cache space for part of
the model, so later runs can need another download.

1. Open [Lens](https://atharvdhiman.github.io/Mirage-Lens/), refresh it and select a fresh English PNG or JPEG. Check that Tesseract.js starts automatically, its assets load from the site and the screenshot stays on-device. Test files beyond the 4 MiB and 8 megapixel limits separately.
2. Try a Flash or Harbor card and an unrelated screenshot with text and numbers. Inspect the suggested fields or summary. Correct a count and confirm the review. Check that the simulation uses the reviewed count and that the downloaded OCR report omits unrelated text.
3. Check that the page only requests VisionPsy2 weights after a user selects that option. With a compatible device and sufficient data allowance, run the pinned WebGPU model. Record device, browser, raw answer and outcome. If the model cannot run, record that limitation. Verify that manual review is still possible.
4. Disconnect and open `dist/Mirage.html`. Test a recorded example and manual review of a new screenshot. Compare each report’s source label with the path actually used.

## Historical simulator evidence

The measurements below refer to earlier builds. The [DoraHacks checklist](../submission/READINESS.md) covers the current project and its pending January evaluation.

**20 December 2026 UTC · Mirage.** Local checks finished at 05:17:58. The [machine report](https://github.com/AtharvDhiman/Mirage-Lens/blob/e921ddebf92c2175b5dab9a2aee4a0129e6e4108/evidence/verification.json) records commands, exit codes and elapsed times. The [manifest](https://github.com/AtharvDhiman/Mirage-Lens/blob/e921ddebf92c2175b5dab9a2aee4a0129e6e4108/evidence/manifest.json) binds 17 artifacts to source revision `c78b0dc0`. The [captioned walkthrough](https://github.com/AtharvDhiman/Mirage-Lens/blob/e921ddebf92c2175b5dab9a2aee4a0129e6e4108/submission/REHEARSAL.webm) starts at `#/casebook/07`, opens a replay and lasts [176.36 seconds](https://github.com/AtharvDhiman/Mirage-Lens/blob/e921ddebf92c2175b5dab9a2aee4a0129e6e4108/evidence/recording.json). All scenarios use synthetic data. The demo runs without a viewer account, payment or live trade. The owner’s GitHub account hosted the static site.

Windows x64, 12 logical cores, Node 22.19.0, npm 11.6.2, TypeScript 5.9.3, Vite 7.3.1, React 19.2.4, viem 2.47.5, Vitest 3.2.6, fast-check 4.5.3, Hardhat 2.26.3, solc 0.8.30, Playwright 1.58.2 and Chromium 145.0.7632.6. The [lockfile](../package-lock.json) pins the tree. npm reported deprecation notices for inflight, glob 8, uuid 8 and ESLint 9.39.2 during install. This was a functional verification, with no security audit or certification.

## Mirage story, Casebook and replay verification

A follow-up run on 20 December 2026 passed 54 unit tests, 20 local contract checks and 54 browser tests on the then-current build. The cases included mobile layouts, delayed receipt imports, shared links and oversized Lens images.

Run `npm run evidence` to regenerate the offline checks, browser captures, examples and slides and validate the saved walkthrough. Use `npm run demo:record` after a build to record a new walkthrough. The table gives UTC start times on 20 December.

| UTC | Command | Exit | Observed result |
| --- | --- | ---: | --- |
| 05:14:18 | `npm run doctor` | 0 | 7 checks |
| 05:14:24 | `npm run typecheck` | 0 | Strict TypeScript |
| 05:14:32 | `npm run lint` | 0 | ESLint |
| 05:14:36 | `npm run test` | 0 | 54 passed |
| 05:14:44 | `npm run test:contracts` | 0 | 20 groups |
| 05:14:56 | `npm run deploy:dry-run` | 0 | Identical log evidence |
| 05:15:07 | `npm run verify:receipt -- --examples` | 0 | Regenerated public examples |
| 05:15:08 | `npm run verify:receipt -- evidence/mirage-flash-100.json` | 0 | Matched synthetic receipt |
| 05:15:10 | `npm run verify:receipt -- evidence/mirage-harbor-100.json` | 0 | Matched synthetic receipt |
| 05:15:11 | `npm run leaderboard -- 1 10` | 0 | Synthetic calibration |
| 05:15:13 | `npm run leaderboard -- 1 60` | 0 | Synthetic calibration |
| 05:15:14 | `npm run benchmark` | 0 | Two scenarios, nine timed runs each |
| 05:15:15 | `npm run build` | 0 | Static site and standalone HTML with procedural 3D scenes |
| 05:15:23 | `npm run test:e2e` | 0 | 45 passed |
| 05:17:54 | `npm run deck` | 0 | 5 slides and share image |

**Original Lens baseline.** Five reader tests and seven HTTP tests passed in Python. The local VisionPsy2 model ran on the [three original pre-event cards](../tools/vision/RESULTS.md). The loopback service returned the same raw answers for Flash, Harbor and the covered card. An early browser recording of the first and last checks played through in Chromium at 1440 × 900, 46.84 s, 1,171 frames.

**Mobile interaction.** The [touch suite](../tests/touch.spec.ts) sends browser-level swipes, reverses the pinned queue, pans the draggable Evidence scene, and returns to a scrollable home page. In a separate comparison, Chromium emulated a 390 × 844 touch device at DPR 3 with 3× CPU throttling on AMD Radeon D3D11. A scripted scroll reached 1,200 CSS pixels or the bottom and returned. The table shows one paired run of the standalone viewer before and after the touch changes. These are requestAnimationFrame samples on a PC, sensitive to background load. They do not establish a physical phone frame rate.

| Screen | Prior FPS | Updated FPS | Updated p95 interval |
| --- | ---: | ---: | ---: |
| Compare at 100 followers | 39 | 50 | 25 ms |
| Run lab | 26 | 59 | 22 ms |
| Evidence | 13 | 39 | 41 ms |
| History | 36 | 56 | 24 ms |
| Method | 52 | 58 | 21 ms |

The Compare to Run lab change first appeared at 89 ms, down from 105 ms. Its single longest interval rose from 105 to 126 ms. Opening the app from the story still produced a 168 ms outlier. Evidence had the slowest scrolling. A separate 2.3-second local server test of Evidence at the same emulated size gave 58 and 60 FPS with default CPU speed, and 41 and 47 FPS under 3× throttling. The native touch path avoids full-frame transition snapshots and a second layer of scroll interpolation. Projected shapes and display resolution retain their original settings.

**Story.** [Four browser tests](../tests/story.spec.ts) cover chapter navigation, order book rotation, entry to Compare, phone layout, opt-in audio, the Casebook and graphics context loss. The accessible link text uses the correct singular and plural, and the previous route redirects to Mirage. The story and dashboard agree on the crossover and results at 100 followers. Separate offline Chromium runs exercised WebGL 2 at 1440×900 and an emulated 390×844, plus the Canvas fallback with WebGL disabled. The local 32-second preview uses scripted scrolling and a stepped browser clock. We checked playback and seeking at seven points in the video.

**Casebook.** [Browser tests](../tests/casebook.spec.ts) cover all three starting scenarios, a round trip through the lab, lens movement, queued turns, mouse wheel, phone drag, tablet swipe, keyboard control, reduced motion and an axe check. The offline viewer opens a replay with networking disabled. The diagrams and scenes are drawn locally. A 1280×720 check covers the axis labels and the figures inside the rings after entering from Compare. Moving labels onto the page layer fixed a Chromium rendering issue on tilted SVG charts.

**Motion between pages.** [Four browser tests](../tests/motion.spec.ts) check the five views, animated frames, pause and resume, navigation without replacing the canvas, rapid changes, browser history, mobile layout, reduced motion and Canvas fallback after simulated context loss. The earlier 26-second local preview uses a stepped clock to sample the built UI at 25 frames per second. Its playback and seeking were checked in Chromium. The sampling rate is independent of real-time rendering speed. The captioned rehearsal and motion preview were captured on revision `4cee41e`, before the mouse wheel controller was separated from the intro. The manifest and final browser suite cover the updated build.

**Depth and scrolling.** [Three browser tests](../tests/depth.spec.ts) check native wheel handling, the projected chart, the two dials, keyboard selection, the first 100 orders and reduced-motion checkpoints on a small touch screen. The queue test measures the painted canvas at one and 100 orders and checks the 20 and 80 fills against the crossing scenario. The preview leaves the selected count at nine until the viewer applies the 12-follower checkpoint. Additional checks covered lab input changes, receipt totals, history filters, hover, pause and layouts between 320 and 1440 pixels wide.

**Integrated models.** [Five browser tests](../tests/explore.spec.ts) check natural scroll in both directions, drag, keyboard control, the shared URL, edited caps, invalid inputs, imported signals, filtered scenarios and reduced motion. A 320×568 touch check keeps the canvas above the scrolling content. The [queue tests](../tests/depth.spec.ts) cover the two 100-place boards alongside the graph and cards. The controls keep the selected comparison unchanged until the viewer applies a preview count.

**Public site.** See [previous releases](https://github.com/AtharvDhiman/Mirage-Lens/blob/5f94a2bf6c9a9d0ce8ebb443f94b178d4d91d118/docs/DEPLOY.md#previous-releases) for the deployed revisions and signed-out checks.

**Before the mobile changes.** [Mirage](https://atharvdhiman.github.io/Mirage/) opened in fresh signed-out Chromium profiles at 1366×820 and an emulated 390×844. Both profiles reached all four animated landing chapters in WebGL 2 and opened Compare. All five dashboard routes showed the relevant scene immediately, reached their final step and returned to the initial state with reverse scrolling. Hard reload preserved the route. Casebook advanced to Case 08 and opened its replay. With animation enabled, each of the 200 rank buttons was the hit target at its center on both layouts. Both grids opened rank 9 by click or tap and rank 10 by keyboard. All 20 prior public file hashes matched the build. The previous 26-second local preview uses a stepped browser clock and passed playback and twelve seek checks. A separate desktop check covered the crossover, Case 09, ranks 9 and 21, a shared URL opened in a second context and a receipt download. The original matched on import and a copy with changed quantity was rejected.

**Interaction.** Two [scene tests](../tests/journey.spec.ts) sample actual browser pixels during playback and while paused. They cover Enter and Space, reduced motion, the switch between 11 and 12, and the response to 100 and 10,000 followers. The offline test also samples the animation before checking receipt export. Simulated touch paused the scene before the rank inspection.

**Color and contrast.** The story, Casebook, replay and slides use Exo 2 on graphite with silver lettering. Flash uses champagne and Harbor uses ice blue. Checked keyboard navigation and contrast on Compare, Run lab, Evidence, History and Method. Extra layout checks covered 16 viewport sizes.

**Motion measurements on 20 December.** On the same Windows PC with AMD Radeon graphics, Chromium ran the previous and updated (`b56c684a`) standalone builds three times each, alternating which went first. At 1440 × 900, Compare showed 100 followers per strategy. A scripted 2.1-second scroll moved down 730 pixels and back. A separate mouse wheel input requested 320 pixels. The last sample followed navigation to Run lab for 735 ms.

| Median of three runs | Previous | Updated |
| --- | ---: | ---: |
| Compare animation frames per second | 20 | 58 |
| Frame intervals over 50 ms during the scroll | 20 | 0 |
| Time to reach 315 of 320 requested pixels | 488 ms | 47 ms |
| Longest frame interval while switching from Compare to Run lab | 59 ms | 18 ms |

The test sampled browser animation callbacks. The wheel measurement includes input dispatch and the earlier build’s intentional easing. The results describe this machine and scenario. They do not measure network latency or physical phone performance.

**Earlier motion checks.** In a separate local Chromium run on an earlier release, rendering stayed near the 30 fps scheduling limit across samples with 1, 100 and 10,000 followers. This measures canvas draws over short samples on this machine. Other displays and devices may differ. Manually triggered checks verified the pause setting across navigation, runtime changes to reduced motion and the dashboard fallback with the canvas context disabled. Additional width checks included 32 sizes between 320 and 1920 pixels.

**Previous baseline.** The original local handoff remains in Git at `6d34025` and the first 3D release at `1d0980d`. Its clean install and build comparison used revision `33edcce` at 08:21 UTC. The earlier external checks below were retained. This UI change made no network calls to the sponsor or testnet.

## Archived network checks from 19 December

| UTC | Command or check | Exit | Meaning |
| --- | --- | ---: | --- |
| 08:07:15 | `npm run probe:elysium` | 2 | [Healthy chain 99801](../evidence/chain-probe.json), blocks 37044246 through 37044250. No supported spot ABI and units established. Quickstart redirected, explorer and faucet returned 429. Native call, gas access and deployment unverified. |
| 08:07:21 | `node --import tsx contracts/check.ts evidence/chain-local.json --testnet` | 1 | Correctly refused to treat local events as a testnet record. |
| 08:22:52–57 | `npm run deploy:live -- --chain 99901` and `npm run deploy:live` | 2 each | Expected guard refusals for wrong network and absent approval. No signer or broadcast. |
| 08:22:57 | `npm run probe:coingecko` | 2 | Missing approved Demo key. No provider call, authentic market observation or sponsor verification. |
| 16:45 | [GitHub Pages](https://github.com/AtharvDhiman/Mirage/commit/a9a4befca7d961ca951d22d9af4d743c92142240) | 0 | HTTPS site accessible without an account. Browser and asset checks passed. |
| Pending | External wallet and contest accounts | — | Signing, authentic chain verification and contest registration remain untested. |

## What was reviewed

**Correctness.** Compared every golden boundary, independent reference replay, seeded properties, stale or truncated depth and held basis. The reversal occurs at 12. The local preview changes from 8 to 20 accepted on the same book. Gas was 182,354 at entry and 192,362 at exit. See [contract measurements](CHAIN.md). Median 10,000-rank builds measured 2.945 ms on crossing and 7.887 ms on the fully matched fixture. Scanning all 10,000 cached prefixes took 0.498 and 0.158 ms respectively. These are Node wall times on the local development machine. They exclude layout and device-specific rendering.

**Product.** Fresh browser contexts exercised 1 → 11 → 12 → 100, ranks 9 and 21, fees, both shock histories, export, reload, tamper, offline and incomplete results, invalid links, wrong chain, unavailable relay, thin exits and 10,000 followers. The file-only test disables networking and checks for HTTP attempts. Tested 1440×900, 1280×720, 768×1024, 390×844 and 360×800. Reviewed [desktop](../submission/ASSETS/desktop.png), [comparison](../submission/ASSETS/comparison.png), [phone](../submission/ASSETS/mobile-100.png), [inspector](../submission/ASSETS/rank-9.png) and [stress](../submission/ASSETS/stress.png). Keyboard focus, simulated touch and reduced motion were exercised. Automated axe checks covered WCAG 2.0/2.1 A and AA tags on the five views. No physical device, manual screen-reader or other browser certification is implied.

**Demo.** Initial issues included a font path, conflicting Playwright core versions, a broad selector, lost focus after Escape and an extra file input visible under authored CSS. Corrected the causes, kept the behavior assertions, repeated tests and re-recorded. Reopened the final WebM in Chromium. Checked playback progression, length and seeking to the Casebook, comparison, rank 9, contract preview, stress verdict, receipt import and close. The supplied narration is separate. The video visibly identifies rehearsal data. Replacing missing shots requires new real evidence and a new recording.

File digests include the recorded revision so an otherwise identical receipt from a later build can have a different digest. Check the original file with the CLI.
