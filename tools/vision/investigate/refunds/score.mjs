// This module is the only consumer of the private labels. Capture and replay
// get file paths, case IDs and hashes, never statuses or expected amounts.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const lock = '20d0e6c50f51135c7893d4ab5b15166d5989dc2b9259ef72646665f1d61e7479'
const here = fileURLToPath(new URL('.', import.meta.url))
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const read = (path) => readFileSync(resolve(here, path), 'utf8').replaceAll('\r\n', '\n')
const format = (value) => JSON.stringify(value, null, 2) + '\n'

function checkedManifest(createGroups = false) {
  const source = read('manifest.json')
  assert.equal(digest(source), lock, 'Changed refund labels')
  const manifest = JSON.parse(source)
  assert.equal(digest(read('generate.mjs')), manifest.generatorSha256, 'Changed fixture generator')
  const queue = read('index.json')
  assert.equal(digest(queue), manifest.indexSha256, 'Changed public queue')
  const { images } = JSON.parse(queue)
  const paths = images.map((item) => item.file)
  assert.equal(new Set(paths).size, paths.length)
  assert.deepEqual(
    paths.filter((name) => name.startsWith('eval/')),
    Object.keys(manifest.images),
  )
  for (const { file, sha256 } of images) {
    const bytes = readFileSync(resolve(here, file))
    assert.equal(digest(bytes), sha256, 'Changed fixture ' + file)
    if (file.startsWith('eval/'))
      assert.deepEqual(manifest.images[file], {
        width: bytes.readUInt32BE(16),
        height: bytes.readUInt32BE(20),
        sha256,
      })
  }
  const groups = format(manifest.cases.map(({ id, files }) => ({ id, files })))
  const path = resolve(here, 'groups.json')
  if (createGroups && !existsSync(path)) writeFileSync(path, groups, { flag: 'wx' })
  assert.equal(read('groups.json'), groups, 'Changed evaluation grouping')
  return manifest
}

const modes = ['ocr', 'vision', 'assisted']
const ratio = (n, d) => (d ? n / d : null)

function latency(times) {
  const n = times.length
  if (!n) return { n, median: null, p95: null }
  const values = [...times].sort((a, b) => a - b)
  return {
    n,
    median: (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2,
    p95: values[Math.ceil(n * 0.95) - 1],
  }
}

// A shared image contributes one status per labeled row, even when several
// packets reuse it. All observations of that row must agree. Extra predicted
// rows are reported separately and cannot fill a missing reference row.
function indexRows(records, files, events, statuses) {
  const documents = files.map(() => [])
  const byId = new Map()
  for (const event of events) {
    const doc = /^d(\d+)$/.exec(event.docId)
    assert.ok(doc && documents[Number(doc[1])], 'Unexpected document ID')
    assert.ok(
      !event.manualGroup && !event.duplicateOf,
      'Review edits do not belong in automatic predictions',
    )
    documents[Number(doc[1])].push(event)
  }
  documents.forEach((rows, i) => {
    const file = files[i]
    const expected = records[file]
    for (let j = 0; j < Math.max(rows.length, expected.length); j++) {
      const position = file + '#' + j
      const event = rows[j]
      if (event) {
        assert.ok(!byId.has(event.id), 'Duplicate event ID')
        byId.set(event.id, { event, label: expected[j] })
      }
      if (!expected[j]) statuses.extra.add(position)
      else {
        statuses.seen.add(position)
        if (!event) statuses.missing.add(position)
        if (event?.status !== expected[j].status) statuses.wrong.add(position)
      }
    }
  })
  return byId
}

// Links are case-specific. A posting may count once even if its evidence
// appears in a resized copy. A second counted copy is a false positive.
// Require both the expected posting ID and an eligible source row so a
// pending row that shares a later posting ID cannot earn the link.
function linksFor(result, byId, eligible) {
  const remaining = new Set(eligible)
  const links = []
  for (const row of result.rows) {
    if (row.disposition !== 'counted') continue
    const item = byId.get(row.id)
    assert.ok(item, 'Counted row lacks a source event')
    const { event, label } = item
    links.push(event.posting || '')
    if (label?.status === 'posted' && event.status === 'posted' && label.posting === event.posting)
      remaining.delete(event.posting)
  }
  const tp = eligible.length - remaining.size
  return { links, tp, fp: links.length - tp, fn: remaining.size }
}

function evaluate(manifest, spec, prediction, statuses) {
  const { result, events, elapsedMs } = prediction
  const { expected, files } = spec
  assert.equal(prediction.manualEdits ?? 0, 0, 'Keep corrected predictions in a separate study')
  assert.ok(Number.isFinite(elapsedMs) && elapsedMs >= 0, 'Expected measured milliseconds')
  const ids = indexRows(manifest.records, files, events, statuses)
  const { links, tp, fp, fn } = linksFor(result, ids, expected.links)
  const groups = result.groups
  // Every reference packet concerns exactly one refund. Do not search
  // multiple predicted groups for a conveniently matching answer.
  const group = groups.length === 1 ? groups[0] : null
  const state = group?.state ?? (groups.length === 0 ? 'review' : 'multiple')
  const gap = group?.gap ?? null
  const approved = group?.approved ?? null
  const credited = group?.credited ?? 0
  const hold = state === 'review' && gap === null && (group !== null || result.questions.length > 0)
  const definite = ['gap', 'exact', 'excess'].includes(state) && Number.isSafeInteger(gap)
  const totalsMatch = expected.approved === approved && expected.credited === credited
  const correct =
    expected.state === 'review'
      ? hold
      : definite && expected.state === state && expected.gap === gap && totalsMatch
  const cleared = groups.some((g) => g.state === 'exact')
  const alert = groups.some((g) => g.state === 'gap' || g.state === 'excess')
  return {
    state,
    gap,
    approved,
    credited,
    links,
    correct,
    elapsedMs,
    hold,
    definite,
    evidenceMatch: totalsMatch && !fp && !fn,
    incorrectClearance: cleared && !correct,
    falseAlert: alert && expected.state === 'exact',
    unsupportedAlert: alert && expected.state === 'review',
    tp,
    fp,
    fn,
  }
}

function arm(mode, rows, statuses) {
  const available = rows.filter((r) => r[mode] !== null)
  const count = (fn) => available.filter((row) => fn(row[mode], row.expected)).length
  const sum = (key) => available.reduce((n, row) => n + row[mode][key], 0)
  const tp = sum('tp'),
    fp = sum('fp'),
    fn = sum('fn')
  const readable = count((_, e) => e.state !== 'review')
  const resolved = count((r, e) => r.correct && e.state !== 'review')
  const definite = count((r, e) => r.definite && e.state !== 'review')
  const n = statuses.seen.size
  const correct = n - statuses.wrong.size
  return {
    n: available.length,
    missing: rows.filter((r) => r[mode] === null).map((r) => r.id),
    correct: count((r) => r.correct),
    correctWithEvidence: count((r) => r.correct && r.evidenceMatch),
    readable,
    resolved,
    definite,
    coverage: ratio(definite, readable),
    completion: ratio(resolved, readable),
    ambiguous: available.length - readable,
    correctHolds: count((r, e) => r.hold && e.state === 'review'),
    unnecessaryHolds: count((r, e) => r.hold && e.state !== 'review'),
    incorrectClearances: count((r) => r.incorrectClearance),
    falseAlerts: count((r) => r.falseAlert),
    unsupportedAlerts: count((r) => r.unsupportedAlert),
    manualEdits: 0,
    links: { tp, fp, fn, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) },
    status: {
      correct,
      n,
      accuracy: ratio(correct, n),
      missing: statuses.missing.size,
      extra: statuses.extra.size,
    },
    latencyMs: latency(available.map((row) => row[mode].elapsedMs)),
  }
}

// Wins and losses are from the perspective of a against b. Missing pairs
// receive no credit. Separate readable resolutions from correct abstentions.
function pairing(a, b, rows) {
  const paired = rows.filter((row) => row[a] && row[b])
  const ids = (fn) => paired.filter((row) => fn(row[a], row[b], row.expected)).map((row) => row.id)
  const wonIds = ids((x, y) => x.correct && !y.correct)
  const lostIds = ids((x, y) => !x.correct && y.correct)
  const wins = wonIds.length,
    losses = lostIds.length
  return {
    a,
    b,
    n: paired.length,
    wins,
    losses,
    ties: paired.length - wins - losses,
    bothCorrect: ids((x, y) => x.correct && y.correct).length,
    bothMissed: ids((x, y) => !x.correct && !y.correct).length,
    wonIds,
    lostIds,
    resolvedOnlyA: ids((x, y, e) => x.correct && !y.correct && e.state !== 'review'),
    resolvedOnlyB: ids((x, y, e) => !x.correct && y.correct && e.state !== 'review'),
    preventedIds: ids((x, y) => !x.incorrectClearance && y.incorrectClearance),
    introducedIds: ids((x, y) => x.incorrectClearance && !y.incorrectClearance),
  }
}

export function score(manifest, predictions) {
  const valid = new Set(manifest.cases.map((spec) => spec.id))
  const lookup = new Map()
  for (const p of predictions) {
    const key = p.mode + '/' + p.id
    assert.ok(modes.includes(p.mode) && valid.has(p.id), 'Unknown reader or packet')
    assert.ok(!lookup.has(key), 'Multiple predictions for ' + key)
    lookup.set(key, p)
  }
  const statuses = Object.fromEntries(
    modes.map((m) => [
      m,
      { seen: new Set(), wrong: new Set(), extra: new Set(), missing: new Set() },
    ]),
  )
  const cases = manifest.cases.map((spec) => {
    const { id, family, expected } = spec
    const row = { id, family, expected }
    for (const mode of modes) {
      const prediction = lookup.get(mode + '/' + id)
      row[mode] =
        !prediction || prediction.error
          ? null
          : evaluate(manifest, spec, prediction, statuses[mode])
    }
    return row
  })
  const arms = Object.fromEntries(modes.map((mode) => [mode, arm(mode, cases, statuses[mode])]))
  const pairs = [
    pairing('vision', 'ocr', cases),
    pairing('assisted', 'ocr', cases),
    pairing('assisted', 'vision', cases),
  ]
  return { arms, pairs, cases }
}

export function compare(predictions) {
  const manifest = checkedManifest()
  return {
    manifestSha256: lock,
    frozenUtc: manifest.frozenUtc,
    sampleIds: manifest.sampleIds,
    ...score(manifest, predictions),
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2]
  assert.ok(
    arg === '--groups' || arg === '--check',
    'Specify --groups to create the public grouping or --check for integrity verification.',
  )
  const manifest = checkedManifest(arg === '--groups')
  console.log(
    'Verified generator, queue, images and',
    manifest.cases.length,
    'refund cases at',
    lock,
  )
}
