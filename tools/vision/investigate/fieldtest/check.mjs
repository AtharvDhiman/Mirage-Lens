// Replay frozen outputs through the production calculator, without hints or edits.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { audit } from '../../../../apps/web/src/lens/audit.ts'
import { verdict } from '../../../../apps/web/src/lens/investigation.ts'

const here = dirname(fileURLToPath(import.meta.url))
const normalize = (s) => s.replaceAll('−', '-').replace(/\s+/g, '').toUpperCase()
const read = (s) => readFileSync(resolve(here, s), 'utf8').replaceAll('\r\n', '\n')
const json = (s) => JSON.parse(read(s))
const hash = (b) => createHash('sha256').update(b).digest('hex')
const cases = json('cases.json'),
  manifest = json('manifest.json'),
  erratum = json('erratum.json')
const ids = cases.map((spec) => spec.id).sort()
const { sampleIds } = manifest
const lock = '9de1020c316441aa1298f43c72f5bdfedb14e27613e07cc5b97073c8f8931e61'
assert.equal(hash(read('cases.json')), lock)
assert.equal(manifest.labelsSha256, lock)
assert.equal(
  hash(read('manifest.json')),
  'b3d697c66531c02903e9f04e9c64d24108b47d82c1c72d00f0c23e4200228186',
)
assert.equal(ids.length, 108)
assert.deepEqual(Object.keys(manifest.images).sort(), ids)
assert.equal(new Set(Object.values(manifest.images).map((x) => x.sha256)).size, 108)
assert.equal(new Set(sampleIds).size, 12)
assert.equal(erratum.id, '039')
assert.deepEqual(erratum.checks, ['match', 'different'])
assert(!sampleIds.includes(erratum.id))
const aggregate = (checks) =>
  checks.includes('different') ? 'different' : checks.includes('unknown') ? 'unknown' : 'match'
const corrected = (spec) => (spec.id === erratum.id ? erratum.checks : spec.checks)
for (const spec of cases) {
  const bytes = readFileSync(resolve(here, 'images', spec.id + '.png'))
  const { width, height, sha256 } = manifest.images[spec.id]
  assert.equal(hash(bytes), sha256, 'Changed PNG ' + spec.id)
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [width, height])
}
// Independently check every fully legible label using integer cents. No model
// outputs or app functions participate in the reference arithmetic.
for (const { id, kind, issue, rows, checks } of cases) {
  if (issue) {
    assert.ok(rows.some(([, , v]) => v === null || v.startsWith('EUR ')))
    assert.ok(checks.every((s) => s === 'unknown'))
    continue
  }
  const n = Object.fromEntries(rows.map(([key, , v]) => [key, Number(v.replace(/[$.,%]/g, ''))]))
  const target = []
  const compare = (a, b) => target.push(a === b ? 'match' : 'different')
  if (kind === 'trade') {
    const basis = n.entry * n.quantity
    const net = (n.exit - n.entry) * n.quantity - (n.fee ?? 0)
    compare(n.profit, net)
    compare(n.return, Math.sign(net) * Math.floor((Math.abs(net) * 20000 + basis) / (2 * basis)))
  } else {
    const { total, ...parts } = n
    compare(
      total,
      Object.values(parts).reduce((a, b) => a + b, 0),
    )
  }
  assert.deepEqual(target, corrected({ id, checks }), 'Reference arithmetic ' + id)
}
function load(file, subset, partial = false) {
  const data = read(resolve(file))
  const record = JSON.parse(data)
  assert.equal(record.labelsSha256, lock)
  assert(Date.parse(record.startedUtc) > Date.parse(manifest.renderedUtc), 'Read before freeze')
  const observedIds = Object.keys(record.results).sort()
  assert.ok(observedIds.length, 'Empty capture')
  const expectedIds = partial ? sampleIds.slice(0, observedIds.length) : sampleIds
  assert.deepEqual(
    observedIds,
    subset ? expectedIds : ids,
    'Expected all cases or a contiguous prefix of the preselected browser sample',
  )
  if (subset) {
    assert.equal(record.name, 'cynthiateeters/VisionPsy2-850M-ONNX')
    assert.equal(record.revision, '5ad0e427c20c9bb6b4c082f582412e0cdc16665b')
    assert.equal(record.prompt, json('../run.json').prompts.transcribe)
    assert.equal(record.workerSha256, hash(read('../../vision-worker.mjs')))
    assert.equal(record.warmup.pngSha256, hash(readFileSync(resolve(here, '../receipt.png'))))
    assert.ok(Number.isFinite(record.warmup.seconds) && record.warmup.seconds >= 0)
    assert.equal(typeof record.warmup.raw, 'string')
  } else {
    assert.equal(record.name, 'Tesseract.js')
    assert.equal(record.language, 'eng')
  }
  for (const [id, row] of Object.entries(record.results)) {
    assert.equal(row.pngSha256, manifest.images[id].sha256)
    assert.ok(Number.isFinite(row.seconds) && row.seconds >= 0)
    assert.equal(typeof row.raw, 'string')
  }
  return { rawSha256: hash(data), rows: record.results }
}
function tally(pairs) {
  const row = () => ({ match: 0, different: 0, unknown: 0 })
  const matrix = { match: row(), different: row(), unknown: row() }
  for (const [expected, actual] of pairs) matrix[expected][actual]++
  const total = pairs.length
  const correctResolved = matrix.match.match + matrix.different.different
  const correctAbstentions = matrix.unknown.unknown
  const falseAlerts = matrix.match.different,
    falseReassurances = matrix.different.match
  const decisionsOnUnknown = matrix.unknown.match + matrix.unknown.different
  return {
    total,
    correct: correctResolved + correctAbstentions,
    correctResolved,
    resolvable: total - correctAbstentions - decisionsOnUnknown,
    correctAbstentions,
    ambiguities: correctAbstentions + decisionsOnUnknown,
    falseAlerts,
    falseReassurances,
    decisionsOnUnknown,
    expectedThenObserved: matrix,
  }
}
function score(record, chosen) {
  const detail = {},
    times = [],
    seen = [],
    canonical = [],
    checkPairs = []
  let hidden = 0,
    hiddenBlank = 0,
    visible = 0,
    paired = 0,
    types = 0
  for (const spec of cases) {
    const { id, kind, rows } = spec
    if (!chosen.includes(id)) continue
    const { seconds, raw } = record.rows[id]
    times.push(seconds)
    // Readers receive pixels only. The checker gets only the raw answer.
    const result = audit(raw)
    const observed = verdict(result).tone
    if (result.kind === kind) types++
    seen.push([aggregate(spec.checks), observed])
    canonical.push([aggregate(corrected(spec)), observed])
    const observedChecks = spec.checks.map((_, i) =>
      result.kind === kind ? (result.checks[i]?.status ?? 'unknown') : 'unknown',
    )
    corrected(spec).forEach((target, i) => checkPairs.push([target, observedChecks[i]]))
    const errors = []
    for (const [key, , value] of rows) {
      const actual = result.fields.find((f) => f.key === key)?.value ?? ''
      if (value === null) {
        hidden++
        if (!actual) hiddenBlank++
        else errors.push({ key, expected: null, actual })
      } else {
        visible++
        if (normalize(value) === normalize(actual)) paired++
        else errors.push({ key, expected: value, actual })
      }
    }
    detail[id] = {
      kind: result.kind,
      expected: aggregate(corrected(spec)),
      observed,
      observedChecks,
      errors,
    }
  }
  times.sort((a, b) => a - b)
  const mid = Math.floor(times.length / 2)
  return {
    rawSha256: record.rawSha256,
    seconds: {
      total: +times.reduce((a, b) => a + b, 0).toFixed(3),
      median: times.length % 2 ? times[mid] : +((times[mid] + times[mid - 1]) / 2).toFixed(4),
    },
    types,
    visible,
    paired,
    hidden,
    hiddenBlank,
    frozen: tally(seen),
    corrected: tally(canonical),
    individualChecks: tally(checkPairs),
    detail,
  }
}
const source = process.argv[2] ? resolve(process.argv[2]) : here
const ocr = load(resolve(source, 'ocr.json'), false)
const browserPath = resolve(source, 'browser.json')
const partialPath = resolve(source, 'browser.json.partial')
const partial = process.argv[4] === '--partial'
if (process.argv[4] && !partial) throw Error('Expected --partial')
const browser =
  partial || existsSync(browserPath)
    ? load(partial ? partialPath : browserPath, true, partial)
    : undefined
const chosen = browser ? Object.keys(browser.rows).sort() : sampleIds
const output = { labelsSha256: lock, ocr: score(ocr, ids), ocrSample: score(ocr, chosen) }
if (browser) {
  output.coverage = {
    stage: partial ? 'interrupted' : 'complete',
    scored: chosen,
    pending: sampleIds.slice(chosen.length),
  }
  output.browserSample = score(browser, chosen)
  console.log('Browser capture', output.coverage)
}
for (const [key, value] of Object.entries(output).filter(([, value]) => value.detail)) {
  const { detail, ...stats } = value
  console.log(key, JSON.stringify(stats))
  console.log(
    'Document errors',
    Object.keys(detail)
      .filter((id) => detail[id].expected !== detail[id].observed)
      .join(' '),
  )
}
if (process.argv[3])
  writeFileSync(resolve(process.argv[3]), JSON.stringify(output, null, 2) + '\n', { flag: 'wx' })
else if (!process.argv[2]) {
  const baseline = { labelsSha256: lock, ocr: output.ocr, ocrSample: output.ocrSample }
  const recorded = json('results.json')
  assert.deepEqual(
    recorded.browserSample ? output : baseline,
    recorded,
    'The recorded results changed',
  )
  if (existsSync(resolve(here, 'combined.json')))
    assert.deepEqual(output, json('combined.json'), 'The recorded comparison changed')
  console.log('Recorded results reproduced.')
}
