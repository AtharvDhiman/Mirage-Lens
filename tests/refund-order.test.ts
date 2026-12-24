import { describe, expect, test } from 'vitest'
import { reconcile } from '../apps/web/src/lens/refund/reconcile'
import { report } from '../apps/web/src/lens/refund/report'
import type { RefundEvent } from '../apps/web/src/lens/refund/types'

const approval: RefundEvent = {
  id: 'approval',
  docId: 'merchant',
  status: 'approved',
  destination: 'bank',
  group: 'REF-01915',
  order: 'BUY-080',
  amount: 18431,
  issues: [],
  returnId: '',
  payment: '',
  posting: '',
  invoice: '',
  installment: '',
  reverses: '',
  date: '',
}
const other: RefundEvent = {
  ...approval,
  id: 'other',
  docId: 'bank',
  order: 'BUY-80',
  status: 'posted',
  posting: 'CR-555',
}
const own: RefundEvent = {
  ...other,
  id: 'own',
  order: approval.order,
  posting: 'CR-666',
}

describe('Same refund ID on conflicting orders', () => {
  test.each([1, 12500, 18431, 18432])(
    'a conflicting order neither clears nor asserts a shortfall for %i paise',
    (amount) => {
      const events = [approval, { ...other, amount }]
      const result = reconcile(events)
      expect(reconcile([...events].reverse())).toEqual(result)
      expect(result.groups).toMatchObject([
        { state: 'review', approved: 18431, gap: null, credited: 0 },
      ])
      expect(result.rows[1]).toMatchObject({
        disposition: 'review',
        groupId: approval.id,
        reason: expect.stringContaining('different order'),
      })
      const out = report(events, reconcile([approval, own]), [])
      expect(JSON.parse(out.json).groups[0]).toMatchObject({
        state: 'review',
        gap: null,
        credited: 0,
      })
      expect(out.html).toContain('Comparison withheld')
      expect(out.note).toContain('order ID')
      expect(out.note + out.json + out.html).not.toMatch(
        /BUY-80|BUY-080|REF-01915|CR-555|unaccounted for/,
      )
    },
  )

  test('a confirmed same-order credit makes the other order excludable and removal restores the hold', () => {
    for (const amount of [1, 18431, 19371]) {
      const events = [approval, { ...own, amount }]
      const result = reconcile([other, ...events])
      expect(result.groups).toEqual(reconcile(events).groups)
      expect(result.rows.find((r) => r.id === other.id)?.disposition).toBe('excluded')
      expect(reconcile([approval, other]).groups[0].gap).toBeNull()
    }
  })

  test('an orderless posting or pending transfer cannot resolve conflicting order evidence', () => {
    const incomplete = { ...own, order: '' }
    expect(reconcile([approval, incomplete, other]).groups[0]).toMatchObject({
      state: 'review',
      credited: 0,
      gap: null,
    })
    expect(reconcile([approval, { ...own, status: 'pending' }, other]).groups[0]).toMatchObject({
      state: 'review',
      initiated: 18431,
      credited: 0,
      gap: null,
    })
  })

  test('two separate explicit approvals can support the same refund ID on distinct orders', () => {
    const second = { ...approval, id: 'second', order: other.order }
    expect(reconcile([approval, second, own, other]).groups.map((g) => g.state)).toEqual([
      'exact',
      'exact',
    ])
    const third = { ...other, order: 'BUY-8' }
    expect(reconcile([approval, second, own, third]).groups.map((g) => g.state)).toEqual([
      'exact',
      'review',
    ])
  })

  test('two orders cannot be summed to clear an approval missing the order ID', () => {
    const missing = { ...approval, order: '' }
    const events = [missing, { ...own, amount: 15000 }, { ...other, amount: 3431 }]
    const result = reconcile(events)
    expect(result.groups[0]).toMatchObject({ state: 'review', gap: null, credited: 0 })
    expect(result.questions[0]).toContain('Several orders')
    expect(report(events, result, []).note).toContain('order ID')
    expect(reconcile([missing, own]).groups[0].state).toBe('exact')
  })

  test('a second, unlinked approval cannot hide a conflicting order on the first', () => {
    const extra = { ...approval, id: 'second', order: '', group: '', payment: 'PAY-01' }
    const result = reconcile([approval, extra, other])
    expect(result.groups.map((g) => g.state)).toEqual(['review', 'review'])
    expect(result.groups[0].questions).toMatchObject([expect.stringContaining('different order')])
    expect(result.rows.find((row) => row.id === other.id)?.groupId).toBe('')
  })

  test('an approval matching the second order alone cannot absorb the disputed refund ID', () => {
    const incomplete = { ...approval, id: 'second', order: other.order, group: '' }
    for (const row of [other, { ...other, manualGroup: incomplete.id }]) {
      const result = reconcile([approval, incomplete, row])
      expect(result.groups).toHaveLength(2)
      for (const group of result.groups) {
        expect(group).toMatchObject({ state: 'review', credited: 0, gap: null })
      }
      expect(result.rows.find((r) => r.id === row.id)).toMatchObject({
        disposition: 'review',
        groupId: '',
      })
    }
  })

  test('a stale duplicate link cannot conceal a contradictory order', () => {
    const result = reconcile([approval, { ...other, duplicateOf: 'no-longer-present' }])
    expect(result.groups[0]).toMatchObject({ state: 'review', credited: 0, gap: null })
    expect(result.rows[1]).toMatchObject({
      disposition: 'review',
      groupId: approval.id,
      reason: expect.stringContaining('clearer image'),
    })
  })

  test('a disputed posting makes another refund-only match insufficient', () => {
    const disputed = { ...other, issues: ['Conflicting references'] }
    const insufficient = { ...own, order: '' }
    const result = reconcile([approval, disputed, insufficient])
    expect(result.groups[0]).toMatchObject({ state: 'review', credited: 0, gap: null })
    expect(result.rows.filter((r) => r.disposition === 'review')).toHaveLength(2)
  })

  test('a fully reversed same-order posting cannot dismiss a conflicting order', () => {
    const reversal: RefundEvent = {
      ...own,
      id: 'reversal',
      status: 'reversed',
      posting: 'RV-777',
      reverses: own.posting,
    }
    const result = reconcile([approval, own, reversal, other])
    expect(result.groups[0]).toMatchObject({ state: 'review', credited: 0, gap: null })
    expect(result.rows.find((r) => r.id === other.id)?.disposition).toBe('review')
    expect(result.rows.find((r) => r.id === own.id)?.disposition).toBe('superseded')
  })

  test('unrelated references and non-credit evidence do not create an order conflict', () => {
    for (const row of [
      { ...other, group: 'REF-01916' },
      { ...other, group: '' },
      ...(['cancelled', 'failed', 'debit', 'unrelated', 'cashback'] as const).map((status) => ({
        ...other,
        status,
      })),
    ]) {
      expect(reconcile([approval, row]).groups).toEqual(reconcile([approval]).groups)
    }
  })

  test('a reused posting or forced association must keep its stronger blocking reason', () => {
    const repeated = reconcile([approval, own, { ...other, posting: own.posting }])
    expect(repeated.groups[0].questions[0]).toContain('repeated posting')
    const forced = reconcile([approval, { ...other, manualGroup: approval.id }])
    expect(forced.groups[0].questions[0]).toContain('manual association')
  })
})
