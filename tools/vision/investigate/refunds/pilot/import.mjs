// Read only deliberately returned records. Never print raw sessions, paths or parser errors.
import { readFileSync, lstatSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'

const ticks = z.number().int().min(0).max(86_400_000)
const common = {
  build: z.string().regex(/^(?:[a-f0-9]{40}|working)$/),
  session: z.string().regex(/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/),
}
const status = z.enum(['ready', 'stopped', 'scan-failed', 'model-failed', 'no-target'])
const engine = z.enum(['wasm-490m', 'webgpu-850m'])
const answer = z.enum(['match', 'wrong', 'pending', 'unclear']).nullable()
const arm = z.enum(['ocr', 'targeted'])
const difficulty = z.enum(['clear', 'skip', 'account', 'status', 'action', 'loading'])
const prior = z.enum(['first', 'seen', 'unsure'])
const source = z.enum(['independent', 'practice', 'automation'])
const visualProblem = (s) => s === 'model-failed' || s === 'no-target'
const record = z
  .object({
    answer,
    first: answer,
    difficulty,
    need: z.enum(['none', 'statement', 'posted', 'amount']).nullable(),
    changes: z.number().int().nonnegative().max(10000),
    status,
    arm,
    packet: z.union([z.literal(1), z.literal(2)]),
    loadMs: ticks,
    answerMs: ticks,
  })
  .strict()
  .refine((r) => {
    if (r.arm === 'ocr' && visualProblem(r.status)) return false
    if (!r.answer)
      return (
        !r.first &&
        !r.need &&
        !r.changes &&
        r.difficulty === 'skip' &&
        (r.status === 'stopped' || r.status === 'scan-failed')
      )
    return (
      !!r.first &&
      !!r.need &&
      r.status !== 'stopped' &&
      (r.changes !== 0 || r.answer === r.first) &&
      (r.changes !== 1 || r.answer !== r.first)
    )
  })
const session = z
  .object({
    ...common,
    schema: z.literal('mirage-refund-comparison-v2'),
    runtime: engine,
    source,
    prior,
    results: z.tuple([record, record]),
  })
  .strict()
  .refine(({ results: [a, b] }) => a.packet !== b.packet && a.arm !== b.arm)
const setup = z.enum(['android', 'iphone', 'desktop', 'emulated', 'automation'])
const check = z
  .object({
    packet: z.number().int().min(1).max(3),
    status,
    passed: z.boolean(),
    loadMs: ticks,
    visualMs: z.array(ticks).max(2),
  })
  .strict()
const device = z
  .object({
    ...common,
    source: setup,
    schema: z.literal('mirage-device-v1'),
    browser: z.enum(['edge', 'chrome', 'safari', 'firefox', 'other']),
    runtime: z.union([engine, z.literal('ocr')]),
    day: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine(
        (v) => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v + 'T'),
      ),
    checks: z.tuple([check, check, check]),
  })
  .strict()
  .refine((d) =>
    d.checks.every((c, i) => {
      if (
        c.packet !== [1, 3, 2][i] ||
        c.status === 'stopped' ||
        (c.status === 'scan-failed' && c.passed)
      )
        return false
      if (i !== 2 || d.runtime === 'ocr') return !visualProblem(c.status) && !c.visualMs.length
      if (c.status === 'ready') return c.visualMs.length === 2
      return c.status === 'model-failed' ? c.visualMs.length < 2 : c.visualMs.length === 0
    }),
  )
const by = (keys, make) => Object.fromEntries(keys.map((k) => [k, make(k)]))
const count = (arr, predicate) => arr.filter(predicate).length
function median(values) {
  const v = values.sort((a, b) => a - b)
  return v.length ? (v[Math.floor(v.length / 2)] + v[Math.floor((v.length - 1) / 2)]) / 2 : null
}
// Truth is kept outside the browser. The two study packets require a hold or a pending decision.
const correct = (r) => r.answer === (r.packet === 1 ? 'wrong' : 'pending')
const understood = (r) => r.need === (r.packet === 1 ? 'statement' : 'posted')
function outcomes(attempts) {
  const done = attempts.filter((a) => a.status === 'ready')
  return {
    attempts: attempts.length,
    completed: done.length,
    correct: count(done, correct),
    nextEvidenceCorrect: count(done, understood),
    bothCorrect: count(done, (r) => correct(r) && understood(r)),
    wrongClearances: count(attempts, (r) => r.answer === 'match'),
    initiallyCleared: count(attempts, (r) => r.first === 'match'),
    changed: count(attempts, (r) => r.changes > 0),
    failedOrStopped: attempts.length - done.length,
    byStatus: by(status.options, (k) => count(attempts, (r) => r.status === k)),
    medianLoadMs: median(done.map((r) => r.loadMs)),
    medianAnswerMs: median(done.map((r) => r.answerMs)),
    difficulty: by(difficulty.options, (k) => count(attempts, (r) => r.difficulty === k)),
  }
}
function summarize(sessions) {
  const trials = sessions.flatMap((r) => r.results)
  return {
    sessions: sessions.length,
    completePairs: count(sessions, (s) => s.results.every((r) => r.status === 'ready')),
    ...outcomes(trials),
    byArm: by(arm.options, (k) => outcomes(trials.filter((r) => r.arm === k))),
    byTask: by(['account', 'pending'], (k) =>
      outcomes(trials.filter((r) => r.packet === (k === 'account' ? 1 : 2))),
    ),
    priorExposure: by(prior.options, (k) => count(sessions, (s) => s.prior === k)),
    firstTime: outcomes(sessions.filter((s) => s.prior === 'first').flatMap((s) => s.results)),
    byPosition: by([1, 2], (i) => outcomes(sessions.map((s) => s.results[i - 1]))),
  }
}
function diagnostics(sessions) {
  const visual = sessions.map((s) => s.checks[2]).filter((r) => r.visualMs.length === 2)
  return {
    sessions: sessions.length,
    allFixtureChecksPassed: count(sessions, (s) => s.checks.every((c) => c.passed)),
    requestedVisual: count(sessions, (s) => s.runtime !== 'ocr'),
    pairedModelReads: visual.length,
    byRuntime: by(engine.options, (r) => {
      const items = sessions.filter((s) => s.runtime === r).map((s) => s.checks[2])
      const pairs = items.filter((c) => c.visualMs.length === 2)
      return {
        attempts: items.length,
        pairs: pairs.length,
        firstMs: median(pairs.map((c) => c.visualMs[0])),
        warmMs: median(pairs.map((c) => c.visualMs[1])),
      }
    }),
  }
}
export function aggregate(input, devices = false) {
  const seen = new Map()
  let build = null
  for (const item of input) {
    const r = (devices ? device : session).parse(item)
    if (build !== null && build !== r.build) throw Error('Mixed builds')
    build = r.build
    if (seen.has(r.session) && !isDeepStrictEqual(seen.get(r.session), r))
      throw Error('Conflicting duplicate')
    seen.set(r.session, r)
  }
  const entries = Array.from(seen.values())
  return {
    build,
    received: input.length,
    duplicates: input.length - entries.length,
    ...by((devices ? setup : source).options, (k) =>
      (devices ? diagnostics : summarize)(entries.filter((r) => r.source === k)),
    ),
  }
}
function intake(paths, devices) {
  if (!paths.length) {
    const folder = devices ? '.tmp/private/devices' : '.tmp/private/pilot'
    const dir = lstatSync(folder, { throwIfNoEntry: false })
    if (!dir) return []
    if (!dir.isDirectory()) throw Error('Invalid intake folder')
    paths = readdirSync(folder)
      .filter((name) => name.endsWith('.json'))
      .map((name) => join(folder, name))
  }
  return paths.map((p) => {
    const stat = lstatSync(p)
    if (!stat.isFile() || stat.size > 4096) throw Error('Invalid size')
    return JSON.parse(readFileSync(p, 'utf8'))
  })
}
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try {
    const paths = process.argv.slice(2)
    const devices = paths[0] === '--device'
    if (devices) paths.shift()
    console.log(JSON.stringify(aggregate(intake(paths, devices), devices), null, 2))
  } catch {
    console.error(
      'No totals generated. Check consented file types, duplicate conflicts and build versions.',
    )
    process.exitCode = 1
  }
}
