import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { engines, promptVersion } from '../apps/web/src/lens/refund/prompts'
import { reconcile } from '../apps/web/src/lens/refund/reconcile'
import { report, type ReportReading } from '../apps/web/src/lens/refund/report'
import type { RefundEvent } from '../apps/web/src/lens/refund/types'

const approval: RefundEvent = {
  id: 'a-private',
  docId: 'return_10087.png',
  amount: 40000,
  status: 'approved',
  destination: 'bank',
  group: 'RF-09-PRIVATE',
  order: 'O-019284',
  invoice: '',
  payment: '',
  posting: '',
  installment: '',
  reverses: '',
  returnId: 'R-0972',
  date: '2026-12-19',
  issues: [],
  destinationId: 'FAKE-ACCOUNT',
}
const credit: RefundEvent = {
  ...approval,
  id: 'b-private',
  docId: 'bank.png',
  amount: 25000,
  status: 'posted',
  posting: 'CR-348',
}
const pending: RefundEvent = {
  ...credit,
  id: 'c-private',
  amount: 15000,
  status: 'initiated',
  posting: 'CR-349',
}
const statement = [approval, credit, pending]
const version = engines.mobile
const baseline = reconcile(statement)

describe('Default redacted summary', () => {
  test('the standalone report, JSON and follow-up note agree with the current evidence', () => {
    const context: Record<string, ReportReading> = {
      [approval.id]: { reader: 'ocr', version: 'Tesseract 7' },
      [credit.id]: {
        reader: 'assisted',
        version,
        saved: true,
        changed: ['posting', 'amount'],
        confirmed: ['destination'],
        previous: { amount: 25900 },
      },
      [pending.id]: { reader: 'manual', version: 'manual' },
    }
    const data = report(statement, baseline, [credit.id], context)
    const summary = JSON.parse(data.json)
    expect(summary).toMatchObject({
      schema: 'mirage-refund-summary-v1',
      currency: 'INR',
      unit: 'paise',
      note: data.note,
      groups: [
        {
          id: 'Refund 1',
          approvalId: 'Record 1',
          state: 'gap',
          approved: 40000,
          credited: 25000,
          initiated: 15000,
          gap: 15000,
        },
      ],
      rows: [
        {
          id: 'Record 1',
          image: 'Image 1',
          disposition: 'approval',
          reader: 'ocr',
          version: 'Tesseract 7',
          edited: false,
        },
        {
          id: 'Record 2',
          image: 'Image 2',
          disposition: 'counted',
          reader: 'assisted',
          saved: true,
          version,
          prompt: promptVersion,
          edited: true,
          changed: ['amount', 'posting'],
          confirmed: ['destination'],
          previous: { amount: 25900 },
        },
        { id: 'Record 3', image: 'Image 2', disposition: 'pending', reader: 'manual' },
      ],
      questions: [],
    })
    expect(data.note).toMatch(/₹400.*₹250.*₹150.*initiated.*posting references/)
    expect(data.html).toContain(data.note)
    expect(data.html).toContain('Saved model response')
    expect(data.html).toContain('₹259 → ₹250')
    expect(data.html).toContain('Confirmed destination')
    expect(data.html).toContain('₹400 approved − ₹250 net credited = ₹150 unaccounted for')
    expect(data.html).toMatch(/^<!doctype html>/i)
    expect(data.html).toContain("default-src 'none'")
    expect(data.html).toContain('@media print')
    expect(data.html).not.toMatch(
      /<(script|link|iframe|object|img|form|embed|svg)\b|https?:|url\(|@import|data:|javascript:|\s(?:href|src)=/i,
    )
    for (const payload of Object.values(data)) {
      for (const event of statement) {
        for (const id of [
          event.id,
          event.docId,
          event.order,
          event.returnId,
          event.posting,
          event.group,
          event.date,
          event.destinationId,
        ]) {
          if (id) expect(payload).not.toContain(id)
        }
      }
    }
  })

  test('the export recomputes after edits, undo, record removal and case clear', () => {
    const edited = [approval, credit, { ...pending, status: 'posted' as const }]
    const exact = report(edited, baseline, [pending.id], {
      [pending.id]: {
        reader: 'vision',
        version,
        changed: ['status'],
        previous: { status: 'initiated' },
      },
    })
    expect(JSON.parse(exact.json).groups[0]).toMatchObject({
      gap: 0,
      credited: 40000,
      initiated: 0,
    })
    expect(exact.note).not.toContain('₹150')
    expect(exact.html).toContain('initiated → posted')
    const undo = report(statement, reconcile(edited), [])
    expect(JSON.parse(undo.json).groups[0].gap).toBe(15000)
    expect(undo.html).not.toContain('Edited')
    const removed = report([approval], baseline, [credit.id])
    expect(removed.json + removed.html).not.toMatch(/₹250|₹150|editedAmount/)
    const cleared = report([], baseline, [])
    expect(JSON.parse(cleared.json)).toMatchObject({ groups: [], rows: [] })
    expect(cleared.html).not.toContain('₹')
    expect(cleared.note).toMatch(/approval/)
  })

  test('review withholds the comparison and keeps valid subtotals and instructions', () => {
    const cropped = {
      ...pending,
      status: 'posted' as const,
      amount: null,
      issues: ['private issue with amount'],
    }
    const result = report([approval, credit, cropped], baseline, [])
    const summary = JSON.parse(result.json)
    expect(summary.groups[0]).toMatchObject({ state: 'review', credited: 25000, gap: null })
    expect(summary.questions.join(' ')).toMatch(/right edge/)
    expect(result.html).toContain('Comparison withheld')
    expect(result.html).toContain('Evidence to check')
    expect(result.note).toMatch(/₹400.*₹250.*cannot complete/)
    expect(result.html + result.json).not.toMatch(/private issue|₹150|unaccounted for/)
    const clear = { ...pending, id: 'clear-private', status: 'posted' as const }
    const resolved = report(
      [approval, credit, { ...cropped, duplicateOf: clear.id }, clear],
      baseline,
      [],
    )
    expect(JSON.parse(resolved.json).rows[2]).toMatchObject({
      disposition: 'duplicate',
      supportingRecord: 'Record 4',
    })
    expect(resolved.html).toContain('Clearer view in Record 4')
    expect(resolved.html).not.toContain('clear-private')
  })

  test('excess is signed and unrelated credits stay visible with reasons', () => {
    const other = { ...pending, status: 'posted' as const, order: 'O-019285' }
    const data = report([approval, { ...credit, amount: 42500 }, other], baseline, [])
    const summary = JSON.parse(data.json)
    expect(summary.groups[0]).toMatchObject({ gap: -2500, state: 'excess' })
    expect(summary.rows[2]).toMatchObject({
      disposition: 'excluded',
      reason: expect.stringContaining('different order'),
    })
    expect(data.note).toMatch(/exceed.*₹25/)
    expect(data.html).toContain('−₹25 (₹25 excess to review)')
  })

  test('free text, fake result strings, path metadata and untrusted versions never reach either format', () => {
    const attack =
      '</style><script>alert(SECRET)</script><img src="https://t.invalid/SECRET" onerror="SECRET">'
    const poisonedResult = structuredClone(baseline)
    poisonedResult.rows[0].reason = attack
    poisonedResult.questions.push(attack)
    poisonedResult.groups[0].questions = [attack]
    const hostile = {
      ...credit,
      id: attack,
      docId: ['C:', 'SECRET', 'user.jpg'].join('\\'),
      posting: attack,
      payment: 'SECRET',
      issues: [attack],
      questionHistory: [attack],
      raw: attack,
      filename: attack,
      custom: attack,
      error: attack,
    }
    const meta = {
      reader: attack,
      version: attack,
      changed: [attack, 'status', 'destination', 'amount'],
      confirmed: [attack],
      previous: { status: attack, destination: attack, amount: attack, posting: attack },
    } as unknown as ReportReading
    const data = report([approval, hostile], poisonedResult, [attack], { [attack]: meta })
    for (const payload of Object.values(data)) {
      expect(payload).not.toMatch(/SECRET|user\.jpg|t\.invalid|onerror|<script/i)
    }
    const disputed = JSON.parse(data.json).rows.find((row: { edited: boolean }) => row.edited)
    expect(disputed).toMatchObject({
      reader: 'unknown',
      version: 'unspecified',
      confirmed: [],
      previous: { status: 'unknown', destination: 'unknown', amount: null },
    })
  })

  test('opaque reference changes cannot affect the redacted summary', () => {
    const reference = report(statement, baseline, [])
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 90 }), (token) => {
        const aliases = statement.map((e) => ({
          ...e,
          group: token,
          order: token,
          returnId: token,
          destinationId: token,
        }))
        expect(report(aliases, baseline, [])).toEqual(reference)
      }),
      { seed: 325 },
    )
  })
})
