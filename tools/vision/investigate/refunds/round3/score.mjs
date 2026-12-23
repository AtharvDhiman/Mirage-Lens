// Run after capture. This is the only command that opens private fixture labels.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { score, md } from './scoring.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const lock = 'd52559e7f69433d09cce2ab28c170aa8e09e10f716a2a519859292f38620c347'
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')

export function checkedManifest(dir = root) {
  const read = (file) => readFileSync(resolve(dir, file))
  const text = (file) => read(file).toString('utf8').replaceAll('\r\n', '\n')
  const json = (file) => JSON.parse(text(file))
  assert.equal(sha(text('fixtures.freeze.json')), lock, 'Fixture seal changed')
  const frozen = json('fixtures.freeze.json')
  for (const [file, hash] of Object.entries(frozen.sha256))
    assert.equal(sha(text(file)), hash, 'Changed ' + file)
  const seen = new Set()
  for (const prefix of ['', 'dev/']) {
    const manifest = json(prefix + 'manifest.json')
    for (const [file, hash] of Object.entries(manifest.generators))
      assert.equal(frozen.sha256[file], hash)
    for (const name of ['groups', 'schedule', 'index'])
      assert.equal(frozen.sha256[prefix + name + '.json'], manifest[name + 'Sha256'])
    const groups = json(prefix + 'groups.json')
    assert.deepEqual(
      groups,
      manifest.cases.map(({ id, files }) => ({ id, files })),
    )
    assert.equal(new Set(groups.map((g) => g.id)).size, groups.length)
    for (const [key, ids] of Object.entries(json(prefix + 'schedule.json')))
      assert.deepEqual(ids, manifest[key])
    assert.deepEqual(
      [...new Set(groups.flatMap((g) => g.files))].sort(),
      Object.keys(manifest.images).sort(),
    )
    const { images } = json(prefix + 'index.json')
    assert.deepEqual(
      images.map((i) => i.file),
      Object.keys(manifest.images),
    )
    for (const { file, sha256 } of images) {
      assert(!seen.has(sha256), 'Unexpected duplicate between splits')
      seen.add(sha256)
      const bytes = read(file)
      assert.equal(sha(bytes), sha256, 'Changed ' + file)
      const info = manifest.images[file]
      assert.equal(info.sha256, sha256)
      assert.equal(info.width, bytes.readUInt32BE(16))
      assert.equal(info.height, bytes.readUInt32BE(20))
      assert(manifest.records[file]?.length)
    }
  }
  return json('manifest.json')
}

export function readCaptures(dir) {
  const files = readdirSync(dir)
    .filter((f) => /^(ocr|assisted|baseline|gpu|vision)-\d{2}\.json$/.test(f))
    .sort()
  assert(files.length, 'No packet captures found')
  return files.map((f) => {
    const p = JSON.parse(readFileSync(resolve(dir, f)))
    assert.equal(f, p.arm + '-' + p.id + '.json', 'Capture name mismatch')
    return p
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const manifest = checkedManifest()
  if (args.includes('--check')) {
    console.log('Verified the two fixture splits and their pinned sources at', lock)
  } else {
    let captures = resolve(root, 'captures'),
      out = root
    for (let i = 0; i < args.length; i++) {
      const [arg, value] = args[i].split('=')
      assert(
        ['--out', '--captures'].includes(arg),
        'Use --check, --out directory or --captures directory',
      )
      const path = resolve(value ?? args[++i])
      if (arg === '--out') out = path
      else captures = path
    }
    const json = resolve(out, 'summary.json'),
      markdown = resolve(out, 'RESULTS.md')
    assert(
      !existsSync(json) && !existsSync(markdown),
      'Scores already exist. Use --out with a fresh destination.',
    )
    const summary = score(readCaptures(captures), manifest)
    const report = md(summary)
    mkdirSync(out, { recursive: true })
    writeFileSync(json, JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' })
    writeFileSync(markdown, report, { flag: 'wx' })
    console.table(
      Object.entries(summary.arms).map(([arm, r]) => ({
        arm,
        scheduled: r.n,
        correct: r.correct,
        strict: r.strict,
        failed: r.failed.length,
        missing: r.missing.length,
      })),
    )
    console.log('Saved', markdown, json)
  }
}
