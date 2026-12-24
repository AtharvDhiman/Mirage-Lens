// Recompute from captured production readings. No network, no browser, no weights.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { checkedManifest, readCaptures } from './score.mjs'
import { score, md } from './scoring.mjs'
import { engines, transcript } from './original/lens/refund/prompts.ts'
import {
  plan,
  questions,
  rowVersion,
  callLimit,
} from './original/lens/refund/routing.ts'
const dir = fileURLToPath(new URL('.', import.meta.url))
const root = resolve(dir, '../../../../..')
const text = (path) => readFileSync(resolve(dir, path), 'utf8').replaceAll('\r\n', '\n')
const json = (path) => JSON.parse(text(path))
const normalize = (x) => JSON.parse(JSON.stringify(x))
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
// The shared image reader initializes asset URLs on import. No image APIs are
// used in a saved replay and no pixels are inferred a second time.
globalThis.document ??= { baseURI: 'http://localhost/' }
const { evaluate } = await import('./original/lens/refund/evaluate.ts')
const { extractReading } = await import('./original/lens/refund/currency.ts')
const legacy = await import('../legacy/lens/refund/currency.ts')
const { reconcile } = await import('../legacy/lens/refund/reconcile.ts')
const { report } = await import('../legacy/lens/refund/report.ts')
function original(docs) {
  const rows = docs.flatMap((d, i) => legacy.extractReading(d.id, d.read, {}, i))
  const events = rows.map((r) => r.event),
    result = reconcile(events)
  const source = {}
  for (const r of rows) {
    const read = docs[r.event.page].read
    source[r.event.id] = {
      version: read.version,
      reader: read.source,
      currencyChecked: r.trace.some(
        (t) => t.key === 'amount' && read.rupeeLines?.some((c) => c.line === t.line),
      ),
      changed: [],
    }
  }
  return { rows, result, summary: report(events, result, [], source) }
}

function repeat(p) {
  const message = p.arm + ' ' + p.id
  const { rows, result, summary } = (p.arm === 'baseline' ? original : evaluate)(p.docs)
  assert.deepEqual(normalize(rows.map((r) => r.event)), p.events, message + ' event')
  assert.deepEqual(normalize(rows.map((r) => r.layout ?? null)), p.layout, message + ' layout')
  assert.deepEqual(normalize(result), p.result, message + ' ledger')
  assert.deepEqual(JSON.parse(summary.json), p.report, message + ' export')
  assert.equal(p.corrections, 0)
  assert(p.elapsedMs >= p.firstMs && p.firstMs >= 0)
  if (p.arm === 'ocr') assert.equal(p.calls.length, 0)
  const engine = p.arm === 'gpu' ? engines.desktop : engines.mobile
  let count = 0
  for (const d of p.docs) {
    const r = d.read
    if (p.arm === 'vision') {
      assert(!r.raw && !r.lines && !r.visual)
      if (!d.error) {
        assert.equal(r.source, 'vision')
        assert.equal(r.version, engine)
        assert(p.calls.some((c) => !c.cropped && c.raw === r.vision && c.prompt === transcript))
      }
    }
    if (p.arm === 'ocr') assert(r.source === 'ocr' && !r.visual && !r.vision && !r.focus)
    if (p.arm === 'gpu' || p.arm === 'assisted') {
      assert(!r.vision && !r.focus)
      const input = { ...r, source: 'ocr', visual: undefined, incomplete: undefined }
      const proposed = plan(extractReading(d.id, input), input)
      if (!d.error) assert.equal(proposed.length, d.stats.routes.length)
      for (const check of r.visual ?? []) {
        const t = proposed.find((a) => a.identity === check.identity)
        assert(t?.priority)
        assert.equal(check.kind, t.kind)
        assert.deepEqual(check.region, t.region)
        assert.equal(check.prompt, questions[t.kind])
        assert.equal(check.version, engine + ' ' + rowVersion)
        if (!check.cached)
          assert(p.calls.some((c) => c.cropped && c.raw === check.raw && c.prompt === check.prompt))
      }
      count += d.stats?.calls ?? 0
    }
  }
  if (['gpu', 'assisted'].includes(p.arm)) {
    assert(count <= callLimit)
    if (!p.failure) assert.equal(count, p.calls.length)
    assert(p.calls.every((c) => c.cropped))
  }
  return {
    ...p,
    result,
    events: rows.map((r) => normalize(r.event)),
    report: JSON.parse(summary.json),
  }
}
// Paths in the signed-off comparison remain logical checkout paths. Only
// imports have moved. Compare their original bytes as well as the module used.
const snapshot = (p) => p.replace(/^(?:\.\.\/){5}apps\/web\/src\/lens\//, 'original/lens/')
assert.equal(sha(text('freeze.json')), '65fa2764f3ca573f024be260761807dbd213eb5b53134b8e3be7a651f2753998')
assert.equal(text('regressions.mjs').replaceAll('./original/lens/', '../../../../../apps/web/src/lens/'),text('original/regressions.mjs.txt'))
const pipeline = json('pipeline.json')
for (const [file, hash] of Object.entries(pipeline.sha256))
  assert.equal(
    sha(
      text(
        file === 'apps/web/src/lens/refund/refund.css'
          ? 'capture-refund.css'
          : file === 'apps/web/src/lens/refund/Viewer.tsx'
            ? 'capture-view.txt'
            : file.startsWith('apps/web/src/lens/') ? snapshot('../../../../../' + file) : resolve(root, file),
      ),
    ),
    hash,
    'Changed pipeline ' + file,
  )
const legacyFiles = [
  'ocr',
  'ocrPixels',
  'refund/parse',
  'refund/currency',
  'refund/types',
  'refund/money',
  'refund/prompts',
  'refund/reconcile',
  'refund/report',
].map((n) => '../legacy/lens/' + n + '.ts')
if (process.argv.includes('--partial')) {
  const folder = resolve(process.argv.at(-1))
  const raw = readCaptures(folder)
  for (const record of raw) repeat(record)
  console.log(raw.length, 'partial records reproduced. No labels or scores read.')
} else {
  const manifest = checkedManifest()
  const raw = readCaptures(resolve(dir, 'captures'))
  const seal = [
    'pipeline.json',
    'acquisition.json',
    ...readdirSync(resolve(dir, 'development-captures'))
      .sort()
      .map((n) => 'development-captures/' + n),
    'renamed.json',
    'capture-refund.css',
    'capture-view.txt',
    '../../../../../apps/web/src/lens/refund/Viewer.tsx',
    '../../../../../apps/web/src/lens/refund/refund.css',
    'regressions.mjs',
    'REGRESSIONS.md',
    'summary.json',
    'RESULTS.md',
    ...legacyFiles,
    ...readdirSync(resolve(dir, 'captures'))
      .sort()
      .map((file) => 'captures/' + file),
  ]
  const hashes = Object.fromEntries(seal.map((f) => [f, sha(text(f === 'regressions.mjs' ? 'original/regressions.mjs.txt' : snapshot(f)))]))
  const creating = process.argv.includes('--seal')
  if (!creating) assert.deepEqual(hashes, json('freeze.json').sha256, 'Evidence changed')
  assert.equal(
    raw.length,
    manifest.cases.length * 3 + manifest.gpuIds.length + manifest.timingIds.length,
  )
  for (const sample of raw) {
    const packet = manifest.cases.find((c) => c.id === sample.id)
    assert.deepEqual(
      sample.docs.map((d) => d.digest),
      packet.files.map((name) => manifest.images[name].sha256),
    )
  }
  const development = readCaptures(resolve(dir, 'development-captures'))
  assert.equal(development.length, 6)
  development.forEach(repeat)
  const all = raw.map(repeat)
  const result = score(all, manifest)
  assert.deepEqual(normalize(result), json('summary.json'), 'Saved vs replayed scores')
  assert.equal(md(result), text('RESULTS.md'), 'Changed scorecard')
  // No-model ablation. Use the very same OCR pixels/geometry and the pre-model
  // branch, with visual answers omitted. Routing itself never changes a field.
  for (const sample of raw.filter((r) => r.arm === 'assisted')) {
    const ocr = raw.find((p) => p.arm === 'ocr' && p.id === sample.id)
    const control = evaluate(
      sample.docs.map((d) => ({
        ...d,
        read: {
          ...d.read,
          source: 'ocr',
          visual: undefined,
          version: 'Tesseract 7',
          incomplete: undefined,
        },
      })),
    )
    assert.deepEqual(normalize(control.result), ocr.result, 'Ablation ledger ' + sample.id)
    assert.deepEqual(
      normalize(control.rows.map((r) => r.event)),
      ocr.events,
      'Ablation events ' + sample.id,
    )
    assert.deepEqual(JSON.parse(control.summary.json), ocr.report, 'Ablation report ' + sample.id)
  }
  if (creating)
    writeFileSync(
      resolve(dir, 'freeze.json'),
      JSON.stringify({ locked: new Date(), sha256: hashes }, null, 2) + '\n',
      { flag: 'wx' },
    )
  console.log(
    'Verified',
    all.length,
    'packet records with complete decisions, events, layouts, exports, routing and scores. Verified',
    manifest.cases.length,
    'same-read no-model controls.',
  )
}
