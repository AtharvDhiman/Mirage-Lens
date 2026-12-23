import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { formatMoney, parseMoney } from '../apps/web/src/lens/refund/money'
import { reconcile } from '../apps/web/src/lens/refund/reconcile'
import { caseSchema, type EventStatus, type RefundEvent } from '../apps/web/src/lens/refund/types'

function event(
  id: string,
  status: EventStatus,
  amount: number | null,
  extra: Partial<RefundEvent> = {},
): RefundEvent {
  return {
    id,
    docId: 'doc-' + id,
    status,
    amount,
    destination: 'bank',
    order: 'ORD-01',
    group: 'RF-001',
    installment: '',
    payment: '',
    invoice: '',
    returnId: '',
    posting: '',
    reverses: '',
    date: '',
    issues: [],
    ...extra,
  }
}

const purchase = event('order', 'order', 150000, {
  invoice: '001',
  group: '',
  destination: 'unknown',
})
const payment = event('paid', 'payment', 150000, { group: '', payment: 'PAY-01' })
const approval = event('approval', 'approved', 40000)
const credit = event('credit', 'posted', 25000, { posting: 'TX-001', installment: 'L-1' })
const started = event('started', 'initiated', 15000, { installment: 'L-2' })
const last = event('last', 'posted', 15000, { posting: 'TX-002', installment: 'L-2' })
const reversal = event('reverse', 'reversed', 15000, { posting: 'REV-01', reverses: 'TX-002' })
const batch = [
  purchase,
  payment,
  { ...approval, destination: 'original' as const, payment: 'PAY-01' },
  credit,
  started,
]
const check = (...events: RefundEvent[]) => reconcile(events).groups[0]
const row = (id: string, ...events: RefundEvent[]) =>
  reconcile(events).rows.find((e) => e.id === id)!

describe('INR fields', () => {
  test.each([
    ['₹400', 40000],
    ['Rs. 1,23,456.78', 12345678],
    ['123,456.78 INR', 12345678],
    ['+INR 150.00', 15000],
    ['inr −0.01', -1],
    ['Rs 0.00', 0],
    ['₹\u00a012.09', 1209],
    ['(₹ 2.30)', -230],
    ['150 rupees', 15000],
    ['₹90,071,992,547,409.91', Number.MAX_SAFE_INTEGER],
  ] as const)('reads %s as integer paise', (text, value) => {
    expect(parseMoney(text)).toBe(value)
  })

  test.each([
    '',
    '150.00',
    'INR',
    '₹12,34.50',
    '₹123,45,678',
    '₹1,23,456,789',
    '₹4,00',
    '₹4.0',
    '₹4.',
    '₹1.000',
    '₹1..00',
    '₹.40',
    '₹1?',
    '₹1…',
    '₹12.4x',
    '₹4OO',
    '₹I5O',
    '₹l50',
    '₹ 4 00',
    '₹1e2',
    '₹-+5',
    '-₹-5',
    '(-₹5)',
    '₹+1%',
    'USD 5',
    '$5 INR',
    'INR 5 EUR',
    '₹5\nINR 7',
    'INR\n8',
    '₹90,071,992,547,409.92',
    '₹' + '9'.repeat(1_000),
  ])('refuses ambiguity in %s', (text) => expect(parseMoney(text)).toBeNull())

  test('formats lakh grouping, the signed gap and exact paise without floating-point rounding', () => {
    expect(formatMoney(12345678)).toBe('₹1,23,456.78')
    expect(formatMoney(-2500)).toBe('−₹25')
    expect(formatMoney(1)).toBe('₹0.01')
    expect(formatMoney(0)).toBe('₹0')
    expect(formatMoney(Number.NaN)).toBe('Unknown')
    fc.assert(
      fc.property(
        fc.integer({ min: Number.MIN_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER }),
        (value) => {
          expect(parseMoney(formatMoney(value))).toBe(value)
        },
      ),
      { seed: 712, numRuns: 500 },
    )
  })
})

describe('Refund Investigator acceptance', () => {
  test('only the explicitly posted part counts, even with a resized copy', () => {
    const events = [...batch, { ...credit, id: 'resized', docId: 'other-pixels' }]
    const result = reconcile(events)
    expect(result.groups[0]).toMatchObject({
      approved: 40000,
      credited: 25000,
      initiated: 15000,
      gap: 15000,
      state: 'gap',
    })
    expect(row('started', ...events)).toMatchObject({
      disposition: 'pending',
      reason: expect.stringMatching(/posted credit/),
    })
    expect(row('resized', ...events)).toMatchObject({
      disposition: 'duplicate',
      reason: expect.stringMatching(/posting ID/),
    })
    expect(result.questions).toEqual([])
    expect(result.rows.filter((r) => r.disposition === 'context')).toHaveLength(2)
  })

  test('a new posting for the initiated installment closes the exact gap once', () => {
    const events = [...batch, last]
    expect(check(...events)).toMatchObject({
      state: 'exact',
      gap: 0,
      initiated: 0,
      credited: 40000,
    })
    expect(row('started', ...events).disposition).toBe('superseded')
    expect(reconcile(events).rows.filter((r) => r.disposition === 'counted')).toHaveLength(2)
    const pending = { ...last, status: 'pending' as const }
    expect(check(approval, credit, pending).gap).toBe(15000)
    expect(check(approval, credit, pending, { ...last, id: 'replacement' }).gap).toBe(0)
  })

  test('two equal installments need distinct posting IDs, including leading zeros', () => {
    const left = event('x', 'posted', 20000, { posting: '0001' })
    const right = event('y', 'posted', 20000, { posting: '001' })
    expect(check(approval, left, right)).toMatchObject({ credited: 40000, state: 'exact' })
    expect(check(approval, left, { ...right, posting: '0001' })).toMatchObject({
      credited: 20000,
      gap: 20000,
    })
    expect(check(approval, left, { ...right, posting: '' })).toMatchObject({
      credited: 20000,
      state: 'review',
      gap: null,
    })
  })

  test('changing just the order ID or destination excludes a visually identical amount', () => {
    const other = { ...last, order: 'ORD-1' }
    expect(check(...batch, other)).toMatchObject({ credited: 25000, initiated: 15000, gap: 15000 })
    expect(row('last', ...batch, other).reason).toMatch(/different order/)
    const voucher = { ...last, destination: 'voucher' as const }
    expect(check(approval, credit, voucher)).toMatchObject({ credited: 25000, gap: 15000 })
    expect(row('last', approval, credit, voucher).reason).toMatch(/Destination mismatch/)
  })

  test('excess stays negative and a single paise remains visible', () => {
    expect(check(approval, { ...credit, amount: 42500 })).toMatchObject({
      gap: -2500,
      state: 'excess',
    })
    expect(check(approval, { ...credit, amount: 39999 })).toMatchObject({ gap: 1, state: 'gap' })
  })

  test('a linked full reversal removes exactly one credit, even across overlapping statements', () => {
    const events = [...batch, last, reversal, { ...reversal, id: 'reverse-copy' }]
    expect(check(...events)).toMatchObject({
      state: 'gap',
      credited: 25000,
      initiated: 0,
      gap: 15000,
    })
    expect(row(last.id, ...events).disposition).toBe('superseded')
    expect(row(reversal.id, ...events).disposition).toBe('reversal')
    expect(row('reverse-copy', ...events).disposition).toBe('duplicate')
    expect(
      check(approval, last, { ...reversal, amount: -15000, order: '', group: '' }).credited,
    ).toBe(0)
  })

  test.each([
    { amount: null },
    { amount: 5000 },
    { reverses: '' },
    { reverses: 'TX-2' },
    { currency: 'USD' },
    { issues: ['blurred'] },
    { date: '2026-11-27' },
  ])('withholds for an uncertain reversal %j', (changes) => {
    expect(
      check(approval, credit, { ...last, date: '2026-12-01' }, { ...reversal, ...changes }),
    ).toMatchObject({ state: 'review', gap: null })
  })

  test('a purchase, a paid receipt, estimates and cashback never imply approval', () => {
    const result = reconcile([
      purchase,
      payment,
      event('offer', 'estimate', 40000),
      event('promo', 'cashback', 40000),
    ])
    expect(result.groups).toEqual([])
    expect(result.questions.join(' ')).toMatch(/approval/)
  })

  test('a correction, its undo and source removal recompute from only the current evidence', () => {
    const initial = [...batch, { ...last, amount: 15100 }]
    const before = reconcile(initial)
    expect(before.groups[0].gap).toBeNull()
    expect(check(...batch, last).gap).toBe(0)
    expect(reconcile(initial)).toEqual(before)
    expect(check(...batch)).toMatchObject({ gap: 15000, initiated: 15000 })
    expect(reconcile([]).rows).toEqual([])
  })
})

describe('Reference and status safeguards', () => {
  test.each([
    { amount: null },
    { amount: -1 },
    { amount: 5.5 },
    { amount: Number.POSITIVE_INFINITY },
    { issues: ['edge clipped'] },
    { currency: 'USD' },
    { destination: 'unknown' as const },
    { status: 'unknown' as const },
    { posting: '' },
  ])('an unresolved row cannot clear the result even after manual association %j', (changes) => {
    const disputed = { ...last, ...changes, manualGroup: approval.id }
    expect(check(approval, credit, disputed)).toMatchObject({
      credited: 25000,
      gap: null,
      state: 'review',
    })
    expect(row(last.id, approval, credit, disputed).disposition).toBe('review')
  })

  test('cropped approval and unsafe aggregate totals do not produce arithmetic', () => {
    expect(check({ ...approval, amount: null }, credit)).toMatchObject({
      approved: null,
      gap: null,
      state: 'review',
    })
    expect(check({ ...approval, destination: 'unknown' }, credit).gap).toBeNull()
    expect(check(approval, { ...credit, amount: Number.MAX_SAFE_INTEGER }, last).gap).toBeNull()
  })

  test('a verified clearer view requires the same posting ID and no contradictory facts', () => {
    const clipped = { ...last, id: 'clip', amount: null, issues: ['right edge'] }
    const verified = { ...clipped, duplicateOf: last.id }
    expect(check(approval, credit, last, clipped).gap).toBeNull()
    expect(check(approval, credit, last, verified).gap).toBe(0)
    expect(row(verified.id, approval, credit, last, verified).disposition).toBe('duplicate')
    for (const change of [
      { posting: '' },
      { posting: 'TX-2' },
      { amount: 100 },
      { order: 'OTHER' },
    ]) {
      expect(check(approval, credit, last, { ...verified, ...change }).gap).toBeNull()
    }
    expect(check(approval, credit, verified).gap).toBeNull()
    const open = { ...started, posting: last.posting }
    const withPending = [...batch.slice(0, -1), open, last]
    expect(check(...withPending, clipped).gap).toBeNull()
    expect(check(...withPending, verified)).toMatchObject({ gap: 0, initiated: 0, credited: 40000 })
    expect(row(open.id, ...withPending, verified).disposition).toBe('superseded')
    expect(check(...withPending, { ...verified, issues: ['Conflicting labels'] }).gap).toBeNull()
  })

  test('an invoice, payment and order may bridge labels without mixing namespaces', () => {
    const byInvoice = { ...approval, order: '', group: '', invoice: '001' }
    const byPayment = { ...credit, order: '', group: '', payment: 'PAY-01' }
    expect(check(byInvoice, byPayment, purchase, payment).gap).toBe(15000)
    expect(check(byInvoice, byPayment, payment).gap).toBeNull()
    expect(check(byInvoice, { ...byPayment, payment: '001' }).gap).toBeNull()
    expect(check(byInvoice, { ...byPayment, payment: '001', manualGroup: byInvoice.id }).gap).toBe(
      15000,
    )
    expect(check(approval, { ...credit, order: 'ORD-1', manualGroup: approval.id }).gap).toBeNull()
    expect(check(approval, { ...credit, manualGroup: 'stale' }).gap).toBeNull()
  })

  test('original payment method needs evidence of its bank destination', () => {
    const original = { ...approval, destination: 'original' as const }
    expect(check(original, credit).state).toBe('review')
    expect(check(original, payment, credit).gap).toBe(15000)
    expect(check(original, { ...payment, issues: ['unreadable'] }, credit).gap).toBeNull()
    expect(check(original, payment, { ...payment, id: 'resized' }, credit).gap).toBe(15000)
  })

  test('multiple approvals on one order stay separate, and order alone is ambiguous', () => {
    const second = { ...approval, id: 'second', group: 'RF-01', amount: 15000 }
    const ambiguous = { ...last, group: '' }
    const linked = { ...ambiguous, manualGroup: second.id }
    const result = reconcile([approval, second, credit, { ...last, group: second.group }])
    expect(result.groups.map((g) => g.gap)).toEqual([15000, 0])
    expect(reconcile([approval, second, credit, ambiguous]).groups.map((g) => g.gap)).toEqual([
      null,
      null,
    ])
    expect(reconcile([approval, second, credit, linked]).groups.map((g) => g.gap)).toEqual([
      15000, 0,
    ])
    expect(row(last.id, approval, second, credit, linked).reason).toMatch(/reviewer/)
  })

  test('the same refund group cannot establish two contradictory approvals or amounts', () => {
    const copy = { ...approval, id: 'other' }
    expect(reconcile([approval, copy, credit]).groups).toHaveLength(1)
    expect(check(approval, { ...copy, amount: 25000 }, credit)).toMatchObject({
      approved: null,
      gap: null,
    })
    expect(check({ ...approval, payment: 'P-01' }, { ...credit, payment: 'P-02' }).gap).toBeNull()
    expect(check(approval, { ...copy, group: '' }).gap).toBeNull()
    expect(check(approval, { ...copy, destination: 'unknown' }).gap).toBeNull()
    expect(check(approval, { ...credit, order: 'O-2', issues: ['conflicting IDs'] }).gap).toBeNull()
  })

  test('unidentified pending entries, reused reversal IDs and contradictory postings need review', () => {
    const a = { ...started, installment: '' }
    expect(check(approval, a, { ...a, id: 'second' }).gap).toBeNull()
    expect(
      check(approval, credit, last, reversal, {
        ...reversal,
        id: 'copy',
        amount: credit.amount,
        reverses: credit.posting,
      }).gap,
    ).toBeNull()
    expect(check(approval, credit, last, { ...reversal, order: 'ORD-02' }).gap).toBeNull()
    expect(check(approval, credit, last, { ...last, id: 'repeat', order: 'other' }).gap).toBeNull()
  })

  test.each(['failed', 'cancelled', 'debit', 'cashback', 'estimate', 'unrelated'] as const)(
    '%s contributes no credit',
    (status) => {
      const e = { ...last, status }
      expect(check(approval, credit, e)).toMatchObject({ credited: 25000, gap: 15000 })
      expect(row(e.id, approval, credit, e).disposition).toBe('excluded')
    },
  )

  test('status contradictions, collisions and implausible chronology require review', () => {
    for (const change of [
      { amount: 15001 },
      { status: 'failed' as const },
      { status: 'debit' as const },
      { installment: 'L-3' },
      { posting: 'TX-other' },
      { status: 'pending' as const, date: '2026-12-22' },
    ]) {
      const duplicate = { ...last, id: 'd', ...change }
      expect(check(approval, credit, { ...last, date: '2026-12-21' }, duplicate)).toMatchObject({
        gap: null,
        state: 'review',
        credited: 25000,
      })
    }
    expect(
      check(approval, last, reversal, { ...reversal, id: 'second', posting: 'REV-02' }).gap,
    ).toBeNull()
  })
})

describe('Reconciliation invariants', () => {
  test('permutations and repeated evidence preserve every decision and never mutate inputs', () => {
    const inputs = [
      ...batch,
      last,
      reversal,
      { ...credit, id: 'resize' },
      event('hold', 'posted', null),
    ]
    const original = structuredClone(inputs)
    const expected = reconcile(inputs)
    fc.assert(
      fc.property(fc.shuffledSubarray(inputs, { minLength: inputs.length }), (events) => {
        expect(reconcile(events)).toEqual(expected)
        expect(reconcile([...events, ...events])).toEqual(expected)
      }),
      { seed: 5101 },
    )
    expect(inputs).toEqual(original)
  })

  test('distinct postings conserve exact paise across copies, sign and JSON serialization', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 1000000 }), { minLength: 1, maxLength: 18 }),
        (values) => {
          const records = values.map((amount, i) =>
            event(String(i), 'posted', amount, { posting: 'PX-' + i }),
          )
          const expected = values.reduce((a, b) => a + b, 0)
          const events = [
            approval,
            ...records,
            ...records.map((e) => ({ ...e, id: 'copy-' + e.id })),
          ]
          const parsed = caseSchema.parse(
            JSON.parse(JSON.stringify({ schema: 'mirage-refund-v1', events })),
          )
          const result = reconcile(parsed.events)
          expect(result.groups[0]).toMatchObject({ credited: expected, gap: 40000 - expected })
          expect(result.rows.filter((r) => r.disposition === 'counted')).toHaveLength(values.length)
          expect(JSON.parse(JSON.stringify(result))).toEqual(result)
        },
      ),
      { seed: 297 },
    )
  })
})
