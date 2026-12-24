// Negative tests change only a temporary copy of the research tree.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import {
  appendFileSync,
  cpSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
  mkdirSync,
} from 'node:fs'
const root = process.cwd()
mkdirSync('.tmp', { recursive: true })
const lab = mkdtempSync(join(root, '.tmp', 'negative-'))
const parent = 'tools/vision/investigate/refunds/'
const study = parent + 'round3/'
const run = (module) =>
  spawnSync(process.execPath, ['--import', 'tsx', module], { cwd: lab, encoding: 'utf8' })
function check(module, paths) {
  const initial = run(module)
  assert.equal(initial.status, 0, initial.stderr)
  for (const [part, what] of paths) {
    const full = join(lab, part)
    const original = readFileSync(full)
    appendFileSync(full, part.endsWith('.ts') ? '\n// unrelated change\n' : ' ')
    const bad = run(module)
    assert.notEqual(bad.status, 0, part)
    assert.match(bad.stderr, what, part)
    writeFileSync(full, original)
  }
  console.log(module, paths.length, 'independent tamper checks passed.')
}
try {
  for (const rel of [
    study,
    parent + 'round4',
    'apps/web/src/lens',
    parent + 'legacy',
    'package-lock.json',
    'vite.config.ts',
    'tools/vision/vision-worker.mjs',
    'tools/vision/vision-worker-mobile.mjs',
  ]) {
    mkdirSync(dirname(join(lab, rel)), { recursive: true })
    cpSync(rel, join(lab, rel), { recursive: true })
  }
  check(study + 'replay.mjs', [
    [
      study + 'original/lens/refund/parse.ts',
      /Changed pipeline apps\/web\/src\/lens\/refund\/parse/,
    ],
    [study + 'captures/assisted-11.json', /Evidence changed/],
    [study + 'eval/801441.png', /AssertionError/],
  ])
  check(parent + 'round4/archive.mjs', [
    [parent + 'round4/original/beneficiary.ts.txt', /Changed reading or code/],
    [parent + 'round4/original/currency.ts.txt', /Changed reading or code/],
    [parent + 'round4/captures/assisted-01.json', /Changed reading or code/],
    ['apps/web/src/lens/refund/parse.ts', /Changed reading or code/],
    [parent + 'round4/eval/720875.png', /AssertionError/],
  ])
} finally {
  if (lab.startsWith(join(root, '.tmp', 'negative-'))) rmSync(lab, { recursive: true })
}
