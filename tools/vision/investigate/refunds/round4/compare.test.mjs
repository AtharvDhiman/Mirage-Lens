import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { comparison, fixtureCheck, signTest, spread } from './compare.mjs'
import { score } from '../round3/scoring.mjs'
const m = fixtureCheck()
test('two disjoint splits and frozen readable, challenge and review strata', () => {
  assert.equal(new Set(m.cases.map((c) => c.id)).size, 40)
  assert.equal(new Set(m.cases.map((c) => c.family)).size, 8)
  assert.equal(m.cases.filter((c) => c.expected.state === 'review').length, 10)
  assert.equal(m.pages.unique, 83)
  assert.equal(new Set([...m.mixedIds, ...m.challengeIds]).size, 40)
})
test('missing, edited, cancelled and failed records do not improve the score', () => {
  const absent = score([], m)
  assert.equal(absent.arms.ocr.failed.length, 40)
  assert.equal(absent.arms.assisted.correct, 0)
  const a = JSON.parse(readFileSync(new URL('captures/ocr-01.json', import.meta.url)))
  for (const k of [{ corrections: 1 }, { cancelled: true }, { failure: 'read failed' }]) {
    const r = score([{ ...a, ...k }], m)
    assert.equal(r.arms.ocr.correct, 0)
    assert.equal(r.arms.ocr.failed.length, 40)
  }
})
test('unmatched, altered or edited records are rejected by the release replay', () => {
  const read = (name) => JSON.parse(readFileSync(new URL('captures/' + name, import.meta.url)))
  const a = read('ocr-01.json')
  assert.throws(() => comparison([a], m), /Incomplete comparison/)
  a.report.groups[0].credited += 1
  assert.throws(() => comparison([a], m, false, true), /report/)
  const b = read('vision-01.json')
  b.docs[0].read.vision += ' invented'
  assert.throws(() => comparison([b], m, false, true), /Unpaired model answer/)
  const c = read('assisted-01.json')
  c.docs[0].digest = 'changed'
  assert.throws(() => comparison([c], m, false, true), /Packet inputs/)
})
test('nearest-rank p95 and paired evidence test stay defined on ties and missing measurements', () => {
  assert.deepEqual(spread([1, 7, null, 5, 3]), { n: 4, median: 4, p95: 7 })
  assert.deepEqual(spread([]), { n: 0, median: null, p95: null })
  assert.equal(signTest(0, 0), 1)
  assert.equal(signTest(0, 6), 1 / 32)
  assert.equal(signTest(4, 1), signTest(1, 4))
})
