// The same app code sees both unedited transcripts. Targets are used only to
// score its output, and never enter classification or either recognition step.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { audit } from '../../../../apps/web/src/lens/audit.ts'

const here = dirname(fileURLToPath(import.meta.url))
const input = process.argv[2] ? resolve(process.argv[2]) : here
const load = (path) => JSON.parse(readFileSync(path, 'utf8'))
const targets = load(resolve(here, 'targets.json'))
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
for (const file of ['desktop', 'ocr']) {
  const data = load(resolve(input, file + '.json'))
  const counts = {
    targetFields: 0,
    tokensPresent: 0,
    completeValues: 0,
    correctFields: 0,
    expectedChecks: 0,
    unresolved: 0,
    incorrectChecks: 0,
  }
  assert.deepEqual(Object.keys(data.results).sort(), Object.keys(targets).sort())
  if (file === 'desktop') {
    const base = load(resolve(here, '../run.json'))
    assert.equal(data.sha256, base.weightsSha256)
    assert.equal(data.revision, base.revision)
    assert.equal(data.prompt, base.prompts.transcribe)
  }
  console.log(data.name)
  for (const [key, test] of Object.entries(targets)) {
    const { pngSha256, raw } = data.results[key]
    assert.equal(hash(readFileSync(resolve(here, key + '.png'))), pngSha256, key + ' image changed')
    const outcome = audit(raw)
    const errors = []
    const visible = raw.match(/\$[\d,]+\.\d{2}(?!\d)/g) ?? []
    for (const [id, expected] of Object.entries(test.values)) {
      counts.targetFields++
      const token = visible.indexOf(expected)
      if (token >= 0) {
        visible.splice(token, 1)
        counts.tokensPresent++
      }
      const actual = outcome.fields.find((field) => field.key === id)?.value ?? ''
      if (/^\$\d+\.\d{2}$/.test(actual)) counts.completeValues++
      if (actual === expected) counts.correctFields++
      else errors.push({ field: id, expected, actual })
    }
    const status = outcome.checks.length === 1 ? outcome.checks[0].status : 'unknown'
    if (status === 'unknown') counts.unresolved++
    else if (outcome.kind === test.kind && status === test.check) counts.expectedChecks++
    else counts.incorrectChecks++
    console.log(key, outcome.kind, status, '· expected', test.check, JSON.stringify(errors))
  }
  console.log(JSON.stringify(counts))
}
