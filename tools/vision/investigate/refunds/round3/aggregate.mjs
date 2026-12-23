// Local, explicit file arguments only. The browser never imports the answer key.
import { readFileSync, statSync } from 'node:fs'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const arm = z.enum(['ocr', 'targeted'])
const count = z.number().int().nonnegative().safe()
const attempt = z
  .object({
    arm,
    packet: z.number().int().min(1).max(3),
    status: z.enum(['ready', 'stopped', 'scan-failed', 'no-target', 'model-failed']),
    answer: z.enum(['gap', 'exact', 'excess', 'review']).nullable(),
    loadSeconds: count,
    seconds: count,
    corrections: count,
  })
  .strict()
  .refine(
    (r) =>
      (r.status !== 'ready' || !!r.answer) &&
      (r.status !== 'stopped' || r.answer === null) &&
      (!!r.answer || !r.corrections) &&
      (r.arm === 'targeted' || !['model-failed', 'no-target'].includes(r.status)),
  )

const schema = z
  .object({
    schema: z.literal('mirage-refund-comparison-v1'),
    source: z.enum(['independent', 'practice']),
    prior: z.enum(['first', 'seen', 'unsure']),
    results: z.tuple([attempt, attempt]),
  })
  .strict()
  .refine(
    ({ results: [first, second] }) => first.arm !== second.arm && first.packet !== second.packet,
  )

// The three existing, fictional dev/packet pairs. These labels are never supplied to a reader.
const expected = ['gap', 'exact', 'excess']
const successful = (r) => r.status === 'ready' && r.answer === expected[r.packet - 1]
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const i = Math.floor(sorted.length / 2)
  if (!sorted.length) return null
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2
}
function summary(records) {
  const all = records.flatMap((r) => r.results)
  const pairs = records.filter((r) => r.results.every((a) => a.status === 'ready'))
  function breakdown(attempts) {
    const done = attempts.filter((a) => a.status === 'ready')
    return {
      attempts: attempts.length,
      finished: done.length,
      correct: done.filter(successful).length,
      stopped: attempts.filter((a) => a.status === 'stopped').length,
      failed: attempts.filter((a) => a.status !== 'ready' && a.status !== 'stopped').length,
      medianLoadSeconds: median(done.map((a) => a.loadSeconds)),
      medianAnswerSeconds: median(done.map((a) => a.seconds)),
      answerChanges: done.reduce((sum, a) => sum + a.corrections, 0),
    }
  }
  function position(index) {
    const at = records.map((r) => r.results[index])
    return Object.fromEntries(arm.options.map((a) => [a, breakdown(at.filter((r) => r.arm === a))]))
  }
  const paired = pairs.map(({ results }) => ({
    plain: results.find((a) => a.arm === 'ocr'),
    targeted: results.find((a) => a.arm === 'targeted'),
  }))
  return {
    exports: records.length,
    completedPairs: pairs.length,
    priorExposure: {
      first: records.filter((r) => r.prior === 'first').length,
      seen: records.filter((r) => r.prior === 'seen').length,
      unsure: records.filter((r) => r.prior === 'unsure').length,
    },
    byArm: Object.fromEntries(
      arm.options.map((a) => [a, breakdown(all.filter((r) => r.arm === a))]),
    ),
    first: position(0),
    second: position(1),
    firstTimeOnly: Object.fromEntries(
      arm.options.map((a) => [
        a,
        breakdown(
          records
            .filter((r) => r.prior === 'first')
            .flatMap((r) => r.results)
            .filter((r) => r.arm === a),
        ),
      ]),
    ),
    targetedOnlyCorrect: paired.filter((p) => !successful(p.plain) && successful(p.targeted))
      .length,
    plainOnlyCorrect: paired.filter((p) => successful(p.plain) && !successful(p.targeted)).length,
    medianPairedTargetedMinusPlainSeconds: median(
      paired.map((p) => p.targeted.seconds - p.plain.seconds),
    ),
  }
}

export function aggregate(records) {
  const checked = records.map((r) => schema.parse(r))
  return {
    independent: summary(checked.filter((r) => r.source === 'independent')),
    practice: summary(checked.filter((r) => r.source === 'practice')),
  }
}

function read(paths) {
  if (!paths.length) throw Error('Missing input')
  const seen = new Set()
  return paths.map((path) => {
    const resolved = realpathSync(path)
    if (seen.has(resolved)) throw Error('Repeated file')
    seen.add(resolved)
    const stat = statSync(resolved)
    if (!stat.isFile() || stat.size > 4096) throw Error('Invalid file')
    return JSON.parse(readFileSync(resolved, 'utf8'))
  })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try {
    console.log(JSON.stringify(aggregate(read(process.argv.slice(2))), null, 2))
  } catch {
    // Do not leak file paths, user strings or parser diagnostics to logs.
    console.error(
      'Supply distinct local comparison JSON exports. A file was missing, repeated or invalid. No totals generated.',
    )
    process.exitCode = 1
  }
}
