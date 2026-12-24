// Current evaluations are separate from the frozen v3 workflow.
// Neither the original manifest nor any labels are passed to the production reader.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { score } from '../round3/scoring.mjs'
import { readCaptures, checkedManifest } from '../round3/score.mjs'
import { engines, transcript } from '../../../../../apps/web/src/lens/refund/prompts.ts'
import {
  callLimit,
  questions,
  rowVersion,
  plan,
} from '../../../../../apps/web/src/lens/refund/routing.ts'
globalThis.document ??= { baseURI: 'http://localhost/' }
const { evaluate } = await import('../../../../../apps/web/src/lens/refund/evaluate.ts')
const { extractReading } = await import('../../../../../apps/web/src/lens/refund/currency.ts')
const { reconcile } = await import('../../../../../apps/web/src/lens/refund/reconcile.ts')
const root = fileURLToPath(new URL('.', import.meta.url))
const bytes = (path) => readFileSync(resolve(root, path))
const json = (path) => JSON.parse(bytes(path))
const clone = (data) => JSON.parse(JSON.stringify(data))
const sha = (data) => createHash('sha256').update(data).digest('hex')
const textHash = (path) => sha(bytes(path).toString().replaceAll('\r\n', '\n'))
const freeze = '121a0aaa003917d1c051c61da7c86317243c5034381c79e038ba8ae4312b916e'
export function fixtureCheck() {
  assert.equal(textHash('fixtures.freeze.json'), freeze, 'Round 4 fixtures changed')
  const locks = json('fixtures.freeze.json').sha256
  for (const [path, digest] of Object.entries(locks))
    assert.equal(textHash(path), digest, 'Changed ' + path)
  const seen = new Set()
  for (const prefix of ['dev/', '']) {
    const m = json(prefix + 'manifest.json')
    assert.equal(m.round, 4)
    assert.equal(m.cases.length, prefix ? 8 : 40)
    assert.deepEqual(
      m.cases.map(({ id, files }) => ({ id, files })),
      json(prefix + 'groups.json'),
    )
    assert.deepEqual(
      Object.keys(m.images).sort(),
      [...new Set(m.cases.flatMap((c) => c.files))].sort(),
    )
    for (const [file, i] of Object.entries(m.images)) {
      assert(!seen.has(i.sha256), 'Shared image crosses the split')
      seen.add(i.sha256)
      const b = bytes(file)
      assert.equal(sha(b), i.sha256, file)
      assert.equal(b.readUInt32BE(16), i.width)
      assert.equal(b.readUInt32BE(20), i.height)
    }
  }
  return json('manifest.json')
}
const same = (a, b, label) => assert.deepEqual(clone(a), clone(b), label)
function evalPacket(p, docs, kind) {
  const { rows, result, summary } = evaluate(docs)
  const data = clone({
    ...p,
    docs,
    result,
    events: rows.map((r) => r.event),
    layout: rows.map((r) => r.layout ?? null),
    report: JSON.parse(summary.json),
  })
  if (kind === 'fresh') {
    for (const key of ['result', 'events', 'layout', 'report'])
      same(data[key], p[key], p.id + ' ' + p.arm + ' ' + key)
  } else {
    delete data.heading
    if (kind === 'control') {
      data.arm = 'ocr'
      data.calls = []
      delete data.elapsedMs
      delete data.firstMs
    }
  }
  return data
}
function withoutVision(doc) {
  const { visual: _visual, ...read } = doc.read
  return { ...doc, stats: undefined, read: { ...read, source: 'ocr', version: 'Tesseract 7' } }
}
function checkPacket(p, m) {
  const { id, arm, docs, calls } = p
  const spec = m.cases.find((c) => c.id === id)
  assert(spec)
  assert.equal(p.corrections, 0)
  assert(p.firstMs >= 0 && p.elapsedMs >= p.firstMs)
  same(
    docs.map((d) => d.digest),
    spec.files.map((path) => m.images[path].sha256),
    'Packet inputs ' + id,
  )
  assert(calls.every((c) => Number.isFinite(c.ms) && c.ms >= 0 && c.width > 0 && c.height > 0))
  if (arm === 'ocr') assert.equal(calls.length, 0)
  if (arm === 'assisted') assert(calls.length <= callLimit)
  const unused = [...calls]
  function take(raw, prompt, cropped) {
    const c = unused.shift()
    assert(
      c && c.prompt === prompt && c.raw === raw && c.cropped === cropped,
      'Unpaired model answer ' + arm + ' ' + id,
    )
  }
  const top = (d) => Math.max(0, ...d.stats.routes.map((r) => r.priority))
  const ordered =
    arm === 'assisted' && !p.failure ? [...docs].sort((a, b) => top(b) - top(a)) : docs
  for (const d of ordered) {
    const r = d.read
    if (d.error) continue
    if (!p.failure && d.stats) {
      assert.equal(d.stats.hits, 0)
      assert.equal(d.stats.calls, arm === 'vision' ? 1 : (r.visual?.length ?? 0))
    }
    if (arm === 'ocr') assert(!r.visual && !r.vision && r.source === 'ocr')
    if (arm === 'vision') {
      assert(!r.raw && !r.lines && !r.visual && r.source === 'vision')
      assert.equal(r.version, engines.mobile)
      if (!d.fullCached) take(r.vision, transcript, false)
    }
    if (arm === 'assisted') {
      assert(!r.vision && !r.focus)
      const pre = withoutVision(d).read
      const planned = plan(extractReading(d.id, pre), pre)
      for (const q of r.visual ?? []) {
        const route = planned.find((x) => x.identity === q.identity)
        assert(route?.priority, 'Unrequested answer ' + id)
        assert.equal(route.kind, q.kind)
        same([route.region, route.header], [q.region, q.header], id + ' crop alignment')
        assert.equal(q.version, engines.mobile + ' ' + rowVersion)
        assert.equal(q.prompt, questions[q.kind])
        if (!q.cached) take(q.raw, q.prompt, true)
      }
    }
  }
  if (!p.failure) assert.equal(unused.length, 0)
  // Image-only uses the independent real pixel transcripts captured first.
  // Reconciliation always runs through the current reviewer. Keep old UI
  // results and timings on disk so changes in safety policy are auditable.
  return evalPacket(p, docs, arm === 'vision' ? 'transcript' : 'fresh')
}
export function signTest(a, b) {
  const n = a + b,
    k = Math.min(a, b)
  let term = 1,
    sum = 1
  for (let j = 1; j <= k; j++) {
    term = (term * (n - j + 1)) / j
    sum += term
  }
  return Math.min(1, (2 * sum) / 2 ** n)
}
export function spread(ms) {
  const a = ms.filter(Number.isFinite).sort((a, b) => a - b),
    n = a.length
  return {
    n,
    median: n ? (a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2 : null,
    p95: n ? a[Math.ceil(0.95 * n) - 1] : null,
  }
}
function timing(all) {
  const calls = all.flatMap((p) => p.calls)
  const subset = all.filter((p) => p.calls.length)
  const cold = calls.filter((c) => c.workerCold),
    warm = calls.filter((c) => !c.workerCold)
  return {
    calls: calls.length,
    packets: spread(all.map((p) => p.elapsedMs)),
    first: spread(all.map((p) => p.firstMs)),
    called: spread(subset.map((p) => p.elapsedMs)),
    skipped: spread(all.filter((p) => !p.calls.length).map((p) => p.elapsedMs)),
    firstInWorker: spread(cold.map((c) => c.ms)),
    reusedWorker: spread(warm.map((c) => c.ms)),
    setup: spread(cold.map((c) => c.setupMs)),
    pageHeapAfter: spread(calls.map((c) => c.heapAfter)),
  }
}
function arm(a, all, offline = false) {
  const {
    n,
    correct,
    strict,
    readable,
    resolved,
    ambiguous,
    correctHolds,
    errors,
    failed,
    missing,
    incorrect,
    strictMisses,
    corrections,
  } = a
  return {
    n,
    correct,
    strict,
    readable,
    resolved,
    ambiguous,
    correctHolds,
    extraHolds: errors.unnecessaryHold,
    falseExact: errors.incorrectClearance,
    unsupportedExact: errors.unsupportedClearance,
    falseAlert: errors.falseAlert,
    failed,
    missing,
    incorrect,
    strictMisses,
    corrections,
    ...(offline ? {} : { timing: timing(all) }),
  }
}
const compact = (p) => ({
  state: p.state,
  gap: p.gap,
  approved: p.approved,
  credited: p.credited,
  links: p.links,
  correct: p.correct,
  strict: p.strict,
  failure: p.failure,
  issues: p.issues,
})
function pairs(p) {
  return {
    ...p,
    signP: signTest(p.wins, p.losses),
    strictSignP: signTest(p.strictWins.length, p.strictLosses.length),
  }
}
const details = (r, mode) => compact(r[mode])
export function comparison(raw, m, regression = false, partial = false) {
  const modes = regression ? ['ocr', 'assisted'] : ['ocr', 'assisted', 'vision']
  const expected = m.cases.flatMap((c) => modes.map((mode) => mode + '-' + c.id)).sort()
  if (!partial) same(raw.map((p) => p.arm + '-' + p.id).sort(), expected, 'Incomplete comparison')
  const runs = raw.map((p) => checkPacket(p, m))
  const straight = score(runs, m)
  const side = runs.filter((p) => p.arm === 'assisted')
  const controls = side.map((p) => evalPacket(p, p.docs.map(withoutVision), 'control'))
  const off = score([...controls, ...side], m)
  const pre = runs
    .filter((p) => p.arm === 'vision')
    .map((p) => {
      const events = p.events.map(({ needsVerification: _needsVerification, ...e }) => e)
      return { ...p, events, result: reconcile(events), report: undefined }
    })
  const initial = score(pre, m)
  const out = {
    arms: {},
    paired: pairs(straight.pairs.assistedVsOcr),
    disabledPairs: pairs(off.pairs.assistedVsOcr),
    strata: {},
    cases: [],
  }
  for (const mode of modes)
    out.arms[mode] = arm(
      straight.arms[mode],
      raw.filter((p) => p.arm === mode),
    )
  out.arms.disabled = arm(off.arms.ocr, [], true)
  if (!regression) out.visionWithoutConfirmationPolicy = arm(initial.arms.vision, [], true)
  for (const split of ['mixed', 'challenge']) {
    const by = straight.splits[split]
    out.strata[split] = {
      ...Object.fromEntries(modes.map((mode) => [mode, arm(by.arms[mode], [], true)])),
      disabled: arm(off.splits[split].arms.ocr, [], true),
      paired: by.pairs.assistedVsOcr,
    }
  }
  const old = regression ? json('../round3/summary.json') : null
  for (const [i, c] of straight.cases.entries()) {
    const a = side.find((p) => p.id === c.id)
    const o = raw.find((p) => p.id === c.id && p.arm === 'ocr')
    const seen =
      a &&
      o &&
      a.docs.every((d, j) =>
        ['raw', 'lines', 'cells', 'rupeeLines', 'maskedLines'].every(
          (k) => JSON.stringify(d.read[k]) === JSON.stringify(o.docs[j].read[k]),
        ),
      )
    const record = {
      id: c.id,
      expected: c.expected,
      identicalOcr: !!seen,
      visualCalls: a?.calls.length,
      changes: c.assistedChanges?.changes,
      ...Object.fromEntries(modes.map((mode) => [mode, details(c, mode)])),
      disabled: details(off.cases[i], 'ocr'),
    }
    if (old)
      record.before = {
        ocr: details(old.cases[i], 'ocr'),
        assisted: details(old.cases[i], 'assisted'),
      }
    else record.visionWithoutConfirmationPolicy = details(initial.cases[i], 'vision')
    out.cases.push(record)
  }
  return out
}
export function run(folder, regression = false, partial = false) {
  return comparison(
    readCaptures(folder),
    regression ? checkedManifest() : fixtureCheck(),
    regression,
    partial,
  )
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = process.argv[2]
  if (!folder || folder.startsWith('--'))
    throw Error(
      'Provide a fresh capture directory, optionally --regression --partial or --out=path',
    )
  const result = run(
    folder,
    process.argv.includes('--regression'),
    process.argv.includes('--partial'),
  )
  console.table(
    Object.entries(result.arms).map(([mode, a]) => ({
      mode,
      n: a.n,
      correct: a.correct,
      strict: a.strict,
      falseExact: a.falseExact.length,
      failed: a.failed.length,
    })),
  )
  const out = process.argv.find((s) => s.startsWith('--out='))?.slice(6)
  if (out) {
    assert(!existsSync(out))
    mkdirSync(out, { recursive: true })
    writeFileSync(resolve(out, 'summary.json'), JSON.stringify(result, null, 2) + '\n', {
      flag: 'wx',
    })
  }
}
