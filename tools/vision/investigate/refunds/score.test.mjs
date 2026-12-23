// Toy events for metric logic. No fixture labels, capture files or model calls.
import assert from 'node:assert/strict'
import test from 'node:test'
import { score } from './score.mjs'

const exact = { state: 'exact', approved: 8500, credited: 8500, gap: 0 }
const partial = { state: 'gap', approved: 8500, credited: 6000, gap: 2500 }
const hold = { state: 'review', approved: 8500, credited: 6000, gap: null }
const records = {
  a: [{ status: 'approved' }],
  b: [{ status: 'posted', posting: 'X-7' }],
  c: [
    { status: 'pending', posting: 'Y-8' },
    { status: 'posted', posting: 'Y-8' },
  ],
  copy: [{ status: 'posted', posting: 'X-7' }],
  cut: [{ status: 'posted', posting: 'Z-9' }],
}
const cases = [
  { id: 'clear', files: ['a', 'b', 'c'], expected: { ...exact, links: ['X-7', 'Y-8'] } },
  { id: 'duplicate', files: ['a', 'b', 'copy'], expected: { ...partial, links: ['X-7'] } },
  { id: 'obscured', files: ['a', 'b', 'cut'], expected: { ...hold, links: ['X-7'] } },
]
const key = { records, cases }
function prediction(mode, id, group, counted, elapsedMs = 12) {
  const events = cases
    .find((c) => c.id === id)
    .files.flatMap((file, i) =>
      records[file].map((event, j) => ({ ...event, docId: 'd' + i, id: 'd' + i + '-' + j })),
    )
  return {
    id,
    mode,
    elapsedMs,
    events,
    result: {
      groups: [group],
      questions: [],
      rows: counted.map((id) => ({ id, disposition: 'counted' })),
    },
  }
}

test('one status per unique source row, links per packet, distinct posting IDs', () => {
  const output = score(key, [
    prediction('ocr', 'clear', exact, ['d1-0', 'd2-1'], 2),
    prediction('ocr', 'duplicate', partial, ['d1-0'], 4),
    prediction('ocr', 'obscured', hold, ['d1-0'], 12),
  ])
  const { ocr } = output.arms
  assert.equal(ocr.correct, 3)
  assert.equal(ocr.correctWithEvidence, 3)
  assert.equal(ocr.resolved, 2)
  assert.equal(ocr.correctHolds, 1)
  assert.equal(ocr.completion, 1)
  assert.equal(ocr.coverage, 1)
  assert.deepEqual(ocr.links, { tp: 4, fp: 0, fn: 0, precision: 1, recall: 1 })
  assert.deepEqual(ocr.status, { correct: 6, n: 6, accuracy: 1, extra: 0, missing: 0 })
  assert.deepEqual(ocr.latencyMs, { n: 3, median: 4, p95: 12 })
})

test('paired overlap excludes missing or failed reads and distinguishes holds from completions', () => {
  const output = score(key, [
    prediction('vision', 'clear', hold, ['d1-0']),
    prediction('vision', 'duplicate', partial, ['d1-0']),
    prediction('vision', 'obscured', hold, ['d1-0']),
    prediction('ocr', 'clear', exact, ['d1-0', 'd2-1'], 3),
    prediction('ocr', 'duplicate', exact, ['d1-0', 'd2-0'], 14),
    { mode: 'ocr', id: 'obscured', error: 'interrupted' },
  ])
  const { vision, ocr, assisted } = output.arms
  assert.equal(vision.unnecessaryHolds, 1)
  assert.equal(vision.completion, 0.5)
  assert.equal(vision.correctHolds, 1)
  assert.deepEqual(ocr.missing, ['obscured'])
  assert.equal(ocr.incorrectClearances, 1)
  assert.equal(ocr.links.fp, 1)
  assert.deepEqual(ocr.latencyMs, { n: 2, median: 8.5, p95: 14 })
  assert.equal(assisted.n, 0)
  assert.equal(assisted.completion, null)
  assert.equal(assisted.status.accuracy, null)
  const pair = output.pairs.find((p) => p.a === 'vision' && p.b === 'ocr')
  assert.equal(pair.n, 2)
  assert.deepEqual(pair.preventedIds, ['duplicate'])
  assert.deepEqual(pair.wonIds, ['duplicate'])
  assert.deepEqual(pair.lostIds, ['clear'])
})

test('same posting on an earlier pending row cannot satisfy a posted link', () => {
  const predictionA = prediction('assisted', 'clear', exact, ['d1-0', 'd2-0'])
  predictionA.events[2].status = 'posted'
  const { assisted } = score(key, [predictionA]).arms
  assert.equal(assisted.correct, 1)
  assert.equal(assisted.correctWithEvidence, 0)
  assert.equal(assisted.status.correct, 3)
  assert.deepEqual(assisted.links, { tp: 1, fp: 1, fn: 1, precision: 0.5, recall: 0.5 })
})

test('incorrect totals cannot cancel, and unsupported discrepancies remain distinct', () => {
  const output = score(key, [
    prediction('ocr', 'clear', { ...exact, approved: 7000, credited: 7000 }, ['d1-0', 'd2-1']),
    prediction('vision', 'clear', partial, ['d1-0']),
    prediction('vision', 'obscured', partial, ['d1-0']),
    prediction('assisted', 'obscured', exact, ['d1-0', 'd2-0']),
  ])
  assert.equal(output.arms.ocr.correct, 0)
  assert.equal(output.arms.ocr.incorrectClearances, 1)
  assert.equal(output.arms.vision.falseAlerts, 1)
  assert.equal(output.arms.vision.unsupportedAlerts, 1)
  assert.equal(output.arms.assisted.incorrectClearances, 1)
  assert.deepEqual(output.pairs.find((p) => p.a === 'assisted' && p.b === 'vision').introducedIds, [
    'obscured',
  ])
})

test('missing groups, conflicting groups and row errors cannot improve a definite result', () => {
  const empty = prediction('ocr', 'obscured', hold, [])
  empty.result.groups = []
  empty.result.questions = ['Missing proof']
  empty.events.pop()
  const multiple = prediction('ocr', 'clear', exact, ['d1-0', 'd2-1'])
  multiple.result.groups.push(partial)
  multiple.events.push({ docId: 'd0', id: 'd0-1', status: 'approved' })
  const { ocr } = score(key, [empty, multiple]).arms
  assert.equal(ocr.correctHolds, 1)
  assert.equal(ocr.correctWithEvidence, 0)
  assert.equal(ocr.resolved, 0)
  assert.equal(ocr.incorrectClearances, 1)
  assert.equal(ocr.status.extra, 1)
  assert.equal(ocr.status.missing, 1)
})

test('reject duplicate runs, manual evidence and ungrounded counted rows', () => {
  const p = prediction('vision', 'clear', exact, ['d1-0', 'd2-1'])
  assert.throws(() => score(key, [p, p]), /Multiple predictions/)
  assert.throws(() => score(key, [{ ...p, manualEdits: 1 }]), /corrected/)
  assert.throws(() => score(key, [prediction('vision', 'clear', exact, ['d9-7'])]), /source event/)
  p.events[2].manualGroup = 'abc'
  assert.throws(() => score(key, [p]), /Review edits/)
})
