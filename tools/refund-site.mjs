// Local Pages staging only. No branch operations, publishing or media handling.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const digest = (data) => createHash('sha256').update(data).digest('hex')
const info = (path) => lstatSync(path, { throwIfNoEntry: false })
const entry = ['index.html', 'mirage.svg', 'NOTICES.md', 'Inter-LICENSE.txt', 'Manrope-LICENSE.txt']
const check = ['check/index.html', 'check/check.js']
const workers = ['vision-worker.mjs', 'vision-worker-mobile.mjs']
const readers = [
  ...workers,
  'wllama.wasm',
  'wllama-compat.wasm',
  'wllama.mjs',
  'transformers.min.js',
  'ort-wasm-simd-threaded.asyncify.mjs',
  'ort-wasm-simd-threaded.asyncify.wasm',
  'worker.min.js',
  'eng.traineddata.gz',
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
].map((name) => 'reader/' + name)
const fixed = new Set([...entry, ...check, ...readers])
const dirs = ['assets', 'check', 'reader']

function bytes(path) {
  assert.ok(info(path)?.isFile(), 'Missing or unsafe file ' + path)
  return readFileSync(path)
}

function list(directory, build) {
  assert.ok(
    info(directory)?.isDirectory(),
    'Missing directory ' + directory + '. Run npm run build and npm run refund:site.',
  )
  const files = []
  for (const name of readdirSync(directory)) {
    if (build && (name === 'demo' || name === 'Mirage.html')) continue
    if (dirs.includes(name)) {
      const sub = join(directory, name)
      assert.ok(info(sub)?.isDirectory(), 'Invalid build directory')
      for (const file of readdirSync(sub)) files.push(name + '/' + file)
    } else files.push(name)
  }
  for (const file of files)
    assert.ok(
      file === '.nojekyll' ||
        fixed.has(file) ||
        /^assets\/[\w.-]+-[\w-]{8}\.(?:css|js|woff2|png)$/.test(file),
      'Unexpected static file ' + file,
    )
  for (const file of fixed) assert.ok(files.includes(file), 'Missing ' + file)
  return files.sort()
}

function verifyBuild(files) {
  const html = files.get('index.html').toString()
  const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((match) => match[1])
  for (const url of refs)
    assert.ok(
      url.startsWith('./') && files.has(url.slice(2)),
      'Entry files must be relative and present',
    )
  const script = refs.find((url) => url.endsWith('.js'))
  const css = refs.find((url) => url.endsWith('.css'))
  assert.ok(script && css && refs.includes('./mirage.svg'), 'Missing entry assets')
  const js = files.get(script.slice(2)).toString()
  const styles = files.get(css.slice(2)).toString()
  assert.ok(
    js.includes('#/refund') && js.includes('Try example'),
    'Build the latest Refund Investigator before staging.',
  )
  for (const [, url] of styles.matchAll(/url\(["']?(?!data:)([^"')]+)["']?\)/g))
    assert.ok(
      url.startsWith('./') && files.has('assets/' + url.slice(2)),
      'Missing relative stylesheet asset',
    )
  for (const [, name] of js.matchAll(/new URL\("([\w.-]+\.png)",import\.meta\.url\)/g))
    assert.ok(files.has('assets/' + name), 'Missing image ' + name)
  for (const extension of ['.woff2', '.png'])
    assert.ok(
      [...files.keys()].some((name) => name.endsWith(extension)),
      'Missing ' + extension + ' assets',
    )
  for (const file of [...entry.slice(1), ...check]) {
    if (file === 'NOTICES.md') {
      const notices = files.get(file).toString()
      for (const text of [
        'Tesseract.js',
        'Transformers.js',
        'wllama',
        'Apache License',
        'MIT License',
      ])
        assert.ok(notices.includes(text), 'Missing reader notices')
    } else
      assert.ok(
        files.get(file).equals(bytes(join(root, 'apps/web/public', file))),
        'Changed public file ' + file,
      )
  }
  for (const name of workers)
    assert.ok(
      files.get('reader/' + name).equals(bytes(join(root, 'tools/vision', name))),
      'Worker differs from source ' + name,
    )
  for (const name of readers.filter((n) => n.endsWith('.wasm')))
    assert.equal(files.get(name).readUInt32BE(0), 0x0061736d, 'Invalid WASM header')
  assert.equal(files.get('reader/eng.traineddata.gz').readUInt16BE(0), 0x1f8b, 'Invalid OCR data')
  return js
}

// Do not attach a fresh commit to a stale bundle. Clean Vite builds embed
// their Git revision. Archive builds are identified by their verified source
// manifest because an extracted release has no Git metadata.
function source(js) {
  const archive = join(root, 'LENS-SOURCE.json')
  if (info(archive)) {
    const record = JSON.parse(bytes(archive))
    if (record.source?.kind === 'git' && /^[a-f0-9]{40}$/.test(record.source.revision)) {
      execFileSync(process.execPath, ['tools/handoff.mjs', '--lens-verify'], {
        cwd: root,
        stdio: 'pipe',
      })
      return { kind: 'archive', revision: record.source.revision }
    }
  }
  try {
    const git = (...args) =>
      execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    const head = git('rev-parse', 'HEAD')
    if (
      !git('rev-parse', '--show-prefix') &&
      /^[a-f0-9]{40}$/.test(head) &&
      js.includes(head) &&
      !git('status', '--porcelain')
    )
      return { kind: 'git', revision: head }
  } catch {
    /* A working copy can be staged without Git installed. */
  }
  return { kind: 'working-copy', revision: null }
}

function directory(path, create) {
  if (create && !info(path)) mkdirSync(path)
  assert.ok(info(path)?.isDirectory(), 'Missing or unsafe site directory. Run npm run refund:site.')
}
function verified(path, data, create) {
  if (create && !info(path)) writeFileSync(path, data, { flag: 'wx' })
  const staged = bytes(path)
  assert.ok(
    staged.equals(data),
    'Different staged artifact at ' + path + '. Preserve this copy separately.',
  )
  return staged
}

export function refundSite(create = false) {
  const files = new Map()
  for (const name of list(dist, true)) {
    const contents = bytes(join(dist, name))
    assert.ok(
      name === '.nojekyll' ? contents.length === 0 : contents.length > 0,
      'Invalid size for ' + name,
    )
    files.set(name, contents)
  }
  files.set('.nojekyll', Buffer.alloc(0))
  const identity = source(verifyBuild(files))
  const paths = [...files.keys()].sort()
  const entries = paths.map((path) => ({
    path,
    bytes: files.get(path).length,
    sha256: digest(files.get(path)),
  }))
  const id =
    identity.revision?.slice(0, 12) ?? 'working-' + digest(JSON.stringify(entries)).slice(0, 12)
  const parent = join(root, '.tmp', 'site-' + id)
  const target = join(parent, 'Mirage-Lens')
  const manifest = {
    schema: 'mirage-lens.static.v1',
    source: identity,
    base: '/Mirage-Lens/',
    files: entries,
  }
  for (const dir of [join(root, '.tmp'), parent, target, ...dirs.map((d) => join(target, d))])
    directory(dir, create)
  const staged = new Map()
  for (const name of paths) staged.set(name, verified(join(target, name), files.get(name), create))
  assert.deepEqual(list(target, false), paths, 'Unexpected staged content')
  const record = verified(
    join(parent, 'manifest.json'),
    Buffer.from(JSON.stringify(manifest, null, 2) + '\n'),
    create,
  )
  console.log(
    'Verified',
    entries.length,
    'files from',
    identity.kind,
    'in .tmp/site-' + id + '/Mirage-Lens/',
  )
  console.log('Static manifest SHA-256', digest(record))
  return { files: staged, base: manifest.base }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) refundSite(true)
