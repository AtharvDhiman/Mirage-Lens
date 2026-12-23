// Replay both complete sets through the application's current calculator.
// No input to the reader or calculator includes any reference value or label.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { audit } from '../../../../apps/web/src/lens/audit.ts'
import { verdict } from '../../../../apps/web/src/lens/investigation.ts'

const here = dirname(fileURLToPath(import.meta.url))
const source = process.argv[2] ? resolve(process.argv[2]) : here
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const utf8 = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n')
const labels = utf8(resolve(here, 'cases.json'))
const cases = JSON.parse(labels)
const manifest = read(resolve(here, 'manifest.json'))
const pin = read(resolve(here, '../run.json'))
const ids = cases.map((c) => c.id)
const freeze = '17104fa85dd855f1673c0ed7bd54604d1e1d5e93109460b6b4522343ed223257'
assert.equal(hash(labels), freeze, 'Label file differs from the frozen set')
assert.equal(manifest.labelsSha256, freeze)
assert.equal(ids.length, 33)
assert.equal(new Set(ids).size, 33)
assert.deepEqual(Object.keys(manifest.images).sort(), ids)
for (const id of ids) {
  const bytes = readFileSync(resolve(here, 'images', id + '.png'))
  const { sha256, width, height } = manifest.images[id]
  assert.equal(hash(bytes), sha256, 'Changed PNG ' + id)
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [width, height])
}

function aggregate(statuses) {
  if (statuses.includes('different')) return 'different'
  if (statuses.includes('unknown')) return 'unknown'
  return 'match'
}
function normalize(value) {
  return value.replaceAll('−', '-').replace(/\s+/g, '').toUpperCase()
}
function tally(pairs) {
  const base = () => ({ match: 0, different: 0, unknown: 0 })
  const cm = { match: base(), different: base(), unknown: base() }
  for (const [expected, seen] of pairs) cm[expected][seen]++
  const total = pairs.length
  const correct = cm.match.match + cm.different.different + cm.unknown.unknown
  const abstained = cm.match.unknown + cm.different.unknown + cm.unknown.unknown
  const resolvable = total - cm.unknown.match - cm.unknown.different - cm.unknown.unknown
  const attempted = resolvable - cm.match.unknown - cm.different.unknown
  return {
    total,
    correct,
    abstained,
    correctAbstentions: cm.unknown.unknown,
    resolvable,
    attempted,
    correctResolved: cm.match.match + cm.different.different,
    falseAlerts: cm.match.different,
    falseReassurances: cm.different.match,
    decisionsOnUnknown: cm.unknown.match + cm.unknown.different,
    confusionExpectedThenObserved: cm,
  }
}
function score(reader) {
  const record = read(resolve(source, reader + '.json'))
  assert.equal(record.labelsSha256, freeze)
  assert.deepEqual(Object.keys(record.results).sort(), ids)
  assert.equal(
    Date.parse(record.startedUtc) > Date.parse(manifest.renderedUtc),
    true,
    'Read before PNG lock',
  )
  if (reader === 'desktop') {
    assert.equal(record.revision, pin.revision)
    assert.equal(record.sha256, pin.weightsSha256)
    assert.equal(record.prompt, pin.prompts.transcribe)
    assert.equal(record.maxNewTokens, pin.maxNewTokens)
    assert.equal(record.doSample, false)
  }
  const times = []
  const docs = [],
    checks = [],
    detail = {}
  let visible = 0,
    paired = 0,
    hidden = 0,
    hiddenLeftBlank = 0,
    correctKinds = 0
  for (const sample of cases) {
    const { id, rows, kind } = sample
    const { raw, pngSha256, seconds } = record.results[id]
    assert.equal(pngSha256, manifest.images[id].sha256)
    assert.equal(typeof raw, 'string')
    assert.ok(Number.isFinite(seconds) && seconds >= 0)
    times.push(seconds)
    const result = audit(raw)
    const actual = verdict(result).tone
    const expected = aggregate(sample.checks)
    docs.push([expected, actual])
    if (result.kind === kind) correctKinds++
    // A missing or inapplicable check cannot stand in for another document type.
    // Count it as unresolved and keep the actual on-screen outcome above.
    const observed = sample.checks.map((target, i) => {
      const value = result.kind === kind ? (result.checks[i]?.status ?? 'unknown') : 'unknown'
      checks.push([target, value])
      return value
    })
    const errors = []
    for (const [key, , target] of rows) {
      const value = result.fields.find((field) => field.key === key)?.value ?? ''
      if (target === null) {
        hidden++
        if (value === '') hiddenLeftBlank++
        else errors.push({ key, expected: null, observed: value })
      } else {
        visible++
        if (normalize(value) === normalize(target)) paired++
        else errors.push({ key, expected: target, observed: value })
      }
    }
    detail[id] = {
      kind: result.kind,
      expected,
      observed: actual,
      checks: observed,
      fieldErrors: errors,
    }
  }
  times.sort((a, b) => a - b)
  return {
    inputSha256: hash(utf8(resolve(source, reader + '.json'))),
    correctKinds,
    visible,
    paired,
    hidden,
    hiddenLeftBlank,
    seconds: {
      total: Number(times.reduce((a, b) => a + b, 0).toFixed(3)),
      median: times[Math.floor(times.length / 2)],
    },
    documents: tally(docs),
    checks: tally(checks),
    detail,
  }
}

const output = { labelsSha256: freeze, desktop: score('desktop'), ocr: score('ocr') }
for (const key of ['desktop', 'ocr']) {
  const { detail, ...summary } = output[key]
  console.log(key, JSON.stringify(summary))
  console.log(
    'Cases with field or verdict differences',
    Object.entries(detail)
      .filter(([, value]) => value.fieldErrors.length || value.expected !== value.observed)
      .map(([id]) => id)
      .join(' '),
  )
}
if (process.argv[3]) {
  writeFileSync(resolve(process.argv[3]), JSON.stringify(output, null, 2) + '\n', { flag: 'wx' })
} else if (!process.argv[2]) {
  assert.deepEqual(
    output,
    read(resolve(here, 'results.json')),
    'The recorded calculator results have changed',
  )
  console.log('Both readers matched the recorded scores.')
}
