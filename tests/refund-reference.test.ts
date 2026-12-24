import { expect, test, vi } from 'vitest'
import type { TextLine } from '../apps/web/src/lens/ocr'
import type { Reading } from '../apps/web/src/lens/refund/currency'
import { reconcile } from '../apps/web/src/lens/refund/reconcile'
import { plan } from '../apps/web/src/lens/refund/routing'

// The browser reader resolves a local URL when loaded. These fixtures do
// not instantiate a worker, open a network connection or import study data.
vi.stubGlobal('document', { baseURI: 'http://localhost/' })
const { extractReading } = await import('../apps/web/src/lens/refund/currency')
vi.unstubAllGlobals()

function line(text: string, y: number, xs?: number[], confidence = 95): TextLine {
  return {
    text,
    confidence,
    box: { x: 0.06, y, width: 0.84, height: 0.04 },
    words:
      xs &&
      text.split(' ').map((token, i) => ({
        text: token,
        confidence: i === 0 ? confidence : 95,
        box: { x: xs[i], y, width: 0.06, height: 0.04 },
      })),
  }
}
const context = 'Order ID: O-72\nRefund ID: RF-20\nDestination: Bank'
const approval = extractReading('order', {
  source: 'ocr',
  version: 'test',
  raw: context + '\nAmount: INR 308.14\nStatus: Approved',
})[0].event
const placement = [0.06, 0.31, 0.39, 0.57, 0.77, 0.84]
function statement(before = 'Tq-018', after = 'TQ-018') {
  const lines: TextLine[] = [
    ...context.split('\n').map((text, i) => line(text, 0.08 + i * 0.11)),
    line('Transaction ID Credit Debit Balance', 0.45, [0.06, 0.14, 0.35, 0.57, 0.81]),
    line(before + ' INR 308.14 - INR 624.40', 0.58, placement, 42),
    line('BB-009 - INR 308.14 INR 316.26', 0.71, [0.06, 0.35, 0.53, 0.61, 0.77, 0.84]),
  ]
  const cell = {
    line: 4,
    word: 0,
    count: 1,
    box: { ...lines[4].words![0].box },
    repeat: { text: after, confidence: 91 },
    rowRepeat: { text: after + ' INR 308.14 - INR 624.40', confidence: 89 },
  }
  const read: Reading = {
    raw: lines.map((l) => l.text).join('\n'),
    lines,
    cells: [cell],
    source: 'ocr',
    version: 'test',
  }
  return { read, cell, lines }
}
type Sample = ReturnType<typeof statement>
const rows = (read: Reading) => extractReading('statement', read)
const result = (read: Reading) =>
  reconcile([approval, ...rows(read).map((row) => row.event)]).groups[0]

test.each([
  ['Tq-018', 'TQ-018'],
  ['AZ-085', 'Az-085'],
  ['uJ-902', 'uJ-902'],
])('two differently segmented crops agree exactly on %s → %s', (before, after) => {
  const { read } = statement(before, after)
  const original = structuredClone(read)
  const baseline = { ...read, cells: undefined }
  expect(result(baseline).state).toBe('review')
  expect(plan(rows(baseline), baseline)[0].kind).toBe('posting')
  const events = rows(read)
  expect(events[0].event).toMatchObject({
    posting: after,
    amount: 30814,
    status: 'posted',
    issues: [],
  })
  expect(events[1].event).toMatchObject({
    posting: 'BB-009',
    status: 'debit',
  })
  expect(plan(events, read).every((route) => route.priority === 0)).toBe(true)
  expect(result(read)).toMatchObject({
    state: 'exact',
    credited: 30814,
    gap: 0,
  })
  expect(read).toEqual(original)
})

test('recomputing a bounding span from its edges tolerates floating point rounding', () => {
  const { read, cell } = statement()
  const { y, height } = cell.box
  cell.box.height = y + height - y
  expect(cell.box.height).not.toBe(height)
  expect(result(read).state).toBe('exact')
})

const bad: [string, (sample: Sample) => void][] = [
  [
    'unconfirmed row',
    ({ cell }) => {
      cell.rowRepeat.confidence = 72
    },
  ],
  [
    'weak ID',
    ({ cell }) => {
      cell.repeat.confidence = 58
    },
  ],
  [
    'other word weak',
    ({ lines }) => {
      lines[4].words![2].confidence = 53
    },
  ],
  [
    'header weak',
    ({ lines }) => {
      lines[3].confidence = 47
    },
  ],
  [
    'different amount',
    ({ cell }) => {
      cell.rowRepeat.text = cell.rowRepeat.text.replace('308.14', '380.14')
    },
  ],
  [
    'changed balance',
    ({ cell }) => {
      cell.rowRepeat.text = cell.rowRepeat.text.replace('624.40', '624.04')
    },
  ],
  [
    'other direction',
    ({ cell }) => {
      cell.rowRepeat.text = 'TQ-018 - INR 308.14 INR 624.40'
    },
  ],
  [
    'wrong row geometry',
    ({ cell }) => {
      cell.box.y += 0.1
    },
  ],
  [
    'different word',
    ({ cell }) => {
      cell.word = 1
    },
  ],
  [
    'different case in the two crops',
    ({ cell }) => {
      cell.repeat.text = 'tq-018'
    },
  ],
  [
    'another row already uses that ID',
    ({ read, lines }) => {
      lines[5].text = lines[5].text.replace('BB-009', 'TQ-018')
      lines[5].words![0].text = 'TQ-018'
      read.raw = lines.map((l) => l.text).join('\n')
    },
  ],
]
test.each(bad)('reject changed or incomplete evidence for %s', (_, mutate) => {
  const sample = statement()
  mutate(sample)
  expect(result(sample.read)).toMatchObject({
    state: 'review',
    credited: 0,
    gap: null,
  })
})

test.each([
  ['Tq-018', 'TQ-019'],
  ['Tq-018', 'T0-018'],
  ['Tq-018', 'TQ018'],
  ['Tq-018', 'TQ-0180'],
  ['T*-018', 'TQ-018'],
  ['TxX-018', 'TXX-018'],
])('never infer missing, masked or changed reference characters in %s → %s', (before, after) => {
  expect(result(statement(before, after).read)).toMatchObject({
    state: 'review',
    credited: 0,
    gap: null,
  })
})

test('a strong original cannot be replaced and a visual disagreement still blocks the credit', () => {
  const { read, lines } = statement()
  const identity = rows(read)[0].identity!
  const visual: Reading = {
    ...read,
    source: 'assisted',
    visual: [
      {
        identity,
        kind: 'posting',
        raw: 'Tq-018',
        region: { x: 0, y: 0, width: 1, height: 1 },
        elapsedMs: 1,
        cached: false,
        prompt: 'test',
        version: 'test',
      },
    ],
  }
  expect(result(visual)).toMatchObject({ state: 'review', credited: 0 })
  lines[4].confidence = lines[4].words![0].confidence = 94
  expect(rows(read)[0].event.posting).toBe('Tq-018')
})
