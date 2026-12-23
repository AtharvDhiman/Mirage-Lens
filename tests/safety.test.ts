import { describe, it, expect } from 'vitest'
import desktop from '../tools/vision/investigate/benchmark/desktop.json'
import ocr from '../tools/vision/investigate/benchmark/ocr.json'
import scores from '../tools/vision/investigate/benchmark/results.json'
import { audit, difference } from '../apps/web/src/lens/audit'
import { verdict, reportHTML } from '../apps/web/src/lens/investigation'
import { reviewCase, checkResponse, layoutSuggestion } from '../apps/web/src/lens/safety'
import { reconcile, pairReport } from '../apps/web/src/lens/pair'
const receipt = 'STORE RECEIPT\nSubtotal $10.00\nTax $1.00\nTotal $11.00'
const tip = receipt + '\nTip $3.00'
const read = (raw: string, peer: string, approved = false, edits = {}) =>
  reviewCase(raw, peer, edits, undefined, { text: raw, lines: [] }, approved)
const transfer = 'Transfer\nAmount $50.00\nFee $3.00\nTotal debited $53.00'
describe('Obscured fields stay unresolved across readers', () => {
  const guessed =
    'Return 3.00%\nOpen price $200.00\nClose price $206.00\nShares 4\nTrading fee $0.04\nNet profit $23.96'
  const clipped =
    'Return Open price $200.00\n3.00% Close price $206.\nShares 4\nTrading fee $0.04\nNet profit $23.96'
  it('blocks case 099 even after overall approval and through exports, questions and pairs', () => {
    expect(verdict(audit(guessed)).tone).toBe('match')
    const r = read(guessed, clipped, true)
    expect(r.required).toEqual(['exit'])
    expect(r.original.fields.find((f) => f.key === 'exit')?.value).toBe('$206.00')
    expect(r.result.fields.find((f) => f.key === 'exit')?.value).toBe('')
    expect(r.canConfirm).toBe(false)
    expect(r.hold).toBe(true)
    expect(verdict(r.result).tone).toBe('unknown')
    expect(checkResponse('$206.00', r.result, r.hold)).toContain('Incomplete evidence')
    expect(reconcile(audit(guessed), r.result, true).unknown).toBe(true)
    const report = reportHTML({
      ...r,
      scan: r.ocr,
      raw: guessed,
      peer: clipped,
      source: 'Test',
      include: false,
      edited: {},
      notes: [],
      example: false,
      lines: [],
    })
    expect(report).toContain('Needs review')
    expect(report).toContain('Cannot verify Exit price')
    expect(report).not.toContain('Figures agree')
    for (const exit of ['', '$206.', 'EUR 206.00', '$206.?']) {
      expect(verdict(read(guessed, clipped, true, { exit }).result).tone).toBe('unknown')
    }
    const repaired = read(guessed, clipped, true, { exit: '$207.00' })
    expect(verdict(repaired.result).tone).toBe('different')
    expect(verdict(read(guessed, clipped, true, { profit: '$23.96' }).result).tone).toBe('unknown')
  })
  it.each(['$11.', '$11…', '$1?', 'hidden', '***', '□', 'unreadable', '\n$11.'])(
    'holds %s on either side',
    (value) => {
      const unclear = receipt.replace('$11.00', value)
      for (const [a, b] of [
        [receipt, unclear],
        [unclear, receipt],
      ]) {
        const r = read(a, b, true)
        expect(r.required).toContain('total')
        expect(verdict(r.result).tone).toBe('unknown')
      }
    },
  )
  it('requires re-entry when the discount alone lost its currency', () => {
    const raw = receipt + '\nCoupon -83.75'
    expect(read(raw, '', true).required).toEqual(['discount'])
    expect(verdict(read(raw, '', true, { discount: '-3.75' }).result).tone).toBe('unknown')
    expect(verdict(read(raw, '', true, { discount: '-$3.75' }).result).tone).toBe('different')
  })
  it('uses complete agreement as independent support for a labeled inline row only', () => {
    const inline = 'Subtotal: $10.00, Tax: $1.00, Total: $11.00'
    expect(read(inline, receipt).corroborated).toBe(true)
    expect(read(inline, receipt).hold).toBe(false)
    expect(read(inline, inline).hold).toBe(true)
    expect(read(inline, receipt.replace('$11.00', '$10.00')).hold).toBe(true)
    expect(read(inline, receipt.replace('Tax $1.00', 'Tax $1.0')).hold).toBe(true)
  })
})
describe('Reader disputes', () => {
  it.each([
    [receipt, tip],
    [tip, receipt],
  ])('preserves missing optional charges in both directions', (a, b) => {
    const r = read(a, b)
    expect(r.hold).toBe(true)
    expect(r.differences.map((f) => f.key)).toEqual(['tip'])
    expect(r.result.fields.find((f) => f.key === 'tip')).toBeTruthy()
    expect(verdict(r.result).title).toBe('Needs review')
    const html = reportHTML({
      ...r,
      scan: r.ocr,
      raw: a,
      peer: b,
      source: 'test',
      include: false,
      edited: {},
      notes: [],
      example: false,
      lines: [],
    })
    expect(html).toContain('Needs review')
    expect(html).toContain('Tip · Unresolved')
    expect(html).toContain('$3.00')
    expect(html).not.toContain('STORE RECEIPT')
  })
  it('makes a correction traceable and never overwrites the original', () => {
    const r = read(receipt, tip, true, { tip: '$3.00' })
    expect(verdict(r.result).title).toBe('Figures differ')
    expect(r.rows.find((f) => f.key === 'tip')?.value).toBe('')
  })
  it('does not bless invented digits from a cropped amount', () => {
    const r = read(receipt, receipt.replace('$11.00', '$1?'))
    expect(r.hold).toBe(true)
    expect(checkResponse('$11.00', r.result, r.hold)).toContain('Incomplete evidence')
  })
  it('flags missing independent OCR and weak evidence', () => {
    expect(
      reviewCase(receipt, '', {}, undefined, { text: '', lines: [] }, false, false, true).hold,
    ).toBe(true)
    expect(
      reviewCase(receipt, '', {}, undefined, { text: receipt, lines: [] }, false, true).hold,
    ).toBe(true)
    expect(checkResponse('$55.00', audit(receipt), false)).toContain('outside')
  })
  it('does not import fields from a different document type as verified', () => {
    expect(read(receipt, transfer).hold).toBe(true)
    expect(read(receipt, receipt).hold).toBe(false)
  })
})
describe('Side by side', () => {
  it.each([
    ['$0.01', '$0.03', '+$0.02'],
    ['USD 2.00', '$0.01', '−$1.99'],
    ['$2.00', '€3.00', undefined],
    ['$2.00', '3', undefined],
    ['$2?', '$3', undefined],
    ['1.00000001', '1.00000002', '+0.00000001'],
  ])('uses exact units for %s and %s', (a, b, expected) =>
    expect(difference('fee', a!, b!)).toBe(expected),
  )
  it('compares only confirmed records of like type', () => {
    const a = audit(transfer),
      b = audit(transfer.replace('$3.00', '$5.00').replace('$53.00', '$55.00'))
    expect(reconcile(a, b, false).title).toMatch(/Confirm/)
    expect(reconcile(a, b, true).title).toBe('2 figures differ')
    expect(reconcile(a, a, true).title).toBe('Compared figures agree')
    expect(reconcile(a, audit(receipt), true).blocked).toBe(true)
    expect(reconcile(a, audit(transfer.replace('$53.00', '$5?')), true).title).toBe(
      'Incomplete comparison',
    )
  })
  it('holds conflicting references and redacts sensitive details and changes from the file', () => {
    const info = (ref: string) => {
      const result = audit(transfer + '\nReference ' + ref + '\nSender PrivateMerchant')
      return { result, source: 'OCR', original: result, edits: {}, example: false }
    }
    const a = info('AB109'),
      b = info('X7123')
    expect(reconcile(a.result, b.result, true).blocked).toBe(true)
    const file = pairReport(a, b, true)
    expect(file).toContain('reviewer: No')
    expect(file).not.toMatch(/AB109|X7123|PrivateMerchant/)
  })
})
describe('Reviewer-assisted layout recovery', () => {
  it.each([
    ['Tax invoice\nSubtotal $10.00\nTax $1.25\nTotal $11.25', 'tax', '$1.25'],
    ['TRANSFER\n$47.00\nAmount\n$2.50\nFee\n$49.50\nTotal debited', 'amount', '$47.00'],
    [
      'Delivery bill\nSubtotal $80.00\nShipping $3.00\nHandling fee $1.50\nTotal $84.50',
      'shipping',
      '$3.00',
    ],
  ])('suggests visible fields for %s only on demand', (raw, key, value) => {
    const unedited = audit(raw)
    const suggestion = layoutSuggestion(raw, unedited)
    expect(suggestion?.edits[key]).toBe(value)
    expect(verdict(unedited).title).toBe('Needs review')
    expect(verdict(audit(raw, suggestion!.edits)).title).toBe('Figures agree')
  })
  it('never guesses a masked digit or removes an actual repeated fee', () => {
    for (const raw of [
      'Tax invoice\nSubtotal $90.00\nTax $1?\nTotal $91.00',
      'TRANSFER\nAmount $5\nFee $2\nFee $7\nTotal debited $14',
    ])
      expect(layoutSuggestion(raw, audit(raw))).toBeUndefined()
  })
})

describe('Editable comparisons', () => {
  it('keeps a cleared B-only charge visible for repair', () => {
    const a = audit(receipt),
      b = audit(tip, { tip: '' })
    const review = reconcile(a, b, false)
    expect(review.rows.find((r) => r.key === 'tip')).toMatchObject({ value: '', second: '' })
    expect(review.unknown).toBe(true)
  })
  it('withholds changes until the reviewer confirms compatible records', () => {
    const original = audit(transfer)
    const a = { source: 'OCR', original, result: original, edits: {}, example: false }
    const edits = { fee: '$5.00', total: '$55.00' }
    const b = { ...a, result: audit(transfer, edits), edits }
    expect(reconcile(a.result, b.result, false).rows.every((r) => r.delta === undefined)).toBe(true)
    expect(pairReport(a, b, false)).not.toMatch(/\+\$2\.00|edited from/)
    expect(pairReport(a, b, true)).toContain('+$2.00')
    expect(pairReport(a, b, true)).toContain('edited from $3.00')
  })
})

describe('Provisional layout readings', () => {
  const columns = 'RECEIPT\nTotal Discount\n$20.50 $1.25\nSubtotal Tax\n$20.00 $1.75'
  const reversed = 'TRANSFER\n€53.30\nAmount\n€0.60\nFee\n€53.90\nTotal debited'
  it.each([
    [columns, 'match', 'total', '$20.50', 2],
    [columns.replace('$20.50', '$21.50'), 'different', 'tax', '$1.75', 4],
    [reversed, 'match', 'fee', '€0.60', 3],
    [
      'Delivery invoice\nSubtotal £12\nShipping £3\nHandling £1\nTotal £13',
      'different',
      'shipping',
      '£3',
      2,
    ],
    ['TRANSFER\nTotal debited Fee\n$53.50 $3.00\nAmount\n$50.00', 'different', 'fee', '$3.00', 2],
    [
      'TRANSFER Transfer amount ₹5,000\nSAMPLE Service fee ₹4\nTotal debit ₹5,004',
      'match',
      'amount',
      '₹5,000',
      0,
    ],
    [
      'Trade details\nEntry price Quantity\n$20 2\nSide Exit price\nLONG $22\nReturn Profit\n+10% +$4',
      'match',
      'return',
      '+10%',
      6,
    ],
  ] as const)(
    'reviews label and value rows without altering source lines for %s',
    (raw, outcome, key, value, line) => {
      const report = read(raw, '')
      expect(report.hold).toBe(true)
      expect(verdict(report.result).tone).toBe('unknown')
      expect(report.ocr.fields.find((f) => f.key === key)).toMatchObject({ value, line })
      expect(verdict(read(raw, '', true).result).tone).toBe(outcome)
      expect(verdict(audit(raw)).tone).toBe('unknown')
    },
  )
  it('retains disagreement from the unprojected transcript and respects edits', () => {
    const peer = 'Receipt\nTotal $20.50\nDiscount $1.25\nSubtotal $20.00\nTax $1.75'
    const report = read(columns, peer)
    expect(report.differences.length).toBeGreaterThan(0)
    expect(report.hold).toBe(true)
    expect(read(peer, columns).hold).toBe(true)
    expect(verdict(read(columns, peer, true, { total: '$25.10' }).result).tone).toBe('different')
    expect(verdict(read(columns, peer, true, { discount: '' }).result).tone).toBe('unknown')
    expect(verdict(read(columns, peer).result).tone).toBe('unknown')
  })
  it('does not repair cropped, incomplete, repeated, or incompatible amounts', () => {
    for (const raw of [
      columns.replace('$1.25', '$1.?'),
      columns.replace('$1.25', '€1.25'),
      columns.replace('Subtotal Tax', 'Subtotal Discount'),
      columns.replace('$1.25', '$1.25 $1.00'),
      columns.replace('$1.25', ''),
      reversed.replace('Amount\n', ''),
      reversed.replace('Fee\n', 'Fee\n€4\nFee\n'),
      'Delivery bill\nSubtotal $10\nShipping $1\nShipping $2\nTotal $13',
    ]) {
      expect(verdict(read(raw, '', true).result).tone).toBe('unknown')
    }
    expect(
      verdict(
        reviewCase(columns, '', {}, undefined, { text: columns, lines: [] }, true, true).result,
      ).tone,
    ).toBe('unknown')
  })
})

// Post hoc regression, not new inference or observed user approvals. Reuse
// only the raw text. The frozen expectations enter after running the parser.
it.each([
  ['desktop', desktop.results, ['09', '12', '16']],
  ['ocr', ocr.results, ['04', '09', '18', '28']],
] as const)(
  'holds every new %s layout until simulated confirmation',
  (reader, records, recovered) => {
    const changed: string[] = []
    for (const id of Object.keys(records) as (keyof typeof records)[]) {
      const text = records[id].raw
      const pending = read(text, '')
      const reviewed = read(text, '', true)
      const prior = scores[reader].detail[id]
      // The historical raw calculator accepted these two negative values.
      // The reviewer now requires the omitted currency to be entered as seen.
      if (reader === 'desktop' && (id === '06' || id === '29')) {
        const key = id === '06' ? 'discount' : 'profit'
        expect(pending.required).toEqual([key])
        expect(verdict(pending.result).tone).toBe('unknown')
        expect(verdict(reviewed.result).tone).toBe('unknown')
        const edit = { [key]: id === '06' ? '-$8.50' : '-$20.00' }
        expect(verdict(read(text, '', true, edit).result).tone).toBe(prior.expected)
        continue
      }
      expect(verdict(pending.result).tone).toBe(prior.observed)
      const actual = verdict(reviewed.result).tone
      if (actual !== prior.observed) {
        expect(pending.hold).toBe(true)
        expect(actual).toBe(prior.expected)
        changed.push(id)
      }
    }
    expect(changed.sort()).toEqual(recovered)
  },
)

describe('Mixed monetary precision', () => {
  it('holds a coincidentally balanced debit when a digit may have been lost', () => {
    const raw =
      'TRANSFER\nTransfer amount $312.84\nTransfer fee $3.95\nTax on fee $0.7\nTotal charged $317.49'
    expect(verdict(audit(raw)).tone).toBe('match')
    const result = read(raw, '')
    expect(result.warnings.join(' ')).toContain('Tax has one decimal digit')
    expect(verdict(result.result).tone).toBe('unknown')
    expect(result.result.fields.find((f) => f.key === 'tax')?.value).toBe('$0.7')
    expect(verdict(read(raw, raw).result).tone).toBe('unknown')
    expect(verdict(read(raw, raw, true).result).tone).toBe('unknown')
    expect(read(raw, '').issues).toBe(false)
    expect(verdict(read(raw, '', true, { fee: '$3' }).result).tone).toBe('unknown')
    expect(verdict(read(raw, '', false, { tax: '$0.71' }).result).tone).toBe('different')
  })
  it('also reviews a short total and allows explicitly checked mixed precision', () => {
    const raw = 'RECEIPT\nSubtotal EUR 20.15\nTax EUR 1.05\nTotal EUR 21.2'
    expect(verdict(read(raw, '', true).result).tone).toBe('unknown')
    expect(verdict(read(raw, '', false, { total: 'EUR 21.2' }).result).tone).toBe('match')
  })
  it('does not flag consistent tenths, fractional share counts or percentage precision', () => {
    expect(read('TRANSFER\nAmount $32.5\nFee $1.5\nTotal $34.0', '').hold).toBe(false)
    expect(
      read('TRADE\nEntry $20.00\nExit $21.00\nQty 2.5\nProfit $2.50\nReturn 5.0%', '').hold,
    ).toBe(false)
  })
})

describe('Reading staggered panels and grids', () => {
  it.each([
    [
      'Receipt\nHorizon Subtotal £80.25\nBakery\nSales tax £2.25\nTotal £82.50',
      'subtotal',
      '£80.25',
      1,
      'match',
    ],
    [
      'Transfer\nWillow Amount sent ₹530\nFinance\nService fee ₹1\nTotal debited ₹530',
      'amount',
      '₹530',
      1,
      'different',
    ],
    [
      'Receipt\nItems total VAT\n€80.00 €6.40\nDiscount Grand total\n€2.00 €84.40\nTHANK YOU FOR VISITING',
      'total',
      '€84.40',
      4,
      'match',
    ],
    ['Transfer\nAmount Fee\n£250 £5\nTotal paid\n£257\nCustomer copy', 'fee', '£5', 2, 'different'],
    [
      'Receipt\nGrand total Subtotal €24.00\n€25.50 Tax €1.50\nCustomer copy',
      'total',
      '€25.50',
      2,
      'match',
    ],
    [
      'Transfer\nTotal debited Amount $35.00\n$37.10 Fee $2.00\nGST $0.09',
      'amount',
      '$35.00',
      1,
      'different',
    ],
    [
      'Trade\nReturn Entry price $100\n5.00% Exit price $105\nUnits 2\nNet profit $10',
      'return',
      '5.00%',
      2,
      'match',
    ],
  ] as const)(
    'requires verification and preserves the source of %s',
    (text, key, value, line, tone) => {
      const initial = read(text, '')
      expect(initial.hold).toBe(true)
      expect(verdict(initial.result).tone).toBe('unknown')
      expect(initial.ocr.fields.find((f) => f.key === key)).toMatchObject({ value, line })
      expect(verdict(read(text, '', true).result).tone).toBe(tone)
    },
  )
  it('declines unsafe projections even when generic review is confirmed', () => {
    for (const text of [
      'Transfer\nPrevious Amount $310.00\nBank\nFee $2.00\nTotal paid $312.00',
      'Receipt\nVilla Subtotal $42.10\nMarket\nVAT $3.45\nTotal $45.',
      'Trade\nVilla Entry price $20.00\nBrokers\nExit price 1\nUnits 3\nNet profit $3.00\nReturn 5.00%',
      'Receipt\nTotal Subtotal $42.30\n$47.35 Tax $2.05\nTax $3.00',
      'Transfer\nAmount Fee\n£250 £5\nTotal debit\n£255\nTax missing',
      'Transfer\nTotal debited Amount €530.00\n$534.00 Fee $4.00',
      'Trade\nReturn Entry price $40\n4.0% Exit price $41.\nUnits 3\nNet profit $3.00',
    ])
      expect(verdict(read(text, '', true).result).tone, text).toBe('unknown')
  })
})

describe('Single-line mobile model output', () => {
  const line =
    'Transfer amount: $312.84, Transfer fee: $3.95, Tax on fee: $0.71, Total charged: $317.49 activity details: DEMO ONLY'
  const scan =
    'TRANSFER\nTransfer amount $312.84\nTransfer fee $3.95\nTax on fee $0.7\nTotal charged $317.49'
  it('shows the actual disputed tax and holds the one-cent difference until visual review', () => {
    const pending = read(line, scan)
    expect(pending.hold).toBe(true)
    expect(pending.differences.map((row) => row.key)).toEqual(['tax'])
    expect(pending.rows.find((row) => row.key === 'tax')).toMatchObject({
      value: '$0.71',
      second: '$0.7',
      line: 0,
    })
    expect(verdict(pending.result).tone).toBe('unknown')
    expect(verdict(read(line, scan, true).result).tone).toBe('different')
    expect(read(line, scan, true).result.checks[0].detail).toContain('$0.01')
    expect(verdict(read(scan, line, true).result).tone).toBe('unknown')
    expect(verdict(read(line, scan, true, { tax: '' }).result).tone).toBe('unknown')
  })
  it('keeps the separators in grouped values and accepts only explicitly labeled charges', () => {
    const raw = 'Subtotal: $1,112.00, Sales tax: $1.50, Total: $1,113.50'
    expect(verdict(read(raw, '').result).tone).toBe('unknown')
    expect(verdict(read(raw, '', true).result).tone).toBe('match')
  })
  it.each([
    line.replace('0.71', '0.7'),
    line.replace('0.71', '0.7?'),
    line.replace('$0.71', '€0.71'),
    line.replace('Tax on fee:', 'Fee:'),
    line.replace('Tax on fee:', 'Mystery:'),
    line + ' $0.01',
    line.replace('DEMO ONLY', 'Refund pending'),
  ])('rejects partial or unclear financial information in %s', (invalid) => {
    expect(verdict(read(invalid, scan, true).result).tone).toBe('unknown')
  })
})
