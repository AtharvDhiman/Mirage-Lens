import fc from 'fast-check'
import { describe, expect, test, vi } from 'vitest'
import { reconcile } from '../apps/web/src/lens/refund/reconcile'
import { report } from '../apps/web/src/lens/refund/report'
import type { RefundEvent } from '../apps/web/src/lens/refund/types'

// Browser code resolves a URL when the OCR module loads. Nothing is downloaded.
vi.stubGlobal('document', { baseURI: 'http://localhost/' })
const { extractReading } = await import('../apps/web/src/lens/refund/currency')
vi.unstubAllGlobals()

function read(id: string, body: string, destination = 'Bank', second = '') {
  const raw = ['Order ID: A-11', 'Refund ID: R-12', 'Destination: ' + destination, body].join('\n')
  const lines = raw.split('\n').map((text, i) => ({
    text,
    confidence: 97,
    box: { x: 0.05, y: 0.06 + i * 0.1, width: 0.9, height: 0.065 },
  }))
  return extractReading(id, {
    raw,
    lines,
    version: 'test',
    source: second ? 'assisted' : 'ocr',
    vision: second ? raw + '\n' + second : undefined,
  }).map((row) => row.event)
}

const paid = 'Amount: INR 400.00\nStatus: Credited'
function evidence(text: string, approvalDest?: string, creditDest?: string, second?: string) {
  const a = read('a', 'Status: Approved\nAmount: INR 400.00\nDate: 2026-12-17', approvalDest)
  const b = read('b', 'Posting ID: CR-140\n' + text, creditDest, second)
  expect(a).toHaveLength(1)
  expect(b.length).toBeGreaterThan(0)
  return [...a, ...b]
}

function verify(events: RefundEvent[], outcome: 'hold' | 'unpaid' | 'gap' | 'exact') {
  const result = reconcile(events)
  expect(result.groups).toHaveLength(1)
  const [group] = result.groups
  const actual = outcome === 'exact'
  const state = outcome === 'hold' ? 'review' : outcome === 'unpaid' ? group.state : outcome
  if (outcome === 'unpaid') expect(['gap', 'review']).toContain(state)
  const expected = {
    approved: 40000,
    credited: actual ? 40000 : 0,
    state,
    gap: state === 'review' ? null : actual ? 0 : 40000,
  }
  expect(group).toMatchObject(expected)
  const counted = result.rows.filter((r) => r.disposition === 'counted')
  expect(counted.map((r) => events.find((e) => e.id === r.id)?.posting)).toEqual(
    actual ? ['CR-140'] : [],
  )
  expect(result.rows.every((r) => !!r.reason.trim())).toBe(true)
  if (state === 'review') expect(group.questions.length).toBeGreaterThan(0)
  const { json, html, note } = report(events, result, [])
  const summary = JSON.parse(json)
  expect(summary.groups[0]).toMatchObject(expected)
  expect(summary.rows.map((r: { disposition: string }) => r.disposition)).toEqual(
    result.rows.map((r) => r.disposition),
  )
  expect(summary.note).toBe(note)
  expect(html).toContain(note)
  expect(html).toContain(summary.groups[0].calculation)
  expect([json, html, note].join('\n')).not.toMatch(/CR-140|R-12|A-11/)
}

describe('Refund transcript regression probe', () => {
  const unsafe: [string, string, string?, string?, string?][] = [
    ['promise', 'INR 400.00 will be credited in 5 days'],
    ['future', 'INR 400.00 to be credited'],
    ['conditional', 'INR 400.00 should be credited by Friday'],
    ['wrapped', 'INR 400.00 will be\ncredited\nin 5 days'],
    ['question', 'INR 400.00 credited?'],
    ['pre-approval posting', paid + '\nDate: 2026-11-10'],
    ['invalid date', paid + '\nDate: 2026-99-99'],
    ['impossible date', paid + '\nDate: 2026-11-31'],
    ['instrument conflict', paid, 'UPI', 'Credit Card'],
    ['reader conflict', paid, 'Bank', 'Bank', 'Status: Pending'],
  ]
  for (const [name, ...args] of unsafe) {
    test(name, () => {
      verify(evidence(...args), /date|pre-approval|conflict/.test(name) ? 'hold' : 'unpaid')
    })
  }
  test('explicit pending', () => verify(evidence('Amount: INR 400.00\nStatus: Pending'), 'gap'))
  test('genuine matching bank credit', () => verify(evidence(paid + '\nDate: 2026-12-18'), 'exact'))
})

const approval: RefundEvent = {
  id: 'a',
  docId: 'd1',
  order: 'A-11',
  group: 'R-12',
  invoice: '',
  payment: '',
  returnId: '',
  posting: '',
  installment: '',
  reverses: '',
  amount: 40000,
  status: 'approved',
  destination: 'bank',
  date: '2026-12-17',
  dateKind: 'approval',
  issues: [],
}
const credit: RefundEvent = {
  ...approval,
  id: 'b',
  docId: 'd2',
  posting: 'CR-140',
  date: '',
  dateKind: 'posting',
  status: 'posted',
}
const payment: RefundEvent = {
  ...approval,
  id: 'p',
  group: '',
  docId: 'purchase',
  payment: 'PAY-001',
  amount: 92000,
  status: 'payment',
  date: '2026-12-03',
  dateKind: 'event',
  instrument: 'upi',
}
const reversal: RefundEvent = {
  ...credit,
  id: 'rev',
  posting: 'RV-001',
  reverses: 'CR-140',
  status: 'reversed',
  dateKind: 'reversal',
}
const original: RefundEvent = { ...approval, destination: 'original' }
const upi: RefundEvent = { ...credit, instrument: 'upi' }

describe('Comparable event dates', () => {
  test.each([
    ['2024-02-29', '2024-02-29', 'exact'],
    ['29 February 2024', 'March 1, 2024', 'exact'],
    ['2000-02-29', '2000-03-01', 'exact'],
    ['2026-12-18', '18/12/2026', 'exact'],
    ['2026-12-18', '12/19/2026', 'exact'],
    ['2026-12-18', '2026-12-17', 'hold'],
    ['2026-10-01', '11/12/2026', 'hold'],
    ['1900-02-29', '1900-03-01', 'hold'],
    ['2026-02-29', '', 'hold'],
    ['', '2026-11-31', 'hold'],
    ['', '', 'exact'],
  ] as const)('approval %s and posting %s → %s', (a, b, outcome) => {
    verify(
      [
        { ...approval, date: a },
        { ...credit, date: b, manualGroup: approval.id },
      ],
      outcome,
    )
  })
  test.each(['statement', 'promise', 'order'] as const)(
    'ignores the %s date when checking the posting',
    (dateKind) => {
      verify([approval, { ...credit, date: '2026-01-01', dateKind }], 'exact')
    },
  )
  test('overlapping evidence cannot hide an invalid chronology on the same posting', () => {
    const dated = { ...credit, date: '2026-12-12', id: 'other' }
    verify([approval, credit, dated], 'hold')
    verify([approval, credit, { ...dated, duplicateOf: credit.id }], 'hold')
    const copy = { ...approval, id: 'second', date: '2026-12-18' }
    expect(reconcile([approval, copy, credit]).groups[0]).toMatchObject({
      credited: 0,
      state: 'review',
      gap: null,
    })
    const missing = { ...approval, date: '' }
    verify([missing, copy, { ...credit, date: '2026-12-17' }], 'hold')
  })
  test('a missing credit date cannot make a reversal earlier than approval plausible', () => {
    const bad = { ...reversal, date: '2026-12-16' }
    expect(reconcile([approval, credit, bad]).groups[0]).toMatchObject({
      state: 'review',
      gap: null,
    })
    const valid = { ...reversal, date: approval.date }
    verify([approval, credit, valid, { ...valid, id: 'second' }], 'gap')
  })
})

describe('Payment instrument and typed references', () => {
  test('an original payment requires one corroborated method, even on both sides', () => {
    verify([original, payment, upi], 'exact')
    verify([original, { ...credit, destination: 'original' }], 'hold')
    verify([original, payment, { ...credit, instrument: 'credit-card' }], 'hold')
    verify([original, payment, { ...payment, id: 'copy' }, upi], 'exact')
    verify([original, payment, { ...payment, id: 'copy', instrument: 'credit-card' }, upi], 'hold')
    verify([original, payment, { ...payment, id: 'copy', payment: 'PAY-01' }, upi], 'hold')
    verify([original, payment, { ...payment, id: 'copy', date: '2026-12-99' }, upi], 'hold')
  })
  test('masked hints cannot be guessed, used as identity or leaked in reports', () => {
    const a: RefundEvent = { ...approval, instrument: 'credit-card', instrumentHint: '0091' }
    const c: RefundEvent = { ...credit, instrument: 'credit-card', instrumentHint: '0091' }
    verify([a, c], 'exact')
    verify([a, { ...c, group: '', order: '' }], 'hold')
    verify([a, { ...c, instrument: 'debit-card' }], 'hold')
    verify([a, { ...c, instrumentHint: '0191', manualGroup: a.id }], 'hold')
    verify([a, c, { ...c, id: 'copy', instrumentHint: '0191' }], 'hold')
    const output = report([a, c], reconcile([a, c]), [])
    expect([output.note, output.html, output.json].join('\n')).not.toContain('0091')
  })
  test('identical masked IDs across views are never a valid connection or posting', () => {
    for (const hidden of ['XXX-123', '****123', '123…', 'A-•23', 'CR-?00']) {
      verify([approval, { ...credit, posting: hidden, manualGroup: approval.id }], 'hold')
      expect(
        reconcile([
          { ...approval, group: hidden, order: '' },
          { ...credit, group: hidden, order: '' },
        ]).groups[0],
      ).toMatchObject({ credited: 0, state: 'review', gap: null })
    }
  })
  test('distinct IDs stay in their respective namespaces and leading zeros matter', () => {
    const a = { ...approval, order: '001', group: '' }
    verify([a, { ...credit, order: '', group: '001' }], 'hold')
    verify([a, { ...credit, order: '01', group: '' }], 'gap')
    verify([a, { ...credit, order: '001', group: '' }], 'exact')
  })
  test('a reversal cannot reuse a posting or name a different instrument', () => {
    for (const change of [
      { posting: upi.posting },
      { amount: 1 },
      { instrument: 'credit-card' as const },
    ]) {
      expect(reconcile([approval, upi, { ...reversal, ...change }]).groups[0]).toMatchObject({
        state: 'review',
        gap: null,
      })
    }
  })
  test('different status documents cannot turn a cancelled posting into a credit', () => {
    const stopped: RefundEvent = { ...credit, status: 'cancelled', id: 'stopped' }
    verify([approval, credit, stopped], 'hold')
    verify([approval, credit, { ...stopped, posting: 'CR-141' }], 'exact')
  })
})

describe('Generated refund evidence', () => {
  test('promise fragments, qualifiers, case and wraps never post a credit', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          'will be',
          'to be',
          'expected to be',
          'should be',
          'not yet',
          'if',
          'may be',
          'might be',
          'would be',
          'could be',
        ),
        fc.constantFrom('', 'refund ', 'your refund ', 'the amount '),
        fc.constantFrom(' ', '  ', '\n', ' \n '),
        fc.boolean(),
        fc.boolean(),
        (qualifier, insertion, separator, upper, extra) => {
          const clause = (
            insertion +
            qualifier +
            ' credited' +
            (extra ? ' in 5 days' : '')
          ).replaceAll(' ', separator)
          const events = evidence('INR 400.00 ' + (upper ? clause.toUpperCase() : clause))
          const result = reconcile(events)
          expect(result.groups).toHaveLength(1)
          expect(result.groups[0]).toMatchObject({
            approved: 40000,
            credited: 0,
            state: expect.stringMatching(/^(gap|review)$/),
          })
          expect(result.rows.filter((r) => r.disposition === 'counted')).toHaveLength(0)
        },
      ),
      { seed: 421, numRuns: 150 },
    )
  })
  test('resized copies, unrelated uploads and permutations conserve a signed excess down to a paise', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000 }),
        fc.shuffledSubarray([0, 1, 2, 3], { minLength: 4 }),
        (extra, order) => {
          const c = { ...credit, amount: 40000 + extra }
          const events = [
            approval,
            c,
            { ...c, id: 'copy' },
            { ...c, id: 'other', order: 'O-111', group: 'RF-022', posting: 'OTHER' },
          ]
          const result = reconcile(order.map((i) => events[i]))
          expect(result.groups).toEqual(reconcile([approval, c]).groups)
          expect(result.groups[0]).toMatchObject({ state: 'excess', gap: -extra })
          expect(result.rows.filter((r) => r.disposition === 'counted')).toHaveLength(1)
        },
      ),
      { seed: 723 },
    )
  })
})

describe('Ambiguous links and evidence retained by a clearer copy', () => {
  test('masked suffixes cannot select a refund among multiple approvals for one order', () => {
    const a = { ...approval, instrumentHint: '0012' }
    const b = { ...approval, id: 'second', group: 'R-13', instrumentHint: '0345' }
    const seen = { ...credit, group: '', instrumentHint: '0012' }
    expect(reconcile([a, b, seen]).groups.map((g) => [g.state, g.credited])).toEqual([
      ['review', 0],
      ['review', 0],
    ])
    expect(reconcile([a, b, { ...seen, group: 'R-12' }]).groups.map((g) => g.state)).toEqual([
      'exact',
      'gap',
    ])
  })

  test('a clearer view cannot discard a known conflicting instrument', () => {
    const a: RefundEvent = { ...approval, instrument: 'credit-card' }
    const copy = { ...upi, id: 'copy', duplicateOf: credit.id }
    verify([a, credit, copy], 'hold')
  })

  test('a conflicting cancellation with a reused posting ID requires review', () => {
    const cancelled: RefundEvent = { ...credit, id: 'stop', status: 'cancelled', order: 'OTHER' }
    verify([approval, credit, cancelled], 'hold')
  })

  test('an undated payment cannot hide two competing payment dates', () => {
    verify(
      [
        original,
        upi,
        { ...payment, id: 'a1', date: '' },
        payment,
        { ...payment, id: 'z', date: '2026-12-04' },
      ],
      'hold',
    )
  })

  test('generated hidden posting IDs never identify a credit after a manual association', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('XX', '***', '••', '…', '?'),
        fc.integer({ min: 0, max: 9999 }),
        (mask, suffix) => {
          const hidden = {
            ...credit,
            posting: 'Id-' + mask + String(suffix).padStart(4, '0'),
            manualGroup: approval.id,
          }
          const result = reconcile([approval, hidden])
          expect(result.groups[0]).toMatchObject({ state: 'review', gap: null, credited: 0 })
          expect(result.rows.map((r) => r.disposition)).toEqual(['approval', 'review'])
        },
      ),
      { seed: 482 },
    )
  })
})
