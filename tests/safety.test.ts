import { describe, it, expect } from 'vitest'
import { audit, difference } from '../apps/web/src/lens/audit'
import { verdict, reportHTML } from '../apps/web/src/lens/investigation'
import { reviewCase, checkResponse, layoutSuggestion } from '../apps/web/src/lens/safety'
import { reconcile, pairReport } from '../apps/web/src/lens/pair'
const receipt = 'STORE RECEIPT\nSubtotal $10.00\nTax $1.00\nTotal $11.00'
const tip = receipt + '\nTip $3.00'
const read = (raw: string, peer: string, approved = false, edits = {}) =>
  reviewCase(raw, peer, edits, undefined, { text: raw, lines: [] }, approved)
const transfer = 'Transfer\nAmount $50.00\nFee $3.00\nTotal debited $53.00'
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
