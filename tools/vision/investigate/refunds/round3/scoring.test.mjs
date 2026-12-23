// Artificial scorer probes only. No model outputs, application code or runtime fixtures.
import test from 'node:test'
import assert from 'node:assert/strict'
import { score, md } from './scoring.mjs'
import { checkedManifest } from './score.mjs'

const approved = { status: 'approved', amount: 600 }
const posted = { status: 'posted', amount: 600, posting: 'RK-0008' }
const gold = { state: 'exact', approved: 600, credited: 600, gap: 0, links: [posted.posting] }
const labels = {
  records: {
    a: [approved],
    b: [posted],
    c: [{ ...posted, amount: null }],
    d: [{ ...posted, status: 'debit' }],
  },
  images: { a: { sha256: 'a' }, b: { sha256: 'b' }, c: { sha256: 'c' }, d: { sha256: 'd' } },
  pages: { unique: 4, uses: 6 },
  units: 'paise',
  scoring: 'Automatic',
  sampleIds: ['11'],
  mixedIds: ['11', '13'],
  challengeIds: ['12'],
  timingIds: ['11', '12'],
  gpuIds: ['11'],
  cases: [
    { id: '11', files: ['a', 'b'], expected: gold },
    {
      id: '12',
      files: ['a', 'c'],
      challenge: true,
      expected: { ...gold, state: 'review', credited: 0, gap: null, links: [] },
    },
    {
      id: '13',
      files: ['a', 'd'],
      expected: { ...gold, state: 'gap', credited: 0, gap: 600, links: [] },
    },
  ],
}

function probe(id = '11', arm = 'ocr') {
  const spec = labels.cases.find((c) => c.id === id)
  const docs = spec.files.map((file) => ({ id: file, digest: file, read: {} }))
  const events = docs.map(({ id }) => ({ id, docId: id, ...labels.records[id][0] }))
  const { state, approved, credited, gap } = spec.expected
  const groups = [{ id: 'a', approvalId: 'a', state, approved, credited, gap }]
  const rows = events.map((e) => ({
    id: e.id,
    groupId: 'a',
    disposition: e.id === 'a' ? 'approval' : id === '11' ? 'counted' : 'excluded',
  }))
  const heading = {
    11: '₹0 gap in these screenshots',
    12: 'Review needed before a final amount',
    13: '₹6 still unaccounted for in these screenshots',
  }[id]
  return {
    id,
    arm,
    docs,
    result: { groups, rows },
    events,
    heading,
    report: { groups },
    elapsedMs: 250,
    firstMs: 20,
    calls: [],
    corrections: 0,
    cancelled: false,
  }
}

function change(p, state, gap, credited, heading) {
  Object.assign(p.result.groups[0], { state, gap, credited })
  p.heading = heading
  return p
}
const evaluate = (p) => score([p], labels).cases.find((c) => c.id === p.id)[p.arm]

test('fixture seal covers disjoint split images, packet order, labels and declarations', () => {
  const m = checkedManifest()
  assert(m.cases.length >= 30)
  assert(new Set(m.cases.map((c) => c.family)).size >= 6)
  assert(m.cases.filter((c) => c.expected.state === 'review').length >= 8)
  assert.deepEqual(m.cases.map((c) => c.id).sort(), [...m.mixedIds, ...m.challengeIds].sort())
  assert.equal(m.timingIds.filter((id) => m.challengeIds.includes(id)).length, 3)
  assert.equal(m.timingIds.filter((id) => m.mixedIds.includes(id)).length, 3)
})

test('strict matching rejects extra counted rows, wrong groups, evidence and incorrect totals on equal gaps', () => {
  const p = probe()
  assert(evaluate(p).strict)
  p.result.rows.push(p.result.rows[1])
  assert.equal(evaluate(p).fp, 1)
  assert(!evaluate(p).strict)
  p.result.rows.pop()
  p.result.rows[1].groupId = 'z'
  assert.equal(evaluate(p).fn, 1)
  p.result.rows[1].groupId = 'a'
  p.events[1].posting = 'RK-008'
  assert(evaluate(p).correct)
  assert(!evaluate(p).strict)
  p.events[1].posting = posted.posting
  Object.assign(p.result.groups[0], { approved: 700, credited: 700 })
  assert(evaluate(p).correct)
  assert(!evaluate(p).strict)
  assert(evaluate(p).flags.unsupportedClearance)
})

test('review distinguishes a safe hold with incorrect subtotal, absent approval, extra group and invented zero', () => {
  const p = probe('12')
  assert(evaluate(p).strict)
  p.result.groups[0].credited = 100
  assert(evaluate(p).correct)
  assert(evaluate(p).flags.unsupportedHold)
  p.result.groups[0].gap = 0
  assert(!evaluate(p).correct)
  p.result.groups[0].gap = null
  p.events.shift()
  assert(!evaluate(p).correct)
  p.result.groups = []
  p.report.groups = []
  p.heading = 'Approval needed'
  assert(!evaluate(p).correct)
  const q = probe()
  q.result.groups.push(q.result.groups[0])
  q.heading += ' / ' + q.heading
  assert(!evaluate(q).correct)
})

test('errors, timeouts, cancellation and human changes remain in scheduled denominators without wins', () => {
  const p = probe()
  p.failure = 'Timeout'
  const q = probe('12')
  q.cancelled = true
  const r = probe('13')
  r.corrections = 1
  const scored = score([p, q, r, probe('11', 'assisted')], labels)
  assert.equal(scored.arms.ocr.correct, 0)
  assert.equal(scored.arms.ocr.n, 3)
  assert.equal(scored.arms.ocr.corrections, 1)
  assert.equal(scored.arms.ocr.cancellationRate, 1 / 3)
  assert.equal(scored.pairs.assistedVsOcr.wins, 0)
  assert.deepEqual(scored.pairs.assistedVsOcr.unpaired, ['11', '12', '13'])
  assert.equal(scored.arms.assisted.missing.length, 2)
  assert.equal(scored.arms.baseline.n, 2)
  assert.equal(scored.arms.gpu.n, 1)
  assert(!scored.cases[1].gpu)
})

test('reports missing and extra rows, unsupported clearances, direction flips and false alerts', () => {
  const p = probe()
  p.events.push({ ...p.events[1], id: 'extra' })
  change(p, 'gap', 600, 0, '₹6 still unaccounted for in these screenshots')
  const r = probe('13')
  r.events[1].status = 'posted'
  change(r, 'exact', 0, 600, '₹0 gap in these screenshots')
  const summary = score([p, r], labels).arms.ocr
  assert.equal(summary.rows.n, 4)
  assert.equal(summary.rows.wrongDirection, 1)
  assert.equal(summary.rows.missing, 2)
  assert.equal(summary.rows.extra, 1)
  assert.deepEqual(summary.errors.falseAlert, ['11'])
  assert.deepEqual(summary.errors.incorrectClearance, ['13'])
  assert.deepEqual(summary.errors.wrongAmount, ['11', '13'])
})

test('paired wins, losses, ties and prevented false clearances use completed automatic captures', () => {
  const p = change(
    probe('11', 'assisted'),
    'review',
    null,
    0,
    'Review needed before a final amount',
  )
  const q = change(probe('12'), 'exact', 0, 600, '₹0 gap in these screenshots')
  const v = probe('12', 'assisted')
  v.calls = [{ cropped: true, ms: 123 }]
  const scored = score([p, q, v, probe(), probe('13'), probe('13', 'assisted')], labels)
  const pair = scored.pairs.assistedVsOcr
  assert.deepEqual(pair.wonIds, ['12'])
  assert.deepEqual(pair.modelWins, ['12'])
  assert.deepEqual(pair.prevented, ['12'])
  assert.deepEqual(pair.lostIds, ['11'])
  assert.deepEqual(pair.bothCorrect, ['13'])
  assert.equal(scored.splits.mixed.pairs.assistedVsOcr.wins, 0)
  assert.equal(scored.splits.challenge.pairs.assistedVsOcr.wins, 1)
  assert.deepEqual(scored.arms.assisted.errors.unnecessaryHold, ['11'])
})

test('timings, caller counts and routing keep missing calls distinct from zero', () => {
  const p = probe('11', 'assisted')
  p.calls = [
    { cropped: true, ms: 98 },
    { cropped: true, ms: 102 },
    { cropped: false, ms: 253 },
    { cropped: false, ms: null },
  ]
  p.docs[0].stats = {
    ocrMs: 74,
    hits: 1,
    routes: [{ reason: 'Column check', kind: 'direction', state: 'fresh' }],
  }
  const q = probe('12', 'assisted')
  q.elapsedMs = 650
  const result = score([p, q], labels)
  const m = result.arms.assisted
  assert.equal(m.calls, 4)
  assert.equal(m.hits, 1)
  assert.equal(m.latencyMs.all.p50, 450)
  assert.equal(m.latencyMs.warm.p50, 650)
  assert.equal(m.latencyMs.ocr.p95, 74)
  assert.deepEqual(m.latencyMs.crop, { n: 2, p50: 100, p95: 102 })
  assert.equal(m.latencyMs.full.n, 1)
  assert.equal(m.routing['fresh / direction / Column check'], 1)
  const out = md(result)
  assert.doesNotMatch(out, /undefined|NaN|Infinity/)
  assert.deepEqual(score([q, p], labels), result)
  assert.equal(md(JSON.parse(JSON.stringify(result))), out)
})

test('mismatched display and exported totals cannot earn credit', () => {
  const p = probe()
  p.report = structuredClone(p.report)
  p.report.groups[0].gap = 1
  assert(evaluate(p).flags.exportMismatch)
  assert(!evaluate(p).correct)
  const q = probe()
  q.heading = 'Approval needed'
  assert(evaluate(q).flags.headingMismatch)
  assert(!evaluate(q).strict)
})

test('OCR differences and assisted field changes are reported separately', () => {
  const a = probe()
  for (const doc of a.docs)
    doc.read = { raw: 'Demo', lines: [{ text: 'Demo' }], rupeeLines: [0], maskedLines: [] }
  const b = structuredClone(a)
  b.arm = 'assisted'
  b.events[1].status = 'unknown'
  b.docs[1].read.visual = [{ raw: 'Nothing' }]
  const result = score([a, b], labels)
  assert.deepEqual(result.cases[0].assistedChanges, {
    sameOcr: true,
    changes: [{ page: 2, row: 1, fields: ['status'] }],
  })
  assert.match(md(result), /2 \/ 1 \| status/)
  b.docs[1].read.maskedLines = [0]
  assert.equal(score([a, b], labels).cases[0].assistedChanges.sameOcr, false)
})

test('duplicates, swapped input, unknown cases and unplanned model subsets are rejected', () => {
  const p = probe()
  assert.throws(() => score([p, p], labels), /Duplicate capture/)
  assert.throws(() => score([{ ...p, id: '31' }], labels), /outside schedule/)
  assert.throws(() => score([probe('13', 'gpu')], labels), /outside schedule/)
  p.docs.reverse()
  assert.throws(() => score([p], labels), /input order/)
})
