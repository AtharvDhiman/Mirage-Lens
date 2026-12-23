// Exercise the actual picker, local OCR and exported ledger on the previously
// published second set. Never pass labels, file names or answers into the app.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium, webkit, expect } from '@playwright/test'
import { preview } from 'vite'

const live = process.argv.includes('--live')
const engine = process.argv.includes('--webkit') ? webkit : chromium
const root = new URL('./vision/investigate/refunds/round2/', import.meta.url)
const read = (file) => readFileSync(new URL(file, root))
const json = (file) => JSON.parse(read(file))
const digest = (data) => createHash('sha256').update(data).digest('hex')
const groups = json('groups.json')
const files = new Map()
for (const { file, sha256 } of json('index.json').images) {
  assert.match(file, /^eval\/\d{3}\.png$/)
  const bytes = read(file)
  assert.equal(digest(bytes), sha256)
  files.set(file, bytes)
}
assert.equal(files.size, 40)
assert.equal(groups.length, 26)
const base = live ? 'https://atharvdhiman.github.io/Mirage-Lens/' : 'http://127.0.0.1:4397/'
const results = []
const server = live
  ? null
  : await preview({ preview: { host: '127.0.0.1', port: 4397, strictPort: true } })
let browser
try {
  browser = await engine.launch()
  const page = await browser.newPage({ serviceWorkers: 'block', reducedMotion: 'reduce' })
  const errors = []
  await page.route('**/*', (route) => {
    const r = route.request(),
      u = new URL(r.url())
    if (!['http:', 'https:'].includes(u.protocol)) return route.continue()
    if (r.method() === 'GET' && u.href.startsWith(base) && !u.search) return route.continue()
    errors.push('unexpected request')
    return route.abort()
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status())
  })
  page.on('pageerror', (e) => errors.push(e.name))
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.goto(base + '#/refund')
  const script = await page.locator('script[type=module]').getAttribute('src')
  console.log(base, script, engine.name(), browser.version())
  assert.match(script, /^\.\/assets\/index-[\w-]+\.js$/)
  for (const packet of groups) {
    if (results.length) await page.reload()
    await expect(page.locator('script[type=module]')).toHaveAttribute('src', script)
    await button('Use my screenshots').click()
    const uploads = packet.files.map((file, i) => ({
      name: 'page-' + (i + 1) + '.png',
      mimeType: 'image/png',
      buffer: files.get(file),
    }))
    await page.getByLabel('Add screenshots', { exact: true }).setInputFiles(uploads)
    await expect(page.locator('.rf-pages button')).toHaveCount(uploads.length)
    await expect(page.locator('.rf-result h2')).toHaveCount(1, { timeout: 90000 })
    const pending = page.waitForEvent('download')
    await button('Download JSON').click()
    const file = await pending
    const data = JSON.parse(readFileSync(await file.path()))
    await file.delete()
    assert.equal(data.schema, 'mirage-refund-summary-v1')
    assert.equal(data.unit, 'paise')
    assert.equal(data.currency, 'INR')
    assert(
      data.rows.length &&
        data.rows.every((r) => r.reader === 'ocr' && !r.saved && !r.edited && !r.confirmed.length),
    )
    assert(data.groups.length <= 1)
    const { state, gap, approved, credited } = data.groups[0] ?? {
      state: 'review',
      gap: null,
      approved: null,
      credited: 0,
    }
    results.push({ id: packet.id, state, gap, approved, credited })
    console.log(
      packet.id,
      state,
      gap ?? 'held',
      data.rows.some((r) => r.currencyChecked) ? 'symbol checked' : '',
    )
    await button('Clear case').click()
    await expect(page.locator('.rf-view')).toHaveCount(0)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server?.close()
}

// Only the scorer reads the expected values, after all browser sessions finish.
const manifest = json('manifest.json')
assert.equal(manifest.indexSha256, digest(read('index.json')))
assert.deepEqual(
  groups,
  manifest.cases.map(({ id, files }) => ({ id, files })),
)
const missed = [],
  wrongTotals = []
let resolved = 0,
  held = 0,
  wrongClearances = 0
for (const [i, { id, expected }] of manifest.cases.entries()) {
  const actual = results[i]
  assert.equal(actual.id, id)
  if (actual.state === 'exact' && expected.state !== 'exact') wrongClearances++
  if (actual.state !== expected.state || actual.gap !== expected.gap) missed.push(id)
  else if (expected.state === 'review') held++
  else resolved++
  if (actual.approved !== expected.approved || actual.credited !== expected.credited)
    wrongTotals.push(id)
}
console.log({ correct: resolved + held, resolved, held, missed, wrongTotals, wrongClearances })
assert.deepEqual(missed, [])
assert.deepEqual(wrongTotals, [])
