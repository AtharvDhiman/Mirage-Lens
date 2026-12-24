// Fresh renamed OCR packet pass, compared without machine-dependent timings.
// Only synthetic downloads from the capture harness are admissible.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { readCaptures } from './score.mjs'
const home = fileURLToPath(new URL('.', import.meta.url))
const hash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const project = ({ id, arm, docs, events, result, heading, report }) => {
  assert.equal(arm, 'ocr')
  return {
    id,
    images: docs.map((d) => d.digest),
    raw: hash(docs.map((d) => d.read)),
    decision: hash({ events, result, heading, report }),
  }
}
const expected = readCaptures(resolve(home, 'captures'))
  .filter((p) => p.arm === 'ocr')
  .map(project)
assert.equal(expected.length, 30)
const dir = process.argv[2]
let observed
if (dir) {
  const current = readCaptures(resolve(dir))
  observed = current.map(project)
  assert.deepEqual(observed, expected)
  if (process.argv[3])
    writeFileSync(process.argv[3], JSON.stringify(observed, null, 2) + '\n', { flag: 'wx' })
} else {
  observed = JSON.parse(readFileSync(resolve(home, 'renamed.json')))
  assert.deepEqual(observed, expected)
}
console.log(
  'Renamed inputs matched all 30 original packets for OCR, event, heading, ledger and report digests.',
)
