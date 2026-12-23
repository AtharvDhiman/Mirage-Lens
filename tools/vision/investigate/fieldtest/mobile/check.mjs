// Offline regression checks. No browser, model weights, or human input.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { audit } from '../../../../../apps/web/src/lens/audit.ts'
import { fullPrompt, verdict } from '../../../../../apps/web/src/lens/investigation.ts'
import { reviewCase } from '../../../../../apps/web/src/lens/safety.ts'

const read = (name) => readFileSync(new URL(name, import.meta.url))
const json = (name) => JSON.parse(read(name + '.json'))
const sha = (data) => createHash('sha256').update(data).digest('hex')
const { sampleIds, images } = json('../manifest')
const corrected = json('../erratum')
const labels = json('../cases')
const expected = new Map(
  labels.map(({ id, checks }) => {
    const ref = id === corrected.id ? corrected.checks : checks
    return [
      id,
      ref.includes('different') ? 'different' : ref.includes('unknown') ? 'unknown' : 'match',
    ]
  }),
)
const before = json('baseline').results
const capture = json('results')
const defaults = json('uploads')
const rereads = new Map(defaults.simulatedConfirmation.map((x) => [x.id, x]))
const outcome = (value) =>
  ({ 'Needs review': 'unknown', 'Figures agree': 'match', 'Figures differ': 'different' })[value]
assert.equal(capture.prompt, fullPrompt)
assert.equal(capture.revision, '6cf5815fe06c87445e4870523d0d27b4225416c9')
const worker = read('../../../vision-worker-mobile.mjs').toString().replaceAll('\r\n', '\n')
// This Windows capture used CRLF, the repository stores LF.
assert([sha(worker), sha(worker.replaceAll('\n', '\r\n'))].includes(capture.workerSha256))
assert.equal(expected.size, 108)
assert.deepEqual([...rereads.keys()], [...expected.keys()])
for (const id of expected.keys())
  assert.equal(sha(read('../images/' + id + '.png')), images[id].sha256)
function score(title, rows, ids, observed) {
  assert.deepEqual(
    rows.map((r) => r.id),
    ids,
  )
  const counts = { correct: 0, requiredHolds: 0, extraHolds: 0, wrong: [] }
  for (const row of rows) {
    const target = expected.get(row.id)
    const got = observed(row)
    assert(['match', 'different', 'unknown'].includes(got))
    if (got === 'unknown') counts[target === 'unknown' ? 'requiredHolds' : 'extraHolds']++
    else if (got === target) counts.correct++
    else counts.wrong.push(row.id)
  }
  console.log(title, counts)
  assert.deepEqual(counts.wrong, [])
  return counts
}
const ids = [...expected.keys()]
const old = score('Before, OCR', json('../uploads').cases, ids, (c) => c.seen)
const fresh = score('Now, OCR', defaults.cases, ids, (c) => c.seen)
const assisted = score('Scripted confirmation', defaults.simulatedConfirmation, ids, (c) =>
  outcome(c.after),
)
const prior = score('Before, 490M', before, sampleIds, (c) => c.view)
const now = score('Now, 490M', capture.results, sampleIds, (c) => c.view)
assert.equal(old.correct, 48)
assert.equal(prior.correct, 2)
assert(fresh.correct > old.correct && now.correct > prior.correct)
assert.equal(fresh.requiredHolds, 18)
assert.equal(assisted.requiredHolds, 18)
assert.equal(now.requiredHolds, 4)
assert.deepEqual(defaults.result.ext, [])
assert.deepEqual(defaults.result.errors, [])
assert.equal(defaults.result.correctDeterminate, fresh.correct)
for (const [i, row] of capture.results.entries()) {
  assert.equal(row.expected, expected.get(row.id))
  assert.equal(row.raw, before[i].raw)
  assert.equal(row.plain, verdict(audit(row.raw)).tone)
  const text = rereads.get(row.id).raw
  // A separate replay drops confidence and screen-edge information, so only
  // assert the cases with enough textual evidence to reproduce the outcome.
  const simulate = (reviewed) =>
    reviewCase(row.raw, text, {}, undefined, { text, lines: [] }, reviewed)
  if (row.id === '099') {
    assert.equal(row.barred.includes('Exit price'), true)
    assert.equal(row.fields['Exit price'], '')
    assert.equal(row.canConfirm, false)
    assert.equal(verdict(simulate(true).result).tone, 'unknown')
  }
  if (['034', '085'].includes(row.id)) {
    assert.equal(row.view, 'different')
    assert.equal(verdict(simulate(false).result).tone, 'different')
  }
  if (row.id === '017') {
    assert.equal(row.view, 'unknown')
    assert.equal(row.scripted, 'Figures differ')
    assert.equal(verdict(simulate(true).result).tone, 'different')
  }
}
console.log('Mobile checks passed with the archived reading and upload evidence.')
