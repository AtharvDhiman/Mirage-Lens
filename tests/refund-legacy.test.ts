import { describe, expect, it } from 'vitest'
import { audit } from '../apps/web/src/lens/audit'
import { reportHTML, verdict } from '../apps/web/src/lens/investigation'
import { reconcile } from '../apps/web/src/lens/pair'
import { checkResponse, reviewCase } from '../apps/web/src/lens/safety'
import cent from '../tools/vision/investigate/fieldtest/cent.json'

function read(raw: string, peer = '', reviewed = false, edits = {}, clipped = false) {
  return reviewCase(raw, peer, edits, undefined, { text: peer || raw, lines: [] }, reviewed, clipped)
}

describe('Legacy receipt breakdowns', () => {
  it.each(['Postage', 'Packaging', 'Shipping'])('counts %s in any summary order', (charge) => {
    const part = charge + ' $2.00'
    for (const total of ['$10.00', '$12.00']) {
      const expected = total === '$12.00' ? 'match' : 'different'
      const a = 'Subtotal $10.00'
      const b = 'Total ' + total
      for (const [first, second] of [[a, b], [b, a]]) {
        for (const index of [0, 1, 2]) {
          const items = [first, second]
          items.splice(index, 0, part)
          const raw = ['RECEIPT', ...items, 'FICTIONAL EXAMPLE'].join('\n')
          const { result } = read(raw)
          expect(verdict(result).tone, raw).toBe(expected)
          expect(result.fields.find((f) => f.label === charge)).toMatchObject({
            line: index + 1,
            value: '$2.00',
          })
          expect(result.checks[0].detail).toContain('$10.00 + $2.00 = $12.00')
        }
      }
    }
  })

  it('keeps distinct charges, wrapped amounts and repeated fees separate', () => {
    const raw = 'Total ₹107.50\nPostage charges\n₹3.50\nSubtotal ₹100.00\nPacking fee ₹4.00'
    expect(verdict(read(raw).result).tone).toBe('match')
    expect(verdict(read(raw + '\nPackaging ₹4.00').result).tone).toBe('unknown')
    expect(verdict(read(raw + '\nTotal fees ₹7.50').result).tone).toBe('unknown')
  })

  it.each([
    'Additional tip [hidden]',
    'Additional tip\n[blurred]',
    'Postage ???',
    'Packaging ₹1.XX',
    'Unknown levy [covered]',
    'Other $2.00',
    'Other\n$3.00',
    'Handling ▉',
    'Extras 2',
  ])('withholds an unexplained or incomplete charge on either reader for %s', (unclear) => {
    const raw = 'Subtotal $10.00\nTotal $10.00'
    for (const text of [raw + '\n' + unclear, unclear + '\n' + raw]) {
      expect(verdict(audit(text)).tone).toBe('unknown')
      for (const [a, b] of [[raw, text], [text, raw]]) {
        const r = read(a, b, true)
        expect(r.canConfirm).toBe(false)
        expect(r.hold).toBe(true)
        expect(verdict(r.result).tone).toBe('unknown')
      }
    }
  })
})

describe('Legacy reader disagreement', () => {
  const transfer = 'TRANSFER\nAmount $50.00\nFee $2.00\nTotal debited $52.00'
  it.each(['$2.0', '$2.1', '$2.XX', '[blurred]', '$2.?', '$2.', 'clipped', 'XX.00', '$X.00'])(
    'requires a specific fee correction for %s in either reader order',
    (partial) => {
      const damaged = transfer.replace('$2.00', partial)
      for (const [raw, peer] of [[transfer, damaged], [damaged, transfer]]) {
        const r = read(raw, peer, true)
        expect(r.canConfirm).toBe(false)
        expect(r.required).toContain('fee')
        expect(r.hold).toBe(true)
        expect(verdict(r.result).tone).toBe('unknown')
        expect(checkResponse('$2.00', r.result, r.hold)).toContain('Incomplete evidence')
        expect(reconcile(audit(transfer), r.result, true).unknown).toBe(true)
        const report = reportHTML({
          ...r, raw, peer, scan: r.ocr, source: 'Test', notes: [], include: false,
          lines: [], example: false, edited: {},
        })
        expect(report).toContain('Cannot verify Fee')
        expect(report).not.toContain('Figures agree')
        for (const edits of [{ fee: '' }, { fee: '$2.?' }, { total: '$52.00' }])
          expect(verdict(read(raw, peer, true, edits).result).tone).toBe('unknown')
        const corrected = read(raw, peer, true, { fee: '$2.01' })
        expect(verdict(corrected.result).tone).toBe('different')
        expect(corrected.rows).toEqual(r.rows)
      }
    },
  )

  it('keeps a clipped edge unresolved even when readers happen to agree', () => {
    const r = read(transfer, transfer, true, {}, true)
    expect(r.canConfirm).toBe(false)
    expect(verdict(r.result).tone).toBe('unknown')
  })

  it('allows visual review of a distinct final digit on otherwise agreed labels only', () => {
    for (const [full, short] of [
      [cent.browser.raw, cent.ocr.raw],
      [transfer.replace('$2.00', '$2.05'), transfer.replace('$2.00', '$2.0')],
    ]) {
      const pending = read(full, short)
      expect(pending.canConfirm).toBe(true)
      expect(verdict(pending.result).tone).toBe('unknown')
      expect(verdict(read(full, short, true).result).tone).toBe('different')
      expect(verdict(read(short, full, true).result).tone).toBe('unknown')
      expect(verdict(read(full, short.replace(/Total .+/, 'Total $4.00'), true).result).tone)
        .toBe('unknown')
    }
  })
})
