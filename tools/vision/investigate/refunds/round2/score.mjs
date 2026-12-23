// This module is the only consumer of the private labels. Capture and replay
// get file paths, case IDs and hashes, never statuses or expected amounts.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { score } from '../score.mjs'

const lock = '9f2a0b5e01ac483f99a767bf32a73adac02f3fdea69f9a98766d3b30db14051a'
const here = fileURLToPath(new URL('.', import.meta.url))
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const read = (path) => readFileSync(resolve(here, path), 'utf8').replaceAll('\r\n', '\n')
const format = (value) => JSON.stringify(value, null, 2) + '\n'

function checkedManifest(createGroups = false) {
  const source = read('manifest.json')
  assert.equal(digest(source), lock, 'Changed refund labels')
  const manifest = JSON.parse(source)
  assert.equal(digest(read('generate.mjs')), manifest.generatorSha256, 'Changed fixture generator')
  const queue = read('index.json')
  assert.equal(digest(queue), manifest.indexSha256, 'Changed public queue')
  const { images } = JSON.parse(queue)
  const paths = images.map((item) => item.file)
  assert.equal(new Set(paths).size, paths.length)
  assert.deepEqual(
    paths.filter((name) => name.startsWith('eval/')),
    Object.keys(manifest.images),
  )
  for (const { file, sha256 } of images) {
    const bytes = readFileSync(resolve(here, file))
    assert.equal(digest(bytes), sha256, 'Changed fixture ' + file)
    if (file.startsWith('eval/'))
      assert.deepEqual(manifest.images[file], {
        width: bytes.readUInt32BE(16),
        height: bytes.readUInt32BE(20),
        sha256,
      })
  }
  const groups = format(manifest.cases.map(({ id, files }) => ({ id, files })))
  const path = resolve(here, 'groups.json')
  if (createGroups && !existsSync(path)) writeFileSync(path, groups, { flag: 'wx' })
  assert.equal(read('groups.json'), groups, 'Changed evaluation grouping')
  return manifest
}
export function compare(predictions) {
  const manifest = checkedManifest()
  return {
    manifestSha256: lock,
    frozenUtc: manifest.frozenUtc,
    sampleIds: manifest.sampleIds,
    ...score(manifest, predictions),
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2]
  assert.ok(
    arg === '--groups' || arg === '--check',
    'Specify --groups to create the public grouping or --check for integrity verification.',
  )
  const manifest = checkedManifest(arg === '--groups')
  console.log(
    'Verified generator, queue, images and',
    manifest.cases.length,
    'refund cases at',
    lock,
  )
}
