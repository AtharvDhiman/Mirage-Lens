import { describe, expect, it } from 'vitest'
import { audit, completeLayoutUnits, reviewLayout } from '../apps/web/src/lens/audit'
import { verdict } from '../apps/web/src/lens/investigation'
import { reviewCase } from '../apps/web/src/lens/safety'
import ocr from '../tools/vision/investigate/fieldtest/ocr.json'

// Unedited responses from the 490M CPU run in a mobile browser profile.
// Replays only, with no OCR confidence data or new model inference.
const phone = {
  '001':
    'Receipt: Hearth Market  \nSubtotal: $17.83, Sales tax: $0.89, Gratuity: $2.75, Discount: -1.25, Grand total: $20.22, ACTIVITY DETAILS: DEMO ONLY',
  '017':
    'Transfer amount: $312.84, Transfer fee: $3.95, Tax on fee: $0.71, Total charged: $317.49 activity details: DEMO ONLY',
  '034':
    'Total paid: $51.45, Items total: $48.52, VAT: $3.88, Surcharge: $1.55, Activity details: DEMO ONLY',
  '038':
    'Amount sent: $667.95 decimal, Fee: $0.00 decimal, Total debited: None activity details: DEMO ONLY',
  '080':
    'Reed Payments  \nAmount sent: EUR 1,378.17, 1.09, Service fee, $1.09, 0.20, 1,379.46,  decimal, GST,  %',
  '085':
    'Receipt: Brook Market Sub-total $95.95 Tax $8.64 Surcharge $1.55 Coupon -$2.50 Amount due $105.14 Activity Details DEMO ONLY',
  '103':
    'Receipt Items total $112.69  \nSales tax $6.76  \nDelivery fee $4.99  \nGrand total $124.44  \nActivity details activity only DEMO ONLY',
}

function replay(id: keyof typeof phone, reviewed = false, edits = {}) {
  const peer = ocr.results[id].raw
  return reviewCase(phone[id], peer, edits, undefined, { text: peer, lines: [] }, reviewed)
}

describe('Mobile reader layout regressions', () => {
  it.each([
    ['034', '$48.52', '$53.95', '$51.45', '−$2.50'],
    ['085', '$95.95', '$103.64', '$105.14', '+$1.50'],
  ] as const)(
    'keeps explicit labels and an independent, agreeing OCR reading for %s',
    (id, base, expected, total, delta) => {
      const raw = phone[id]
      expect(verdict(audit(raw)).tone).toBe('unknown')
      const reading = replay(id)
      expect(reading.differences).toEqual([])
      expect(reading.corroborated).toBe(true)
      expect(reading.result.kind).toBe('receipt')
      expect(reading.rows.find((f) => f.key === 'subtotal')).toMatchObject({
        value: base,
        second: base,
        line: 0,
      })
      expect(reading.rows.find((f) => f.key === 'total')).toMatchObject({
        value: total,
        second: total,
        line: 0,
      })
      expect(reading.result.checks[0].detail).toContain(expected)
      expect(reading.result.checks[0].detail).toContain(delta)
      expect(verdict(reading.result).tone).toBe('different')
      const alone = reviewCase(raw, '', {}, undefined, { text: '', lines: [] }, false)
      expect(verdict(alone.result).tone).toBe('unknown')
    },
  )

  it('keeps the unitless 001 discount in the source and requires the complete figure', () => {
    const reading = replay('001', true)
    expect(reading.required).toEqual(['discount'])
    expect(reading.rows.find((f) => f.key === 'discount')).toMatchObject({
      value: '-1.25',
      second: '-$1.25',
      line: 1,
      diff: 'Unresolved',
    })
    expect(reading.result.fields.find((f) => f.key === 'discount')?.value).toBe('')
    expect(reading.rows.find((f) => f.key === 'tip')).toMatchObject({ value: '$2.75', line: 1 })
    expect(verdict(reading.result).tone).toBe('unknown')
    for (const discount of ['', '-1.25', '-€1.25', '-$1.2?']) {
      expect(verdict(replay('001', true, { discount }).result).tone).toBe('unknown')
    }
    const edited = replay('001', true, { discount: '-$1.25' })
    expect(verdict(edited.result).tone).toBe('match')
    expect(edited.rows).toEqual(reading.rows)
    expect(completeLayoutUnits(edited.result)).toBe(true)
    expect(
      completeLayoutUnits(replay('001', true, { discount: '−EUR 1.25' }).result, 'discount'),
    ).toBe(false)
  })

  it('shows the precise 017 tax dispute and keeps the 103 source rows', () => {
    const transfer = replay('017')
    expect(transfer.differences).toMatchObject([{ key: 'tax', value: '$0.71', second: '$0.7' }])
    expect(verdict(transfer.result).tone).toBe('unknown')
    const receipt = replay('103')
    expect(receipt.original.fields.find((f) => f.key === 'subtotal')).toMatchObject({
      value: '$112.69',
      line: 0,
    })
    expect(receipt.original.fields.find((f) => f.key === 'shipping')).toMatchObject({
      value: '$4.99',
      line: 2,
    })
    expect(verdict(receipt.result).tone).toBe('unknown')
    expect(verdict(replay('103', true).result).tone).toBe('match')
  })

  it.each(['038', '080'] as const)('does not reconstruct an incomplete or unlabeled %s', (id) => {
    expect(reviewLayout(phone[id])).toBeUndefined()
    expect(verdict(replay(id, true).result).tone).toBe('unknown')
  })
})

describe('Additional English receipt and transfer formats', () => {
  it.each([
    ['Invoice: Pine Bakery Items total £1,120.00 VAT £12.00 Amount due £1,132.00', 'match'],
    ['Total debit: INR 1,23,467.89,Principal: ₹1,23,456.78,Service fee: ₹11.11', 'match'],
    ['Subtotal 80.00 EUR; Sales tax €4.00; Grand total 81.00 EUR', 'different'],
    [
      'Receipt: Spring Books\nTotal paid: $30.00, Items total: USD 31.25\nDiscount: ($1.25)',
      'match',
    ],
    [
      'Transfer: Alder Bank Amount sent CAD 12.50 Fee CAD 0.50 Total charged CAD 13.01 Status: Success',
      'different',
    ],
  ] as const)('recognizes explicit amounts in %s', (raw, expected) => {
    const layout = reviewLayout(raw)
    expect(layout).toBeDefined()
    const projected = audit(layout!.text)
    expect(verdict(projected).tone).toBe(expected)
    for (const { line, value } of projected.fields) {
      if (value) expect(raw.split('\n')[layout!.source[line]]).toContain(value)
    }
  })

  it.each([
    'Receipt: Old Subtotal $6.00 VAT $1.00 Total $7.00',
    'Receipt Items total $6.00\nVAT $1.00\nTotal $7.00\nAmount due $7.00',
    'Total $7.00, Subtotal $6.00, VAT $1.00, Tax $1.00',
    'Subtotal $6.00, Tax $1.00, Total $7.00, Amount due $7.00',
    'Subtotal $6.00, Tax €1.00, Total $7.00',
    'Subtotal $6.00, Tax 1.00, Total $7.00',
    'Subtotal $6.00, Tax $1.0, Total $7.00',
    'Subtotal $6.00, Tax $1., Total $7.00',
    'Subtotal $6.00, Tax $1.00, Total $7.0?',
    'Subtotal $6.00, 1.00, Total $7.00',
    'Subtotal $6.00, Tax $1.00, Total $7.00 Refund $1.00',
    'Subtotal $6.00 Duty $1.00 Tax $1.00 Total $7.00',
    'Subtotal $6.00, Tax $1.00, Total $7.00 Note: tax included',
    'Amount $6.00, Subtotal $6.00, Fee $1.00, Total $7.00',
  ])('declines ambiguous input %s', (raw) => {
    expect(reviewLayout(raw)).toBeUndefined()
  })
})
