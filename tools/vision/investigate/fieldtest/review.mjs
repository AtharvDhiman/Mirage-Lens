// Post-hoc safety replay. It cannot estimate human performance.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { reviewCase } from '../../../../apps/web/src/lens/safety.ts'
import { verdict } from '../../../../apps/web/src/lens/investigation.ts'
const get = (name) => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url), 'utf8'))
const cases = get('cases'),
  erratum = get('erratum'),
  rows = get('ocr').results
for (const reviewed of [false, true]) {
  const counts = { correctDecisions: 0, neededHolds: 0, extraHolds: 0 }
  for (const spec of cases) {
    const text = rows[spec.id].raw
    const result = reviewCase(text, '', {}, undefined, { text, lines: [] }, reviewed).result
    const seen = verdict(result).tone
    const checks = spec.id === erratum.id ? erratum.checks : spec.checks
    const expected = checks.includes('different')
      ? 'different'
      : checks.includes('unknown')
        ? 'unknown'
        : 'match'
    if (seen === 'unknown') counts[expected === 'unknown' ? 'neededHolds' : 'extraHolds']++
    else {
      assert.equal(seen, expected, 'Incorrect definitive verdict for ' + spec.id)
      counts.correctDecisions++
    }
    if (spec.id === '017' || spec.id === '052') assert.equal(seen, 'unknown')
  }
  assert.deepEqual(
    counts,
    reviewed
      ? { correctDecisions: 77, neededHolds: 18, extraHolds: 13 }
      : { correctDecisions: 59, neededHolds: 18, extraHolds: 31 },
  )
  console.log(reviewed ? 'Simulated confirmation' : 'Before confirmation', counts)
}
const demo = get('cent')
assert.deepEqual(demo.ocr, rows['017'])
assert.deepEqual(demo.browser, get('browser').results['017'])
assert.equal(
  verdict(
    reviewCase(
      demo.browser.raw,
      demo.ocr.raw,
      {},
      undefined,
      { text: demo.ocr.raw, lines: [] },
      false,
    ).result,
  ).tone,
  'unknown',
)
assert.equal(
  verdict(
    reviewCase(
      demo.browser.raw,
      demo.ocr.raw,
      {},
      undefined,
      { text: demo.ocr.raw, lines: [] },
      true,
    ).result,
  ).tone,
  'different',
)
console.log('One-cent comparison reproduced. Original transcripts verified.')
