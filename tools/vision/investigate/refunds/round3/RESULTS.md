# Refund Investigator · round 3

This scorecard uses fictional screenshots and automatic first-pass captures. INR paise. A positive gap means not all approved money is accounted for. A negative gap means excess. Review withholds the gap.

40 unique pages appear 68 times per complete primary arm. The same evidence occurs in multiple packets. Counts describe this split and do not establish a population success rate.

## What changed with visual checks

Against OCR, assisted review won 0 cases, lost 0 and tied 30 across 30 comparable pairs. 0 pairs were incomplete or failed.
No assisted win accompanied a visual call or cached answer.
30 of 30 paired captures had identical OCR text, lines and image checks. 0 assisted wins also had identical OCR evidence, a visual call or cached answer, and at least one changed field.

[Packet labels and shared pages](manifest.json) · [Per-case metrics](summary.json) · [Capture files](captures/)

## Outcomes by split

One decision and signed gap per packet. Review counts only if expected and the gap is withheld. Strict scoring also requires approved amount, credited subtotal, and the set of distinct eligible posting IDs net of full reversals. A readable case held for review is a miss. Include timeouts and failures in denominators. Count first-pass output only. Keep corrections separate.
Each packet needs one approval and one refund group. An absent group cannot earn a correct hold. Missing captures and cancelled, edited or failed runs earn no correct decision. Paired comparisons use completed unedited captures in both arms.

| Split | Reader | Decision + gap | Strict | Readable resolved | Required holds | Unnecessary holds | False exact | Failures |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Scheduled | OCR | 26/30 | 24/30 | 18/22 | 8/8 | 4 | 0 | 0 |
| Scheduled | VisionPsy2 | 23/30 | 20/30 | 15/22 | 8/8 | 6 | 0 | 0 |
| Scheduled | Assisted | 26/30 | 24/30 | 18/22 | 8/8 | 4 | 0 | 0 |
| Scheduled | Whole page | 4/6 | 3/6 | 3/5 | 1/1 | 2 | 0 | 0 |
| Scheduled | GPU 850M | 3/3 | 2/3 | 2/2 | 1/1 | 0 | 0 | 0 |
| Mixed | OCR | 13/16 | 13/16 | 10/13 | 3/3 | 3 | 0 | 0 |
| Mixed | VisionPsy2 | 11/16 | 11/16 | 8/13 | 3/3 | 5 | 0 | 0 |
| Mixed | Assisted | 13/16 | 13/16 | 10/13 | 3/3 | 3 | 0 | 0 |
| Challenge | OCR | 13/14 | 11/14 | 8/9 | 5/5 | 1 | 0 | 0 |
| Challenge | VisionPsy2 | 12/14 | 9/14 | 7/9 | 5/5 | 1 | 0 | 0 |
| Challenge | Assisted | 13/14 | 11/14 | 8/9 | 5/5 | 1 | 0 | 0 |
| Timing | OCR | 6/6 | 5/6 | 5/5 | 1/1 | 0 | 0 | 0 |
| Timing | VisionPsy2 | 4/6 | 3/6 | 3/5 | 1/1 | 2 | 0 | 0 |
| Timing | Assisted | 6/6 | 5/6 | 5/5 | 1/1 | 0 | 0 | 0 |
| GPU subset | OCR | 3/3 | 2/3 | 2/2 | 1/1 | 0 | 0 | 0 |
| GPU subset | VisionPsy2 | 2/3 | 1/3 | 1/2 | 1/1 | 1 | 0 | 0 |
| GPU subset | Assisted | 3/3 | 2/3 | 2/2 | 1/1 | 0 | 0 | 0 |

The whole-page and GPU arms cover their preselected subsets only. Mixed and challenge packets do not overlap. The timing and GPU subsets draw from both.

## Paired decisions

| Comparison | Complete | Wins | Losses | Ties | Both wrong | Recovered readable | Prevented false exact | Introduced false exact | Incomplete |
|---|---:|---|---|---:|---|---|---|---|---|
| Assisted vs OCR | 30/30 | — | — | 30 | 11, 15, 16, 17 | — | — | — | — |
| VisionPsy2 vs OCR | 30/30 | — | 02, 04, 12 | 27 | 11, 15, 16, 17 | — | — | — | — |
| Assisted vs VisionPsy2 | 30/30 | 02, 04, 12 | — | 27 | 11, 15, 16, 17 | 02, 04, 12 | — | — | — |
| Assisted vs Whole page | 6/6 | 02, 04 | — | 4 | — | 02, 04 | — | — | — |
| GPU 850M vs Assisted | 3/3 | — | — | 3 | — | — | — | — | — |
| Assisted vs OCR · mixed | 16/16 | — | — | 16 | 15, 16, 17 | — | — | — | — |
| Assisted vs OCR · challenge | 14/14 | — | — | 14 | 11 | — | — | — | — |

Lists identify packet numbers. A prevented false exact can still be an incorrect hold. Only a correct decision and gap earns a win.

## Evidence checks

An eligible posting must be counted at the correct source row with the printed ID and posted status. Status totals count each distinct source row once and mark it wrong if any scheduled appearance missed it. Direction errors count posted versus debit flips. A missing row counts against status accuracy.

| Reader | Status correct | Missing | Extra | Status errors | Direction | Amount | Reference | Link precision | Link recall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| OCR | 43/44 | 0 | 2 | 1 | 0 | 5 | 0 | 100.0% | 83.3% |
| VisionPsy2 | 35/44 | 4 | 2 | 5 | 1 | 7 | 2 | 100.0% | 55.6% |
| Assisted | 43/44 | 0 | 2 | 1 | 0 | 5 | 1 | 100.0% | 83.3% |
| Whole page | 11/13 | 1 | 0 | 1 | 0 | 2 | 0 | 100.0% | 50.0% |
| GPU 850M | 7/7 | 0 | 0 | 0 | 0 | 1 | 0 | 100.0% | 100.0% |

## Measured time and calls

Values show p50 / p95 in milliseconds with the observation count in parentheses. The median averages the two middle values and p95 uses nearest rank. First output includes provisional results. Whole-page and crop times are per timed worker call. OCR times cover positive per-page intervals.

Warm estimates omit the first scheduled packet in each arm. Reloading the UI still incurs worker startup. These timings cannot isolate a fresh download or prove a warm model persisted across reloads. Missing times never count as zero.

| Reader | End to end | Warm estimate | First output | OCR | Whole page | Crop | Model calls | Model hits | OCR hits | Cancelled | Corrections |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| OCR | 2240.5 / 4309 (30) | 2281 / 4309 (29) | 1037.5 / 1386 (30) | 1012 / 1576 (68) | — | — | 0 | 0 | 0 | 0.0% | 0 |
| VisionPsy2 | 37726 / 90756 (30) | 38079 / 90756 (29) | 37726 / 90756 (30) | — | 18086 / 32782 (68) | — | 68 | 0 | 0 | 0.0% | 0 |
| Assisted | 19175 / 31154 (30) | 19229 / 31154 (29) | 1093 / 1565 (30) | 1058 / 1677 (68) | — | 14760 / 21277 (34) | 34 | 0 | 0 | 0.0% | 0 |
| Whole page | 32312 / 48880 (6) | 33499 / 48880 (5) | 32312 / 48879 (6) | — | 13688 / 23121 (12) | 8769.5 / 8934 (2) | 14 | 0 | 0 | 0.0% | 0 |
| GPU 850M | 124564 / 434034 (3) | 260389.5 / 434034 (2) | 984 / 2628 (3) | 999 / 3027 (6) | — | 147579 / 254977 (4) | 4 | 0 | 0 | 0.0% | 0 |

### Same timing subset

| Reader | End to end | Crops | Whole pages | Calls |
|---|---|---|---|---:|
| OCR | 2109 / 2316 (6) | — | — | 0 |
| VisionPsy2 | 53176.5 / 79973 (6) | — | 24100.5 / 55303 (12) | 12 |
| Assisted | 12722 / 18811 (6) | 9928 / 11976 (7) | — | 7 |
| Whole page | 32312 / 48880 (6) | 8769.5 / 8934 (2) | 13688 / 23121 (12) | 14 |

### Assisted routing

Assisted packets with no model call or cached model answer include 27.

| State / field / reason | Occurrences |
|---|---:|
| fresh / direction / Check transaction column against balance | 5 |
| fresh / posting / Possible hidden characters | 2 |
| fresh / status / Check completion wording | 2 |
| fresh / status / First posted row spot check | 14 |
| fresh / status / Missing or disputed field | 11 |
| skipped / direction / Multiple or uncertain row anchors. Select a single row to check. | 3 |
| skipped / posting / Multiple or uncertain row anchors. Select a single row to check. | 1 |
| skipped / status / Another clear posting was sampled. | 6 |
| skipped / status / Clear approval or context. No visual check needed. | 30 |

### Changes from OCR to assisted review

Rows use the displayed page order. A field change may leave the net decision unchanged.

| Packet | Same OCR evidence | Visual calls | Page / row | Changed fields |
|---|---|---:|---|---|
| 09 | Yes | 1 | 2 / 1 | posting, issues |
| 18 | Yes | 2 | 2 / 1 | issues |

## Packet ledger

A tick means strict success, ~ means a correct decision with missing or incorrect support, and × means the state or signed gap was wrong. Absent and failed records remain in the denominator. A dash marks an unscheduled packet.

| ID | Split | Expected | OCR | VisionPsy2 | Assisted | Whole page | GPU 850M |
|---|---|---|---|---|---|---|---|
| 01 | Mixed | gap 40000 | gap 40000 ✓ | gap 40000 ✓ | gap 40000 ✓ | gap 40000 ✓ | gap 40000 ✓ |
| 02 | Challenge | gap 29000 | gap 29000 ✓ | review × | gap 29000 ✓ | review × | gap 29000 ✓ |
| 03 | Challenge | review  | review ~ | review ~ | review ~ | review ~ | review ~ |
| 04 | Mixed | exact 0 | exact 0 ✓ | review × | exact 0 ✓ | review × | — |
| 05 | Mixed | gap 12475000 | gap 12475000 ✓ | gap 12475000 ✓ | gap 12475000 ✓ | gap 12475000 ✓ | — |
| 06 | Challenge | exact 0 | exact 0 ✓ | exact 0 ✓ | exact 0 ✓ | exact 0 ✓ | — |
| 07 | Mixed | exact 0 | exact 0 ✓ | exact 0 ✓ | exact 0 ✓ | — | — |
| 08 | Challenge | gap 40000 | gap 40000 ✓ | gap 40000 ✓ | gap 40000 ✓ | — | — |
| 09 | Challenge | review  | review ✓ | review ✓ | review ✓ | — | — |
| 10 | Mixed | gap 1 | gap 1 ✓ | gap 1 ✓ | gap 1 ✓ | — | — |
| 11 | Challenge | exact 0 | review × | gap 58000 × | review × | — | — |
| 12 | Mixed | exact 0 | exact 0 ✓ | review × | exact 0 ✓ | — | — |
| 13 | Mixed | gap 58000 | gap 58000 ✓ | gap 58000 ✓ | gap 58000 ✓ | — | — |
| 14 | Challenge | review  | review ✓ | review ~ | review ✓ | — | — |
| 15 | Mixed | exact 0 | review × | review × | review × | — | — |
| 16 | Mixed | excess -100 | review × | review × | review × | — | — |
| 17 | Mixed | gap 90000 | review × | review × | review × | — | — |
| 18 | Challenge | review  | review ~ | review ~ | review ~ | — | — |
| 19 | Mixed | review  | review ✓ | review ✓ | review ✓ | — | — |
| 20 | Mixed | review  | review ✓ | review ✓ | review ✓ | — | — |
| 21 | Challenge | gap 33625 | gap 33625 ✓ | gap 33625 ✓ | gap 33625 ✓ | — | — |
| 22 | Mixed | review  | review ✓ | review ✓ | review ✓ | — | — |
| 23 | Mixed | exact 0 | exact 0 ✓ | exact 0 ✓ | exact 0 ✓ | — | — |
| 24 | Mixed | gap 12475000 | gap 12475000 ✓ | gap 12475000 ✓ | gap 12475000 ✓ | — | — |
| 25 | Mixed | gap 12475000 | gap 12475000 ✓ | gap 12475000 ✓ | gap 12475000 ✓ | — | — |
| 26 | Challenge | review  | review ✓ | review ✓ | review ✓ | — | — |
| 27 | Challenge | gap 156000 | gap 156000 ✓ | gap 156000 ✓ | gap 156000 ✓ | — | — |
| 28 | Challenge | gap 156000 | gap 156000 ✓ | gap 156000 ✓ | gap 156000 ✓ | — | — |
| 29 | Challenge | gap 78000 | gap 78000 ✓ | gap 78000 ✓ | gap 78000 ✓ | — | — |
| 30 | Challenge | exact 0 | exact 0 ✓ | exact 0 ✓ | exact 0 ✓ | — | — |

## Error inventory

A false alert means a gap or excess on an exact packet. An unsupported alert asserts a gap or excess when the evidence requires review. Unsupported clearances include exact decisions with incorrect support. The categories can overlap.

| Category | OCR | VisionPsy2 | Assisted | Whole page | GPU 850M |
|---|---|---|---|---|---|
| missing approval | — | — | — | — | — |
| incorrect clearance | — | — | — | — | — |
| unsupported clearance | — | — | — | — | — |
| false alert | — | 11 | — | — | — |
| unsupported alert | — | — | — | — | — |
| wrong amount | 11, 15, 16 | 02, 04, 11, 12, 14, 15, 16 | 11, 15, 16 | 02, 04 | — |
| unnecessary hold | 11, 15, 16, 17 | 02, 04, 12, 15, 16, 17 | 11, 15, 16, 17 | 02, 04 | — |
| unsupported hold | 03, 18 | 03, 14, 18 | 03, 18 | 03 | 03 |
| id association | 11, 15, 16 | 02, 04, 11, 12, 14, 15, 16 | 09, 11, 15, 16 | 02, 04 | — |
| status | 18 | 02, 11, 12, 14, 18 | 18 | 02 | — |
| direction | — | 11 | — | — | — |
| missing rows | — | 02, 11, 14 | — | 02 | — |
| extra rows | 29, 30 | 29, 30 | 29, 30 | — | — |
| export mismatch | — | — | — | — | — |
| heading mismatch | — | — | — | — | — |

### Incomplete and failed packets

Every scheduled packet has a completed capture.
