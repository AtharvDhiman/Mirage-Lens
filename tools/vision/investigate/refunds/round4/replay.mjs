// Local, deterministic and read-only unless an explicit first seal is requested.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { run } from './compare.mjs'
const dir = fileURLToPath(new URL('.', import.meta.url))
const path = (f) => resolve(dir, f)
const seal = process.argv.includes('--seal')
const file = (f) => readFileSync(path(f), 'utf8').replaceAll('\r\n', '\n')
const hash = (f) =>
  createHash('sha256')
    .update(f.endsWith('.png') ? readFileSync(path(f)) : file(f))
    .digest('hex')
const emit = (f, text) => {
  if (seal) writeFileSync(path(f), text, { flag: 'wx' })
  else
    assert.equal(
      hash(f),
      createHash('sha256').update(text).digest('hex'),
      'Different recomputation ' + f,
    )
}
const json = (data) => JSON.stringify(data, null, 2) + '\n'
const sources = [
  'apps/web/src/lens/ocr.ts',
  'apps/web/src/lens/refund/Refund.tsx',
  'apps/web/src/lens/ocrPixels.ts',
  'apps/web/src/lens/file.ts',
  'tools/vision/vision-worker-mobile.mjs',
  'tools/vision/vision-worker.mjs',
  'package-lock.json',
  'vite.config.ts',
  ...'beneficiary clauses currency evaluate layout money parse parse-v1 prompts reconcile report routing safety session types'
    .split(' ')
    .map((n) => 'apps/web/src/lens/refund/' + n + '.ts'),
]
const records = ['captures', 'regression'].flatMap((d) =>
  readdirSync(path(d))
    .sort()
    .map((f) => {
      assert.match(f, /^(assisted|vision|ocr)-\d{2}\.json$/)
      return d + '/' + f
    }),
)
const all = [
  'DESIGN.md',
  'fixtures.freeze.json',
  'capture.mjs',
  'compare.mjs',
  '../round3/scoring.mjs',
  '../round3/score.mjs',
  ...readdirSync(path('overlays'))
    .sort()
    .map((n) => 'overlays/' + n),
  'acquisition.json',
  'summary.json',
  'regression.json',
  'RESULTS.md',
  ...records,
  ...sources.map((f) => '../../../../../' + f),
]
const hashes = () => Object.fromEntries(all.map((f) => [f, hash(f)]))
if (!seal)
  assert.deepEqual(hashes(), JSON.parse(file('evidence.json')).sha256, 'Changed reading or code')
const fresh = run(path('captures'))
const previous = run(path('regression'), true)
const old = JSON.parse(file('../round3/summary.json'))
function readable(x) {
  return x.resolved + '/' + x.readable
}
const seconds = (n) => (n == null ? '—' : (n / 1000).toFixed(2))
const codes = (ids) => (ids.length ? ids.join(', ') : '—')
function row(name, a) {
  const t = a.timing
  return (
    '| ' +
    [
      name,
      a.correct + '/' + a.n,
      a.strict + '/' + a.n,
      readable(a),
      a.correctHolds + '/' + a.ambiguous,
      a.extraHolds.length,
      a.falseExact.length,
      a.unsupportedExact.length,
      a.failed.length,
      seconds(t?.packets.median),
      seconds(t?.packets.p95),
      t?.calls ?? '—',
    ].join(' | ') +
    ' |'
  )
}
const table = (r) =>
  [
    '| Reader | Decision | Strict | Readable | Required holds | Extra holds | False exact | Unsupported exact | Failures | Median s | p95 s | Calls |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...Object.entries(r.arms).map(([k, v]) => row(k, v)),
  ].join('\n')
function outcome(p) {
  return (
    p.state +
    ' ' +
    (p.gap === null ? 'held' : p.gap) +
    ' ' +
    (p.strict ? '✓' : p.correct ? 'decision only' : 'miss')
  )
}
function pairing(name, p) {
  return (
    name +
    ' · ' +
    p.wins +
    ' wins (' +
    codes(p.wonIds) +
    '), ' +
    p.losses +
    ' losses (' +
    codes(p.lostIds) +
    '), ' +
    p.ties +
    ' ties, ' +
    p.unpaired.length +
    ' incomplete. Strict wins ' +
    codes(p.strictWins) +
    '. Strict losses ' +
    codes(p.strictLosses) +
    '. Two-sided exact sign p = ' +
    p.signP.toFixed(4) +
    ' for decisions and ' +
    p.strictSignP.toFixed(4) +
    ' for strict evidence.'
  )
}
const latency = (r) =>
  Object.entries(r.arms)
    .filter(([, a]) => a.timing)
    .map(([name, a]) => {
      const t = a.timing
      return (
        '| ' +
        name +
        ' | ' +
        [t.first, t.called, t.skipped, t.firstInWorker, t.reusedWorker, t.setup]
          .map((s) => seconds(s.median) + ' / ' + seconds(s.p95) + ' (' + s.n + ')')
          .join(' | ') +
        ' |'
      )
    })
    .join('\n')
const report = [
  '# Fourth comparison · fictional refunds',
  '',
  'Read the [protocol](DESIGN.md), [case labels](manifest.json), [raw observations](captures/), [machine-readable results](summary.json), [environment](acquisition.json) and [earlier case replay](regression.json). Amounts below are signed gaps in paise. A negative gap is an excess. A check mark requires the decision, approval, credited subtotal and posting links. The hold metric requires a justified review with no gap. Unsupported exact includes a missing or wrong link even if the final amount looks right.',
  '',
  '## Forty new cases',
  '',
  table(fresh),
  '',
  pairing('Assisted against independent OCR', fresh.paired),
  '',
  pairing('Assisted against the same observations with answers disabled', fresh.disabledPairs),
  '',
  'The second comparison removes visual answers only, preserving the exact OCR, word positions, pixel checks, cell rereads, ledger and page order. This is deterministic replay. It has no live timing or extra model calls. Independent OCR and assisted inputs match on ' +
    fresh.cases.filter((c) => c.identicalOcr).length +
    '/40 packets. No human edits were scored. The data is a small project-authored test, clustered by design. The sign tests are descriptive.',
  '',
  'Image-only transcripts came from the real 490M worker before the extra confirmation rule. The current reader recomputes all groups from those unedited answers. The earlier on-screen decision is retained inside each image-only capture. With the confirmation rule removed, current parsing would yield ' +
    fresh.visionWithoutConfirmationPolicy.correct +
    '/40 decisions, ' +
    fresh.visionWithoutConfirmationPolicy.strict +
    '/40 strict and ' +
    fresh.visionWithoutConfirmationPolicy.falseExact.length +
    ' false exact. This diagnostic is not a user action.',
  '',
  ...Object.entries(fresh.strata).flatMap(([name, s]) => [
    '### ' + name,
    '',
    table({ arms: Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'paired')) }),
    '',
  ]),
  '### Case detail',
  '',
  '| ID and truth | OCR | Assisted | Vision only | Disabled | Visual calls |',
  '|---|---|---|---|---|---:|',
  ...fresh.cases.map(
    (c) =>
      '| ' +
      [
        '[' +
          c.id +
          '](captures/assisted-' +
          c.id +
          '.json) ' +
          c.expected.state +
          ' ' +
          (c.expected.gap ?? 'held'),
        '[' + outcome(c.ocr) + '](captures/ocr-' + c.id + '.json)',
        outcome(c.assisted),
        '[' + outcome(c.vision) + '](captures/vision-' + c.id + '.json)',
        outcome(c.disabled),
        c.visualCalls,
      ].join(' | ') +
      ' |',
  ),
  '',
  '## Same 30 earlier packets',
  '',
  'The prior OCR and assisted readers each scored 26 decisions and 24 strict matches. Original timings were ' +
    seconds(old.arms.ocr.latencyMs.all.p50) +
    ' s median for OCR and ' +
    seconds(old.arms.assisted.latencyMs.all.p50) +
    ' s for assisted review. These inputs were used during development. Performance on this set is regression evidence.',
  '',
  table(previous),
  '',
  '| Case | Old OCR | Current OCR | Old assisted | Current assisted |',
  '|---|---|---|---|---|',
  ...previous.cases.map(
    (c) =>
      '| ' +
      [
        c.id,
        outcome(c.before.ocr),
        '[' + outcome(c.ocr) + '](regression/ocr-' + c.id + '.json)',
        outcome(c.before.assisted),
        '[' + outcome(c.assisted) + '](regression/assisted-' + c.id + '.json)',
      ].join(' | ') +
      ' |',
  ),
  '',
  '## Latency',
  '',
  'Median / p95 seconds (n). The end-to-end clock starts at the upload event and ends at a stable heading. First output can be provisional. A cold worker starts with cached weights where available. Warm calls reuse a worker inside one open case. Setup measures time to the reading progress event. Page heap figures in the raw JSON exclude native and worker memory. Neither total RAM cost nor cold download speed can be inferred from this experiment. The last two rows report earlier packets run again.',
  '',
  '| Reader | First output | Cases with calls | Without calls | Cold worker | Reused worker | Initialization |',
  '|---|---|---|---|---|---|---|',
  latency(fresh),
  latency(previous),
  '',
].join('\n')

for (const [tag, r] of Object.entries({ fresh, previous })) {
  for (const [name, a] of Object.entries(r.arms)) {
    console.log(tag, row(name, a))
    assert.equal(a.failed.length, 0, 'Investigate a failed reading before publishing')
    assert.equal(a.unsupportedExact.length, 0, 'Unsafe automatic match in ' + tag + ' ' + name)
    assert.equal(a.falseExact.length, 0, 'Incorrect clearance in ' + tag + ' ' + name)
  }
}
emit('summary.json', json(fresh))
emit('regression.json', json(previous))
emit('RESULTS.md', report)
if (seal) emit('evidence.json', json({ sha256: hashes() }))
console.log('Verified', records.length, 'original captures, both controls and score tables.')
