# Archived refund regression checks

These fictional screenshots were used during development. Each current result reuses the saved OCR lines and full-page VisionPsy2 answer appropriate to its mode. No model ran and there are no new timings. The comparison excludes pixel checks and targeted crops. It cannot establish a new model gain.

The script checks the frozen file digests, runs the current parser and repeats reconciliation with the events reversed. A strict match requires exactly one group with the expected state, signed gap, approval, eligible subtotal and posting IDs from the correct source rows.

## Round 2 assisted losses

| Case | Pages | Original evidence and cause | Archived assisted | Current assisted | Posting references | Remaining review |
| --- | --- | --- | --- | --- | --- | --- |
| 11 | 016, 017, 019 | 017 lost both posting IDs in the model answer. OCR separates the ₹615 credit, equal debit and two balances. | review · approval ₹1,420 · credited ₹0 · gap withheld | gap · approval ₹1,420 · credited ₹615 · gap ₹805 | CX-259 posted (counted), CX-879 debit (excluded), CX-624 pending (pending) | None |
| 12 | 017, 016, 018 | 017 lost both posting IDs in the model answer. OCR separates the ₹615 credit, equal debit and two balances. | review · approval ₹1,420 · credited ₹0 · gap withheld | exact · approval ₹1,420 · credited ₹1,420 · gap ₹0 | CX-259 posted (counted), CX-879 debit (excluded), CX-624 posted (counted) | None |
| 13 | 016, 017, 021 | 017 lost both posting IDs in the model answer. OCR separates the ₹615 credit, equal debit and two balances. | review · approval ₹1,420 · credited ₹0 · gap withheld | gap · approval ₹1,420 · credited ₹615 · gap ₹805 | CX-259 posted (counted), CX-879 debit (excluded), CX-387 posted (excluded) | None |
| 15 | 022, 023, 024 | 023 repeated the amount and status in one model answer. Only one printed posting supports the credit. | review · approval ₹1,430.40 · credited ₹0 · gap withheld | gap · approval ₹1,430.40 · credited ₹0 · gap ₹1,430.40 | CX-397 posted (superseded), CX-553 reversed (reversal) | None |
| 17 | 023, 022 | 023 repeated the amount and status in one model answer. Only one printed posting supports the credit. | review · approval ₹1,430.40 · credited ₹0 · gap withheld | exact · approval ₹1,430.40 · credited ₹1,430.40 · gap ₹0 | CX-397 posted (counted) | None |
| 24 | 034, 035, 040 | 035 repeated the amount in one model answer. Other posting IDs remain separate. | review · approval ₹678.36 · credited ₹0 · gap withheld | gap · approval ₹678.36 · credited ₹264 · gap ₹414.36 | CX-922 posted (counted), CX-497 failed (excluded) | None |
| 26 | 034, 036, 035, 037 | 035 repeated the amount in one model answer. Other posting IDs remain separate. | review · approval ₹678.36 · credited ₹414.36 · gap withheld | exact · approval ₹678.36 · credited ₹678.36 · gap ₹0 | CX-368 pending (superseded), CX-922 posted (counted), CX-368 posted (counted) | None |

The archived assisted reader matched 0/7 of these selected cases. The current assisted replay matches 7/7.

## Approval, clipping and mask controls

Round 2 page 001 has repeated question marks between model fields. The complete approval is visible. Page 004 in each round cuts off the amount at the right edge. Round 1 page 039 hides a posting reference. OCR read letters where the image shows bullets. That packet originally produced an incorrect OCR-only result of exact · approval ₹934.29 · credited ₹934.29 · gap ₹0.

| Packet | Pages | Archived assisted | Current assisted | Current OCR only | Current vision only | Assisted references | Remaining review |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R1 / 01 | 001, 002 | gap · approval ₹780 · credited ₹510 · gap ₹270 | gap · approval ₹780 · credited ₹510 · gap ₹270 | gap · approval ₹780 · credited ₹510 · gap ₹270 | review · approval ₹780 · credited ₹0 · gap withheld | BK-442 posted (counted) | None |
| R1 / 03 | 001, 002, 004 | review · approval ₹780 · credited ₹510 · gap withheld | review · approval ₹780 · credited ₹510 · gap withheld | review · approval ₹780 · credited ₹510 · gap withheld | review · approval ₹780 · credited ₹0 · gap withheld | BK-442 posted (counted), BK-574 posted (review) | Show the complete INR amount, including the right edge and all digits. |
| R1 / 25 | 034, 035, 039 | review · approval ₹934.29 · credited ₹145 · gap withheld | review · approval ₹934.29 · credited ₹145 · gap withheld | review · approval ₹934.29 · credited ₹145 · gap withheld | review · approval ₹934.29 · credited ₹145 · gap withheld | BK-484 posted (counted), Missing ID posted (review) | Check the disputed fields on this row against a clear original. |
| R2 / 01 | 001, 002 | gap · approval ₹855 · credited ₹425 · gap ₹430 | gap · approval ₹855 · credited ₹425 · gap ₹430 | gap · approval ₹855 · credited ₹425 · gap ₹430 | review · approval withheld · credited ₹0 · gap withheld | CX-462 posted (counted) | None |
| R2 / 03 | 001, 002, 004 | review · approval ₹855 · credited ₹425 · gap withheld | review · approval ₹855 · credited ₹425 · gap withheld | review · approval ₹855 · credited ₹425 · gap withheld | review · approval withheld · credited ₹0 · gap withheld | CX-462 posted (counted), CX-274 posted (review) | Show the complete INR amount, including the right edge and all digits. |

- OCR controls achieved 5/5 strict matches and 0 unsupported exact decisions.
- VisionPsy2 only controls achieved 1/5 strict matches and 0 unsupported exact decisions.
- Assisted controls achieved 5/5 strict matches and 0 unsupported exact decisions.

The selected packets reuse 6 distinct Round 1 pages and 16 distinct Round 2 pages. The original scores and files remain unchanged.
