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
  for (const name of [
    'ocr.ts',
    'currency.ts',
    'reconcile.ts',
    'report.ts',
    'session.ts',
    'Refund.tsx',
  ]) {
    copy(
      base + 'round4/original/' + name + '.txt',
      lens + (name === 'ocr.ts' ? '' : 'refund/') + name,
    )
  }
  const result = spawnSync(process.execPath, ['--import', 'tsx', base + 'round4/replay.mjs'], {
    cwd: folder,
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  assert.equal(result.status, 0, 'Historical evidence could not be reproduced')
} finally {
  if (dirname(folder) === scratch) rmSync(folder, { recursive: true })
}
