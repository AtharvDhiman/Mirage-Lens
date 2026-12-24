import { test, expect } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

const run = (records: unknown[], device = false) => {
  mkdirSync('.tmp', { recursive: true })
  const dir = mkdtempSync('.tmp/pilot dry run ')
  const files = records.map((row, i) => {
    const file = join(dir, 'anonymous ' + i + '.json')
    writeFileSync(file, JSON.stringify(row), { flag: 'wx' })
    return file
  })
  return spawnSync(
    process.execPath,
    [
      'tools/vision/investigate/refunds/pilot/import.mjs',
      ...(device ? ['--device'] : []),
      ...files,
    ],
    { encoding: 'utf8' },
  )
}
const packet = (id: number) => ({
  status: 'ready',
  packet: id,
  arm: id === 1 ? 'ocr' : 'targeted',
  first: 'match',
  answer: id === 1 ? 'wrong' : 'pending',
  need: id === 1 ? 'statement' : 'posted',
  loadMs: 6400,
  answerMs: 3100,
  changes: 1,
  difficulty: 'clear',
})
const pilot = () => ({
  build: 'f'.repeat(40),
  source: 'automation',
  schema: 'mirage-refund-comparison-v2',
  session: randomUUID(),
  prior: 'first',
  runtime: 'wasm-490m',
  results: [packet(1), packet(2)],
})
const device = () => ({
  build: 'f'.repeat(40),
  source: 'automation',
  schema: 'mirage-device-v1',
  session: randomUUID(),
  runtime: 'wasm-490m',
  day: '2026-12-24',
  browser: 'chrome',
  checks: [1, 3, 2].map((packet) => ({
    packet,
    status: 'ready',
    loadMs: 2000,
    passed: true,
    visualMs: packet === 2 ? [725, 641] : [],
  })),
})
test('synthetic intake counts duplicate sessions only once and separates practice and independent data', () => {
  const example = pilot()
  const practice = { ...pilot(), source: 'practice' }
  const missed = pilot()
  missed.results.reverse()
  missed.results[0] = {
    ...missed.results[0],
    answer: 'match',
    need: 'amount',
    changes: 0,
    status: 'model-failed',
  }
  const result = run([example, example, practice, missed])
  expect(result.status).toBe(0)
  expect(result.stdout).not.toContain(example.session)
  expect(JSON.parse(result.stdout)).toMatchObject({
    received: 4,
    duplicates: 1,
    independent: { sessions: 0 },
    practice: { sessions: 1, completed: 2 },
    automation: {
      sessions: 2,
      completed: 3,
      attempts: 4,
      wrongClearances: 1,
      failedOrStopped: 1,
      changed: 3,
      correct: 3,
      bothCorrect: 3,
      medianLoadMs: 6400,
      medianAnswerMs: 3100,
      completePairs: 1,
      byTask: { account: { completed: 2 }, pending: { completed: 1 } },
      byPosition: { 1: { completed: 1 }, 2: { completed: 2 } },
    },
  })
})
test('device runs use a separate importer and distinguish fresh visual answers from a fallback', () => {
  const checked = device()
  const failed = device()
  failed.checks[2] = { ...failed.checks[2], status: 'model-failed', visualMs: [] }
  const result = run([checked, failed], true)
  expect(result.status).toBe(0)
  expect(JSON.parse(result.stdout)).toMatchObject({
    android: { sessions: 0 },
    iphone: { sessions: 0 },
    automation: {
      sessions: 2,
      pairedModelReads: 1,
      requestedVisual: 2,
      byRuntime: { 'wasm-490m': { firstMs: 725, warmMs: 641 } },
    },
  })
  expect(run([checked]).status).toBe(1)
  expect(run([{ ...checked, runtime: 'ocr' }], true).status).toBe(1)
})
test('invalid, mixed or conflicting sessions produce no partial totals and no leaked strings', () => {
  const original = pilot()
  for (const event of [
    { ...pilot(), schema: 'mirage-refund-comparison-v1' },
    { ...pilot(), build: 'working' },
    { ...original, source: 'independent' },
    { ...pilot(), extra: 'forbidden-content' },
    { ...pilot(), results: [packet(1), packet(1)] },
    { ...pilot(), results: [packet(1), { ...packet(2), loadMs: -1 }] },
    { ...pilot(), results: [packet(1), { ...packet(2), status: 'stopped' }] },
    { ...pilot(), results: [packet(1), { ...packet(2), answer: 'forbidden-content' }] },
  ]) {
    const r = run([original, event])
    expect(r.status).toBe(1)
    expect(r.stdout).toBe('')
    expect(r.stderr).not.toMatch(/forbidden-content|\.tmp|anonymous 1/)
  }
}, 20000)
