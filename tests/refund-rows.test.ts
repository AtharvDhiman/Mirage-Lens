import { readFileSync } from 'node:fs'
import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { extract } from '../apps/web/src/lens/refund/parse'
import { reconcile } from '../apps/web/src/lens/refund/reconcile'
import type { Input, Row } from '../apps/web/src/lens/refund/types'

const read = (raw: string, opts: Partial<Input> = {}) =>
  extract('statement', { source: 'ocr', raw, version: 'test', ...opts })
const prefix = 'Order ID: Z-002\nRefund ID: RG-003\nDestination: Bank\n'
const posting = prefix + 'Posting ID: C-001\n'
const paid = posting + 'Amount: INR 400.00\nStatus: Credited'
const approval = extract('decision', {
  raw: prefix + 'Status: Approved\nAmount: INR 400.00',
  source: 'ocr',
  version: 'test',
})[0].event
const decide = (rows: Row[]) => reconcile([approval, ...rows.map((r) => r.event)]).groups[0]
const visual = (identity: string, kind: 'status' | 'posting' | 'direction', raw: string) => ({
  identity,
  kind,
  raw,
  version: 'test',
  prompt: 'read',
  region: { x: 0, y: 0, width: 1, height: 1 },
  cached: false,
  elapsedMs: 2,
})
describe('The whole transaction clause stays with its posting', () => {
  test('promises, conditions, questions and split words do not prove payment', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          'will be',
          'should be',
          'is due to be',
          'expected to be',
          'is not yet',
          'may be',
          'might be',
          'is to be',
          'can be',
          'could be',
          'would be',
          'has not been',
        ),
        fc.constantFrom(' ', '\n', '   ', ' \t '),
        fc.constantFrom('credited', 'CREDITED', 'cred-\nited', 'cred ited'),
        fc.constantFrom('', ' in 2 working days', ' by Friday', '?'),
        (modal, space, verb, suffix) => {
          const raw = posting + 'INR 400.00 ' + modal.replaceAll(' ', space) + space + verb + suffix
          const rows = read(raw)
          expect(decide(rows).credited).toBe(0)
          expect(rows[0].event.status).not.toBe('posted')
        },
      ),
      { seed: 1228, numRuns: 180 },
    )
  })
  test.each([
    'credited?',
    'credited ?',
    'if credited',
    'credit expected',
    'to be credited',
    'estimated credit',
    'not yet credited',
    'credited in 2 days',
    'will be\ncredited\nin 5 days',
    'credited but subsequently reversed',
    'credited unless cancelled',
  ])('%s is not completion', (s) => {
    const row = read(posting + 'INR 400.00 ' + s)
    expect(decide(row).credited).toBe(0)
  })
  test.each([
    'INR 400.00 was credited',
    'INR 400.00 has been\ncredited.',
    'Refund of INR 400.00 was cred-\nited',
    'Amount: INR 400\nStatus: Credit posted',
  ])('%s is a complete posting', (s) => {
    expect(decide(read(posting + s))).toMatchObject({ credited: 40000, gap: 0 })
  })
  test('a future statement remains explicit pending and its visible context is retained', () => {
    const rows = read(posting + 'INR 400.00 will be\ncredited\nin 5 days')
    expect(rows[0].event.status).toBe('pending')
    expect(rows[0].trace.find((t) => t.key === 'status')?.snippet).toContain(
      'will be\ncredited\nin 5 days',
    )
    expect(decide(rows)).toMatchObject({ credited: 0, gap: 40000 })
  })
  test('an isolated word cannot prove completion', () => {
    expect(decide(read(posting + 'Amount: INR 400.00\ncredited')).credited).toBe(0)
  })
  test('a separate pending heading does not poison another row', () => {
    const rows = read(
      'Pending refunds\n' +
        paid +
        '\n' +
        posting.replace('C-001', 'C-002') +
        'INR 350.00 will be\ncredited',
    )
    expect(rows.map((r) => r.event.status)).toEqual(['posted', 'pending'])
    expect(decide(rows).credited).toBe(40000)
  })
  test('non-transaction dates do not overwrite a real posting date or hide a masked destination', () => {
    const [row] = read(
      'Statement date: 2025-01-02\n' +
        paid.replace('Bank', 'Credit Card ****1234') +
        '\nETA: 2025-03-21\nPosting date: 2024-02-29',
    )
    expect(row.event).toMatchObject({
      date: '2024-02-29',
      dateKind: 'posting',
      instrument: 'credit-card',
      instrumentHint: expect.stringContaining('1234'),
      issues: [],
    })
  })
})
describe('Assisted and focused observations stay bounded to a source row', () => {
  test.each([
    'Status: Pending',
    'Direction: Debit',
    'Status: Failed',
    'Posting ID: AB-***',
    'Amount: INR 430.00',
    'INR 400.00 will be credited',
  ])('conflict survives confirmation, re-read and focus, even after agreement for %s', (extra) => {
    const identity = read(paid)[0].identity!
    const input: Input = {
      raw: paid,
      source: 'assisted',
      vision: paid + '\n' + extra,
      version: 'test',
      visual: [visual(identity, 'status', 'Credited')],
    }
    const rows = extract('statement', input, {
      'statement-0': { edits: {}, confirmed: ['amount', 'status', 'posting'] },
    })
    expect(decide(rows).gap).toBeNull()
    expect(rows[0].event.issues.length).toBeGreaterThan(0)
  })
  test('same-row corroboration can verify a weak printed status, a wrong-row read cannot', () => {
    const raw = paid
    const lines = raw.split('\n').map((text, i) => ({
      text,
      confidence: text.startsWith('Status') ? 50 : 94,
      box: { x: 0.1, y: 0.1 * i, width: 0.7, height: 0.06 },
    }))
    const [row] = read(raw, { lines })
    expect(row.identity).toBeTruthy()
    const focus = (identity: string) =>
      decide(
        read(raw, { lines, source: 'assisted', visual: [visual(identity, 'status', 'Credited')] }),
      )
    expect(focus('different').gap).toBeNull()
    expect(focus(row.identity!).gap).toBe(0)
  })
  test('masked evidence from a focused reader blocks auto-clear', () => {
    const [row] = read(paid)
    expect(
      decide(
        read(paid, { source: 'assisted', visual: [visual(row.identity!, 'posting', 'C-***')] }),
      ).gap,
    ).toBeNull()
  })
  test('a malformed isolated model field cannot invalidate legible evidence but a new posting can', () => {
    expect(decide(read(paid, { source: 'assisted', vision: paid + '\nAmount: ?' })).gap).toBe(0)
    expect(
      decide(
        read(paid, { source: 'assisted', vision: paid + '\n' + paid.replace('C-001', 'C-002') }),
      ).gap,
    ).toBeNull()
  })
})
describe('Source geometry and transaction cells', () => {
  test('keeps empty credit/debit cells, repeated headers and equal balances apart', () => {
    const header = 'Posting ID | Debit | Credit | Balance'
    const raw =
      prefix +
      [header, 'C-101 |  | INR 400 | INR 400', header, 'C-102 | INR 400 |  | INR 400'].join('\n')
    const rows = read(raw)
    expect(rows.map((r) => r.event.status)).toEqual(['posted', 'debit'])
    expect(rows.map((r) => r.layout?.sourceLines)).toEqual([[4], [6]])
    expect(rows[0].layout).toMatchObject({ header, direction: 'credit', balance: 'INR 400' })
    expect(decide(rows).gap).toBe(0)
  })
  test('word positions disambiguate missing cells without inventing any coordinates', () => {
    const lines = [
      [['Order ID: Z-002', 0.04]],
      [['Refund ID: RG-003', 0.04]],
      [['Destination: Bank', 0.04]],
      [
        ['Posting ID', 0.04],
        ['Debit', 0.29],
        ['Credit', 0.54],
        ['Balance', 0.8],
      ],
      [
        ['C-101', 0.04],
        ['INR 400', 0.54],
        ['INR 400', 0.8],
      ],
      [
        ['C-102', 0.04],
        ['INR 400', 0.29],
        ['INR 400', 0.8],
      ],
    ].map((parts, i) => {
      const box = { x: 0.04, y: 0.06 + i * 0.1, width: 0.9, height: 0.055 }
      return {
        text: parts.map(([text]) => text).join(' '),
        confidence: 91,
        box,
        words: parts.map(([text, x]) => ({
          text: String(text),
          confidence: 93,
          box: { ...box, x: Number(x), width: 0.12 },
        })),
      }
    })
    const raw = lines.map((l) => l.text).join('\n')
    const rows = read(raw, { lines })
    expect(rows.map((r) => r.event.status)).toEqual(['posted', 'debit'])
    expect(decide(rows).gap).toBe(0)
    expect(rows.map((r) => r.identity)).toEqual(
      extract('another-id', { raw, source: 'ocr', version: 'test', lines }, {}, 4).map(
        (r) => r.identity,
      ),
    )
    expect(rows[0].identity).not.toBe(rows[1].identity)
  })
})
describe('Previously lost assisted cases from the archived second round', () => {
  const base = 'tools/vision/investigate/refunds/round2/'
  const load = (path: string) => JSON.parse(readFileSync(base + path, 'utf8'))
  for (const id of ['11', '12', '13', '15', '17', '24', '26']) {
    test('restores eligible source postings, case ' + id, () => {
      const { files, expected } = load('manifest.json').cases.find(
        (c: { id: string }) => c.id === id,
      )
      const events = (files as string[]).flatMap((file, index) =>
        extract(String(index), {
          ...load('saved/' + file.replace('.png', '.json')),
          source: 'assisted',
        }).map((r) => r.event),
      )
      const result = reconcile(events)
      const { gap, credited, state, approved, links } = expected
      expect(result.groups).toHaveLength(1)
      expect(result.groups[0]).toMatchObject({ gap, credited, state, approved })
      const counted = result.rows
        .filter((r) => r.disposition === 'counted')
        .map((r) => events.find((e) => e.id === r.id)?.posting)
      expect(counted.sort()).toEqual(links.sort())
    })
  }
})

describe('Structured targeted column answers', () => {
  const raw = prefix + 'Posting ID Debit Credit Balance\nC-009 INR 400.00 INR 400.00'
  const lines = raw.split('\n').map((text, i) => ({
    text,
    confidence: 96,
    box: { x: 0.05, y: 0.1 * i, width: 0.88, height: 0.05 },
  }))
  const plain = read(raw, { lines })[0]
  const resolve = (answer: string) =>
    read(raw, { source: 'assisted', lines, visual: [visual(plain.identity!, 'direction', answer)] })
  const reply = 'Posting ID: C-009  \nCredit: INR 400.00  \nBalance: INR 400.00'
  test('an exact posting + amount can establish the heading when OCR omitted an empty column', () => {
    expect(plain.event.issues.length).toBeGreaterThan(0)
    const rows = resolve(reply)
    expect(rows[0].layout?.direction).toBe('credit')
    expect(decide(rows).gap).toBe(0)
    expect(decide(resolve(reply.replace('Credit', 'Debit'))).credited).toBe(0)
  })
  test.each([
    reply.replace('C-009', 'C-010'),
    reply.replace('C-009', 'C-***'),
    reply.replace('400.00', '404.00'),
    reply + '\nDebit: INR 200.00',
    reply + '\nCredit: INR 400.00',
  ])('unmatched answer remains on hold %s', (reply) => {
    expect(decide(resolve(reply)).gap).toBeNull()
  })
  test('an empty badge needs a precisely bounded corroborating read, while an unknown or mismatched region does not qualify', () => {
    const raw = paid.replace('Credited', '')
    const lines = raw.split('\n').map((text, i) => ({
      text,
      confidence: 96,
      box: { x: 0.05, y: 0.1 * i, width: 0.88, height: 0.05 },
    }))
    const [row] = read(raw, { lines })
    const focus = visual(row.identity!, 'status', 'CREDITED')
    const result = (answer: typeof focus) =>
      decide(read(raw, { lines, source: 'assisted', visual: [answer] }))
    expect(result(focus).gap).toBe(0)
    expect(result({ ...focus, raw: '?' }).gap).toBeNull()
    expect(result({ ...focus, region: { x: 0, y: 0, width: 1, height: 0.2 } }).gap).toBeNull()
  })
  test('an explicit pixel mask survives confirmation', () => {
    const [row] = extract(
      'statement',
      { source: 'ocr', version: 'test', raw: paid, maskedLines: [4] },
      { 'statement-0': { edits: {}, confirmed: ['amount'] } },
    )
    expect(row.disputed).toContain('amount')
    expect(decide([row]).gap).toBeNull()
  })
})

test.each([
  'if\nINR 400.00 credited',
  'not\nINR 400.00 credited',
  'unless\nINR 400.00 credited',
  'Amount: INR 400.00\ncred-\nited',
  'INR 400.00 has been credited\nand subsequently reversed',
  'INR 400.00 credited\nthen reversed',
  'INR 400.00 credited\nlater cancelled',
])('an adjacent continuation cannot escape the transaction clause %s', (body) => {
  expect(decide(read(posting + body)).credited).toBe(0)
})

test('a weak model-only guess cannot manufacture the clipped amount in the first historical round', () => {
  const { vision } = JSON.parse(
    readFileSync('tools/vision/investigate/refunds/saved/eval/004.json', 'utf8'),
  )
  const input: Input = { raw: '', vision, source: 'vision', version: 'test' }
  for (const row of [
    extract('statement', input)[0],
    extract('statement', input, {
      'statement-0': { edits: {}, confirmed: ['amount', 'status', 'posting'] },
    })[0],
  ]) {
    expect(row.disputed).toContain('amount')
    expect(row.event.issues.length).toBeGreaterThan(0)
  }
})
