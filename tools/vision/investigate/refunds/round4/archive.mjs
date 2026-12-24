// Run the historical evaluator against the original reader in an isolated copy.
// Only changed sources need snapshots. The sealed SHA list verifies both sets.
// This works offline without assuming a Git repository or changing live sources.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
const root = process.cwd()
const base = 'tools/vision/investigate/refunds/'
const lens = 'apps/web/src/lens/'
const followup = process.argv.includes('--followup')
const scratch = join(root, '.tmp')
mkdirSync(scratch, { recursive: true })
const folder = mkdtempSync(join(scratch, 'historical-'))
const copy = (from, to = from) => {
  const target = join(folder, to)
  mkdirSync(dirname(target), { recursive: true })
  cpSync(from, target, { recursive: true })
}
try {
  for (const entry of [
    base + 'round4',
    base + 'round3',
    lens,
    'package-lock.json',
    'vite.config.ts',
    'tools/vision/vision-worker-mobile.mjs',
    'tools/vision/vision-worker.mjs',
  ])
    copy(entry)
  if (followup) copy(base + 'followup')
  const names = ['beneficiary.ts', 'currency.ts', 'reconcile.ts']
  if (!followup) names.push('ocr.ts', 'report.ts', 'session.ts', 'Refund.tsx')
  for (const name of names) {
    const snapshot = followup && name !== 'beneficiary.ts' ? 'followup' : 'round4'
    copy(
      base + snapshot + '/original/' + name + '.txt',
      lens + (name === 'ocr.ts' ? '' : 'refund/') + name,
    )
  }
  const script = followup ? 'followup/verify.mjs' : 'round4/replay.mjs'
  const result = spawnSync(process.execPath, ['--import', 'tsx', base + script], {
    cwd: folder,
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  assert.equal(result.status, 0, 'Historical evidence could not be reproduced')
} finally {
  if (dirname(folder) === scratch) rmSync(folder, { recursive: true })
}

// Replay the same recorded documents with the current reader as a separate
// regression check. The historical verifier above still checks the original
// code, capture digests and scores against the unmodified seal.
if (followup) {
  const { run } = await import('./compare.mjs')
  const { arms } = run(join(root, base, 'followup/captures'), false, true)
  assert.equal(arms.assisted.strict, 40)
  for (const mode of ['ocr', 'assisted', 'disabled']) {
    for (const field of ['failed', 'missing', 'falseExact', 'unsupportedExact'])
      assert.deepEqual(arms[mode][field], [])
  }
  console.log(
    'Current reader on recorded inputs:',
    arms.assisted.strict,
    'strict matches out of 40',
  )
}
