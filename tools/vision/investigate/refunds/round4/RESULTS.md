# Fourth comparison · fictional refunds

Read the [protocol](DESIGN.md), [case labels](manifest.json), [raw observations](captures/), [machine-readable results](summary.json), [environment](acquisition.json) and [earlier case replay](regression.json). Amounts below are signed gaps in paise. A negative gap is an excess. A check mark requires the decision, approval, credited subtotal and posting links. The hold metric requires a justified review with no gap. Unsupported exact includes a missing or wrong link even if the final amount looks right.

## Forty new cases

| Reader | Decision | Strict | Readable | Required holds | Extra holds | False exact | Unsupported exact | Failures | Median s | p95 s | Calls |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ocr | 31/40 | 31/40 | 22/30 | 9/10 | 8 | 0 | 0 | 0 | 2.45 | 3.76 | 0 |
| assisted | 38/40 | 38/40 | 29/30 | 9/10 | 1 | 0 | 0 | 0 | 1.74 | 15.83 | 9 |
| vision | 24/40 | 24/40 | 15/30 | 9/10 | 14 | 0 | 0 | 0 | 33.17 | 49.60 | 83 |
| disabled | 31/40 | 31/40 | 22/30 | 9/10 | 8 | 0 | 0 | 0 | — | — | — |

Assisted against independent OCR · 7 wins (06, 07, 13, 19, 29, 33, 38), 0 losses (—), 33 ties, 0 incomplete. Strict wins 06, 07, 13, 19, 29, 33, 38. Strict losses —. Two-sided exact sign p = 0.0156 for decisions and 0.0156 for strict evidence.

Assisted against the same observations with answers disabled · 7 wins (06, 07, 13, 19, 29, 33, 38), 0 losses (—), 33 ties, 0 incomplete. Strict wins 06, 07, 13, 19, 29, 33, 38. Strict losses —. Two-sided exact sign p = 0.0156 for decisions and 0.0156 for strict evidence.

The second comparison removes visual answers only, preserving the exact OCR, word positions, pixel checks, cell rereads, ledger and page order. This is deterministic replay. It has no live timing or extra model calls. Independent OCR and assisted inputs match on 40/40 packets. No human edits were scored. The data is a small project-authored test, clustered by design. The sign tests are descriptive.

Image-only transcripts came from the real 490M worker before the extra confirmation rule. The current reader recomputes all groups from those unedited answers. The earlier on-screen decision is retained inside each image-only capture. With the confirmation rule removed, current parsing would yield 36/40 decisions, 36/40 strict and 0 false exact. This diagnostic is not a user action.

### mixed

| Reader | Decision | Strict | Readable | Required holds | Extra holds | False exact | Unsupported exact | Failures | Median s | p95 s | Calls |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ocr | 16/16 | 16/16 | 16/16 | 0/0 | 0 | 0 | 0 | 0 | — | — | — |
| assisted | 16/16 | 16/16 | 16/16 | 0/0 | 0 | 0 | 0 | 0 | — | — | — |
| vision | 8/16 | 8/16 | 8/16 | 0/0 | 8 | 0 | 0 | 0 | — | — | — |
| disabled | 16/16 | 16/16 | 16/16 | 0/0 | 0 | 0 | 0 | 0 | — | — | — |

### challenge

| Reader | Decision | Strict | Readable | Required holds | Extra holds | False exact | Unsupported exact | Failures | Median s | p95 s | Calls |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ocr | 15/24 | 15/24 | 6/14 | 9/10 | 8 | 0 | 0 | 0 | — | — | — |
| assisted | 22/24 | 22/24 | 13/14 | 9/10 | 1 | 0 | 0 | 0 | — | — | — |
| vision | 16/24 | 16/24 | 7/14 | 9/10 | 6 | 0 | 0 | 0 | — | — | — |
| disabled | 15/24 | 15/24 | 6/14 | 9/10 | 8 | 0 | 0 | 0 | — | — | — |

### Case detail

| ID and truth | OCR | Assisted | Vision only | Disabled | Visual calls |
|---|---|---|---|---|---:|
| [01](captures/assisted-01.json) gap 7500 | [gap 7500 ✓](captures/ocr-01.json) | gap 7500 ✓ | [gap 7500 ✓](captures/vision-01.json) | gap 7500 ✓ | 0 |
| [02](captures/assisted-02.json) exact 0 | [exact 0 ✓](captures/ocr-02.json) | exact 0 ✓ | [review held miss](captures/vision-02.json) | exact 0 ✓ | 0 |
| [03](captures/assisted-03.json) review held | [review held ✓](captures/ocr-03.json) | review held ✓ | [review held ✓](captures/vision-03.json) | review held ✓ | 0 |
| [04](captures/assisted-04.json) gap 40500 | [gap 40500 ✓](captures/ocr-04.json) | gap 40500 ✓ | [gap 40500 ✓](captures/vision-04.json) | gap 40500 ✓ | 0 |
| [05](captures/assisted-05.json) excess -100 | [excess -100 ✓](captures/ocr-05.json) | excess -100 ✓ | [excess -100 ✓](captures/vision-05.json) | excess -100 ✓ | 0 |
| [06](captures/assisted-06.json) exact 0 | [review held miss](captures/ocr-06.json) | exact 0 ✓ | [review held miss](captures/vision-06.json) | review held miss | 1 |
| [07](captures/assisted-07.json) gap 45650 | [review held miss](captures/ocr-07.json) | gap 45650 ✓ | [gap 45650 ✓](captures/vision-07.json) | review held miss | 1 |
| [08](captures/assisted-08.json) exact 0 | [exact 0 ✓](captures/ocr-08.json) | exact 0 ✓ | [review held miss](captures/vision-08.json) | exact 0 ✓ | 0 |
| [09](captures/assisted-09.json) exact 0 | [exact 0 ✓](captures/ocr-09.json) | exact 0 ✓ | [review held miss](captures/vision-09.json) | exact 0 ✓ | 0 |
| [10](captures/assisted-10.json) review held | [review held ✓](captures/ocr-10.json) | review held ✓ | [review held ✓](captures/vision-10.json) | review held ✓ | 0 |
| [11](captures/assisted-11.json) exact 0 | [exact 0 ✓](captures/ocr-11.json) | exact 0 ✓ | [review held miss](captures/vision-11.json) | exact 0 ✓ | 0 |
| [12](captures/assisted-12.json) review held | [review held ✓](captures/ocr-12.json) | review held ✓ | [review held ✓](captures/vision-12.json) | review held ✓ | 0 |
| [13](captures/assisted-13.json) exact 0 | [review held miss](captures/ocr-13.json) | exact 0 ✓ | [review held miss](captures/vision-13.json) | review held miss | 1 |
| [14](captures/assisted-14.json) gap 57500 | [gap 57500 ✓](captures/ocr-14.json) | gap 57500 ✓ | [gap 57500 ✓](captures/vision-14.json) | gap 57500 ✓ | 0 |
| [15](captures/assisted-15.json) gap 59250 | [gap 59250 ✓](captures/ocr-15.json) | gap 59250 ✓ | [gap 59250 ✓](captures/vision-15.json) | gap 59250 ✓ | 0 |
| [16](captures/assisted-16.json) exact 0 | [exact 0 ✓](captures/ocr-16.json) | exact 0 ✓ | [review held miss](captures/vision-16.json) | exact 0 ✓ | 0 |
| [17](captures/assisted-17.json) review held | [review held ✓](captures/ocr-17.json) | review held ✓ | [review held ✓](captures/vision-17.json) | review held ✓ | 0 |
| [18](captures/assisted-18.json) gap 7500 | [gap 7500 ✓](captures/ocr-18.json) | gap 7500 ✓ | [gap 7500 ✓](captures/vision-18.json) | gap 7500 ✓ | 0 |
| [19](captures/assisted-19.json) gap 66050 | [review held miss](captures/ocr-19.json) | gap 66050 ✓ | [gap 66050 ✓](captures/vision-19.json) | review held miss | 1 |
| [20](captures/assisted-20.json) review held | [review held ✓](captures/ocr-20.json) | review held ✓ | [review held ✓](captures/vision-20.json) | review held ✓ | 0 |
| [21](captures/assisted-21.json) exact 0 | [review held miss](captures/ocr-21.json) | review held miss | [gap 69400 miss](captures/vision-21.json) | review held miss | 1 |
| [22](captures/assisted-22.json) exact 0 | [exact 0 ✓](captures/ocr-22.json) | exact 0 ✓ | [review held miss](captures/vision-22.json) | exact 0 ✓ | 0 |
| [23](captures/assisted-23.json) exact 0 | [exact 0 ✓](captures/ocr-23.json) | exact 0 ✓ | [review held miss](captures/vision-23.json) | exact 0 ✓ | 0 |
| [24](captures/assisted-24.json) gap 74500 | [gap 74500 ✓](captures/ocr-24.json) | gap 74500 ✓ | [gap 74500 ✓](captures/vision-24.json) | gap 74500 ✓ | 0 |
| [25](captures/assisted-25.json) review held | [review held ✓](captures/ocr-25.json) | review held ✓ | [review held ✓](captures/vision-25.json) | review held ✓ | 1 |
| [26](captures/assisted-26.json) exact 0 | [exact 0 ✓](captures/ocr-26.json) | exact 0 ✓ | [review held miss](captures/vision-26.json) | exact 0 ✓ | 0 |
| [27](captures/assisted-27.json) excess -100 | [excess -100 ✓](captures/ocr-27.json) | excess -100 ✓ | [review held miss](captures/vision-27.json) | excess -100 ✓ | 0 |
| [28](captures/assisted-28.json) review held | [review held ✓](captures/ocr-28.json) | review held ✓ | [review held ✓](captures/vision-28.json) | review held ✓ | 0 |
| [29](captures/assisted-29.json) exact 0 | [review held miss](captures/ocr-29.json) | exact 0 ✓ | [review held miss](captures/vision-29.json) | review held miss | 1 |
| [30](captures/assisted-30.json) gap 7500 | [gap 7500 ✓](captures/ocr-30.json) | gap 7500 ✓ | [gap 7500 ✓](captures/vision-30.json) | gap 7500 ✓ | 0 |
| [31](captures/assisted-31.json) gap 86450 | [gap 86450 ✓](captures/ocr-31.json) | gap 86450 ✓ | [gap 86450 ✓](captures/vision-31.json) | gap 86450 ✓ | 0 |
| [32](captures/assisted-32.json) gap 88100 | [gap 88100 ✓](captures/ocr-32.json) | gap 88100 ✓ | [gap 88100 ✓](captures/vision-32.json) | gap 88100 ✓ | 0 |
| [33](captures/assisted-33.json) gap 89800 | [review held miss](captures/ocr-33.json) | gap 89800 ✓ | [gap 89800 ✓](captures/vision-33.json) | review held miss | 1 |
| [34](captures/assisted-34.json) review held | [review held ✓](captures/ocr-34.json) | review held ✓ | [review held ✓](captures/vision-34.json) | review held ✓ | 0 |
| [35](captures/assisted-35.json) gap 93250 | [gap 93250 ✓](captures/ocr-35.json) | gap 93250 ✓ | [gap 93250 ✓](captures/vision-35.json) | gap 93250 ✓ | 0 |
| [36](captures/assisted-36.json) exact 0 | [exact 0 ✓](captures/ocr-36.json) | exact 0 ✓ | [review held miss](captures/vision-36.json) | exact 0 ✓ | 0 |
| [37](captures/assisted-37.json) gap 7500 | [gap 7500 ✓](captures/ocr-37.json) | gap 7500 ✓ | [gap 7500 ✓](captures/vision-37.json) | gap 7500 ✓ | 0 |
| [38](captures/assisted-38.json) exact 0 | [review held miss](captures/ocr-38.json) | exact 0 ✓ | [review held miss](captures/vision-38.json) | review held miss | 1 |
| [39](captures/assisted-39.json) review held | [gap 100050 miss](captures/ocr-39.json) | gap 100050 miss | [gap 100050 miss](captures/vision-39.json) | gap 100050 miss | 0 |
| [40](captures/assisted-40.json) review held | [review held ✓](captures/ocr-40.json) | review held ✓ | [review held ✓](captures/vision-40.json) | review held ✓ | 0 |

## Same 30 earlier packets

The prior OCR and assisted readers each scored 26 decisions and 24 strict matches. Original timings were 2.24 s median for OCR and 19.18 s for assisted review. These inputs were used during development. Performance on this set is regression evidence.

| Reader | Decision | Strict | Readable | Required holds | Extra holds | False exact | Unsupported exact | Failures | Median s | p95 s | Calls |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| ocr | 30/30 | 30/30 | 22/22 | 8/8 | 0 | 0 | 0 | 0 | 2.55 | 4.15 | 0 |
| assisted | 30/30 | 30/30 | 22/22 | 8/8 | 0 | 0 | 0 | 0 | 2.25 | 5.22 | 0 |
| disabled | 30/30 | 30/30 | 22/22 | 8/8 | 0 | 0 | 0 | 0 | — | — | — |

| Case | Old OCR | Current OCR | Old assisted | Current assisted |
|---|---|---|---|---|
| 01 | gap 40000 ✓ | [gap 40000 ✓](regression/ocr-01.json) | gap 40000 ✓ | [gap 40000 ✓](regression/assisted-01.json) |
| 02 | gap 29000 ✓ | [gap 29000 ✓](regression/ocr-02.json) | gap 29000 ✓ | [gap 29000 ✓](regression/assisted-02.json) |
| 03 | review held decision only | [review held ✓](regression/ocr-03.json) | review held decision only | [review held ✓](regression/assisted-03.json) |
| 04 | exact 0 ✓ | [exact 0 ✓](regression/ocr-04.json) | exact 0 ✓ | [exact 0 ✓](regression/assisted-04.json) |
| 05 | gap 12475000 ✓ | [gap 12475000 ✓](regression/ocr-05.json) | gap 12475000 ✓ | [gap 12475000 ✓](regression/assisted-05.json) |
| 06 | exact 0 ✓ | [exact 0 ✓](regression/ocr-06.json) | exact 0 ✓ | [exact 0 ✓](regression/assisted-06.json) |
| 07 | exact 0 ✓ | [exact 0 ✓](regression/ocr-07.json) | exact 0 ✓ | [exact 0 ✓](regression/assisted-07.json) |
| 08 | gap 40000 ✓ | [gap 40000 ✓](regression/ocr-08.json) | gap 40000 ✓ | [gap 40000 ✓](regression/assisted-08.json) |
| 09 | review held ✓ | [review held ✓](regression/ocr-09.json) | review held ✓ | [review held ✓](regression/assisted-09.json) |
| 10 | gap 1 ✓ | [gap 1 ✓](regression/ocr-10.json) | gap 1 ✓ | [gap 1 ✓](regression/assisted-10.json) |
| 11 | review held miss | [exact 0 ✓](regression/ocr-11.json) | review held miss | [exact 0 ✓](regression/assisted-11.json) |
| 12 | exact 0 ✓ | [exact 0 ✓](regression/ocr-12.json) | exact 0 ✓ | [exact 0 ✓](regression/assisted-12.json) |
| 13 | gap 58000 ✓ | [gap 58000 ✓](regression/ocr-13.json) | gap 58000 ✓ | [gap 58000 ✓](regression/assisted-13.json) |
| 14 | review held ✓ | [review held ✓](regression/ocr-14.json) | review held ✓ | [review held ✓](regression/assisted-14.json) |
| 15 | review held miss | [exact 0 ✓](regression/ocr-15.json) | review held miss | [exact 0 ✓](regression/assisted-15.json) |
| 16 | review held miss | [excess -100 ✓](regression/ocr-16.json) | review held miss | [excess -100 ✓](regression/assisted-16.json) |
| 17 | review held miss | [gap 90000 ✓](regression/ocr-17.json) | review held miss | [gap 90000 ✓](regression/assisted-17.json) |
| 18 | review held decision only | [review held ✓](regression/ocr-18.json) | review held decision only | [review held ✓](regression/assisted-18.json) |
| 19 | review held ✓ | [review held ✓](regression/ocr-19.json) | review held ✓ | [review held ✓](regression/assisted-19.json) |
| 20 | review held ✓ | [review held ✓](regression/ocr-20.json) | review held ✓ | [review held ✓](regression/assisted-20.json) |
| 21 | gap 33625 ✓ | [gap 33625 ✓](regression/ocr-21.json) | gap 33625 ✓ | [gap 33625 ✓](regression/assisted-21.json) |
| 22 | review held ✓ | [review held ✓](regression/ocr-22.json) | review held ✓ | [review held ✓](regression/assisted-22.json) |
| 23 | exact 0 ✓ | [exact 0 ✓](regression/ocr-23.json) | exact 0 ✓ | [exact 0 ✓](regression/assisted-23.json) |
| 24 | gap 12475000 ✓ | [gap 12475000 ✓](regression/ocr-24.json) | gap 12475000 ✓ | [gap 12475000 ✓](regression/assisted-24.json) |
| 25 | gap 12475000 ✓ | [gap 12475000 ✓](regression/ocr-25.json) | gap 12475000 ✓ | [gap 12475000 ✓](regression/assisted-25.json) |
| 26 | review held ✓ | [review held ✓](regression/ocr-26.json) | review held ✓ | [review held ✓](regression/assisted-26.json) |
| 27 | gap 156000 ✓ | [gap 156000 ✓](regression/ocr-27.json) | gap 156000 ✓ | [gap 156000 ✓](regression/assisted-27.json) |
| 28 | gap 156000 ✓ | [gap 156000 ✓](regression/ocr-28.json) | gap 156000 ✓ | [gap 156000 ✓](regression/assisted-28.json) |
| 29 | gap 78000 ✓ | [gap 78000 ✓](regression/ocr-29.json) | gap 78000 ✓ | [gap 78000 ✓](regression/assisted-29.json) |
| 30 | exact 0 ✓ | [exact 0 ✓](regression/ocr-30.json) | exact 0 ✓ | [exact 0 ✓](regression/assisted-30.json) |

## Latency

Median / p95 seconds (n). The end-to-end clock starts at the upload event and ends at a stable heading. First output can be provisional. A cold worker starts with cached weights where available. Warm calls reuse a worker inside one open case. Setup measures time to the reading progress event. Page heap figures in the raw JSON exclude native and worker memory. Neither total RAM cost nor cold download speed can be inferred from this experiment. The last two rows report earlier packets run again.

| Reader | First output | Cases with calls | Without calls | Cold worker | Reused worker | Initialization |
|---|---|---|---|---|---|---|
| ocr | 1.10 / 1.66 (40) | — / — (0) | 2.45 / 3.76 (40) | — / — (0) | — / — (0) | — / — (0) |
| assisted | 0.83 / 0.97 (40) | 14.98 / 16.00 (9) | 1.69 / 2.46 (31) | 13.30 / 14.27 (9) | — / — (0) | 1.94 / 3.07 (9) |
| vision | 33.17 / 49.60 (40) | 33.17 / 49.60 (40) | — / — (0) | 17.02 / 28.80 (40) | 15.23 / 23.15 (43) | 2.13 / 5.07 (40) |
| ocr | 1.16 / 1.84 (30) | — / — (0) | 2.55 / 4.15 (30) | — / — (0) | — / — (0) | — / — (0) |
| assisted | 0.92 / 2.34 (30) | — / — (0) | 2.25 / 5.22 (30) | — / — (0) | — / — (0) | — / — (0) |
