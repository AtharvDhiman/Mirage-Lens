// The fourth study is sealed. These images are now regression inputs.
// Never compare a saved model transcript with the wall time of a fresh read.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { run, spread } from '../round4/compare.mjs'
const root = fileURLToPath(new URL('.', import.meta.url))
const captures = process.argv[2] ? resolve(process.argv[2]) : join(root, 'captures')
const known = JSON.parse(readFileSync(join(root, '../round4/summary.json')))
const names = Array.from({ length: 40 }, (_, i) => String(i + 1).padStart(2, '0'))
const files = names.flatMap((id) => ['ocr-' + id + '.json', 'assisted-' + id + '.json']).sort()
const record = (base, file) => JSON.parse(readFileSync(join(base, file)))
const digest = (base, name) =>
  createHash('sha256')
    .update(readFileSync(join(base, name), 'utf8').replaceAll('\r\n', '\n'))
    .digest('hex')
const write = (name, body) =>
  writeFileSync(join(root, name), JSON.stringify(body, null, 2) + '\n', { flag: 'wx' })
const seal = process.argv.includes('--seal')
const packaged = captures === join(root, 'captures')
assert(!seal || packaged)
assert.deepEqual(
  readdirSync(captures)
    .filter((f) => /^(ocr|assisted|vision|baseline|gpu)-/.test(f))
    .sort(),
  files,
)
const filtered = run(captures, false, true)
const { ocr, assisted, disabled } = filtered.arms
for (const arm of [ocr, assisted, disabled]) {
  assert.equal(arm.n, 40)
  for (const list of [arm.failed, arm.missing, arm.falseExact, arm.unsupportedExact])
    assert.deepEqual(list, [])
}
assert(
  filtered.cases.every((c) => c.identicalOcr),
  'Mismatched OCR evidence in paired captures',
)
assert.equal(filtered.paired.n, 40)
assert.equal(filtered.disabledPairs.n, 40)
const changes = filtered.cases.flatMap((c, i) =>
  c.assisted.strict === known.cases[i].assisted.strict
    ? []
    : [{ id: c.id, before: known.cases[i].assisted, after: c.assisted }],
)
const previousDir = join(root, 'before')
const ids = ['06', '07', '13', '19', '21', '25', '29', '33', '38', '39']
const old = ids.map((id) => record(previousDir, 'assisted-' + id + '.json'))
const fresh = ids.map((id) => record(captures, 'assisted-' + id + '.json'))
for (const [i, p] of old.entries()) {
  assert.equal(p.id, ids[i])
  assert.equal(p.arm, 'assisted')
  assert.deepEqual(
    p.docs.map((d) => d.digest),
    fresh[i].docs.map((d) => d.digest),
  )
  assert.equal(p.corrections, 0)
  assert(!p.cancelled && !p.failure)
}
const status = ids.filter((_, i) =>
  old[i].docs.some((d) => d.read.visual?.some((v) => v.kind === 'status')),
)
function stats(readings) {
  const measured = readings.filter((p) => status.includes(p.id))
  const calls = measured.flatMap((p) => p.calls)
  return {
    totalCalls: readings.flatMap((p) => p.calls).length,
    elapsedMs: spread(readings.map((p) => p.elapsedMs)),
    statusPixels: calls.reduce((n, c) => n + c.width * c.height, 0),
    statusWorkerMs: spread(calls.map((c) => c.ms)),
    statusEndToEndMs: spread(measured.map((p) => p.elapsedMs)),
  }
}
const summary = {
  scope:
    'Previously seen fictional images. Two fresh readers and a matched replay with visual responses withheld.',
  comparisons: { ocr, assisted, disabled },
  paired: filtered.paired,
  disabledPairs: filtered.disabledPairs,
  changes,
  timingComparison: { ids, status, before: stats(old), after: stats(fresh) },
  cases: filtered.cases.map(({ id, expected, ocr, assisted, disabled, visualCalls }) => ({
    id,
    expected,
    ocr,
    assisted,
    disabled,
    visualCalls,
  })),
}
console.log(
  'Strict matches',
  { ocr: ocr.strict, assisted: assisted.strict, disabled: disabled.strict },
  'Assisted misses',
  assisted.strictMisses,
)
console.log(
  'Changed from original study',
  changes.map((c) => c.id),
  'Execution',
  summary.timingComparison,
)
if (packaged) {
  const paths = [
    ...files.map((f) => 'captures/' + f),
    'captures/acquisition.json',
    'before/acquisition.json',
    ...ids.map((id) => 'before/assisted-' + id + '.json'),
    '../round4/evidence.json',
    '../round4/compare.mjs',
    '../round4/capture.mjs',
    ...[
      '../ocr.ts',
      'currency.ts',
      'session.ts',
      'routing.ts',
      'reconcile.ts',
      'report.ts',
      'practice.ts',
      'Refund.tsx',
      'Viewer.tsx',
      'Pilot.tsx',
    ].map((p) => '../../../../../apps/web/src/lens/refund/' + p),
  ]
  // The last UI-only wording pass came after acquisition. Preserve the original source, too.
  const hashes = Object.fromEntries(
    paths.map((f) => [f, digest(root, f.endsWith('/Refund.tsx') ? 'captured-ui.tsx.txt' : f)]),
  )
  assert.equal(
    digest(root, '../../../../../apps/web/src/lens/refund/Refund.tsx'),
    record(root, 'release-ui.json').sha256,
    'Release UI changed',
  )
  if (seal) {
    write('summary.json', summary)
    write('integrity.json', hashes)
  } else {
    assert.deepEqual(record(root, 'integrity.json'), hashes, 'Follow-up files changed')
    assert.deepEqual(
      record(root, 'summary.json'),
      JSON.parse(JSON.stringify(summary)),
      'Recomputed comparison changed',
    )
    assert.equal(assisted.strict, 40, 'A known case regressed')
  }
}
