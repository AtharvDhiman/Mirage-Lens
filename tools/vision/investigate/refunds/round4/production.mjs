// Run only after deploying the verified nested release. No wallet, credentials or saved pages required.
import { chromium, webkit, expect } from '@playwright/test'
import { refundSite } from '../../../../refund-site.mjs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { files, base } = refundSite()
const url = 'https://atharvdhiman.github.io' + base
const ref = process.argv[2]
assert.match(ref ?? '', /^[0-9a-f]{40}$/)
const manifest = JSON.parse(readFileSync('.tmp/site-' + ref.slice(0, 12) + '/manifest.json'))
assert.deepEqual(manifest.source, { kind: 'git', revision: ref })
assert.equal(manifest.base, base)
assert.equal(manifest.files.length, files.size)
const hash = (b) => createHash('sha256').update(b).digest('hex')
for (const entry of manifest.files) {
  const contents = files.get(entry.path)
  assert.equal(contents.length, entry.bytes)
  assert.equal(hash(contents), entry.sha256)
}
const script = files
  .get('index.html')
  .toString()
  .match(/src="(\.\/assets\/index-[^"]+\.js)"/)[1]
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
async function verify(name, expected, link, attempts = 4) {
  let error
  for (let i = 0; i < attempts; i++) {
    try {
      // Always verify the same URL visitors receive. A cache-busted response
      // could hide stale assets on a normal reload.
      const response = await fetch(link, {
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-cache',
        signal: AbortSignal.timeout(120000),
      })
      assert.equal(response.status, 200, name + ' HTTP status')
      const data = Buffer.from(await response.arrayBuffer())
      assert.equal(hash(data), expected, name + ' deployed content')
      return i
    } catch (e) {
      error = e
      if (i + 1 < attempts) await pause(3000 * (i + 1))
    }
  }
  throw error
}
await verify(
  'README',
  hash(readFileSync('README.md')),
  'https://raw.githubusercontent.com/AtharvDhiman/Mirage-Lens/' + ref + '/README.md',
)
const paths = [...files.keys()].filter((p) => p !== '.nojekyll')
let count = 0
const retried = []
const jobs = [...paths]
async function worker() {
  while (jobs.length) {
    const name = jobs.shift()
    const attempt = await verify(name, hash(files.get(name)), url + name)
    if (attempt) retried.push(name)
    count++
  }
}
await Promise.all([worker(), worker(), worker()])
console.log(
  'Signed-out source and',
  count,
  'deployed files matched after decoding. Retried:',
  retried.join(', ') || 'none',
)
const cache = resolve('.tmp/v4/cache-test')
async function checkFallback(page) {
  // Disable only GPU availability. Real OCR and the production reviewer must
  // keep the unaffected page and withhold clearance on the failed one.
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('Use my screenshots').click()
  await page.getByLabel('Reader mode').selectOption('assisted')
  await page.getByLabel('Allow local VisionPsy2').check()
  await page.getByLabel('Also check the first clear transfer').check()
  await page
    .getByLabel('Add screenshots', { exact: true })
    .setInputFiles(
      [625736, 128877, 194370].map((id) =>
        resolve('tools/vision/investigate/refunds/round3/dev/' + id + '.png'),
      ),
    )
  await expect(page.locator('.rf-result h2')).toContainText('Review needed', { timeout: 120000 })
  await button('Page 2').click()
  await expect(page.locator('.rf-view')).toContainText('WebGPU is unavailable')
  await button('Page 3').click()
  await expect(page.locator('.rf-reason')).toContainText('Counted')
  const download = page.waitForEvent('download')
  await button('Download JSON').click()
  const data = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
  expect(data.groups).toMatchObject([{ state: 'review', credited: 26000, gap: null }])
  console.log('No WebGPU: review held, OCR subtotal retained and JSON verified.')
}
const profiles = existsSync(cache)
  ? [
      [chromium, true],
      [chromium, false],
      [webkit, false],
    ]
  : [
      [chromium, false],
      [webkit, false],
    ]
for (const [engine, prior] of profiles) {
  const settings = {
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    viewport: { width: prior ? 1280 : 390, height: 844 },
  }
  const browser = prior ? null : await engine.launch()
  const ctx = prior
    ? await engine.launchPersistentContext(cache, settings)
    : await browser.newContext(settings)
  try {
    const p = ctx.pages()[0] ?? (await ctx.newPage())
    const problems = []
    const fallback = !prior && engine === chromium
    if (fallback)
      await p.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
    p.on('pageerror', (e) => problems.push(e.name))
    p.on('console', (m) => {
      if (m.type() === 'error') problems.push(m.text().slice(0, 90))
    })
    p.on('response', (r) => {
      if (r.status() >= 400) problems.push(new URL(r.url()).pathname + ' ' + r.status())
    })
    p.on('request', (q) => {
      if (
        q.url().startsWith('http') &&
        (!q.url().startsWith(url) ||
          q.method() !== 'GET' ||
          q.url().includes('huggingface') ||
          q.url().includes('vision-worker'))
      )
        problems.push('Unexpected network request')
    })
    await p.goto(url + '#/refund', { waitUntil: 'domcontentloaded' })
    const getSrc = () => p.locator('script[type=module]').getAttribute('src')
    if (prior) {
      const first = await getSrc()
      assert.match(first, /^\.\/assets\/index-[\w-]{8}\.js$/)
      await p.reload()
      const refreshed = await getSrc()
      assert.equal(refreshed, script, 'Returning profile did not refresh to the deployed build')
      console.log('Returning profile script before and after refresh:', first, refreshed)
    }
    assert.equal(await getSrc(), script)
    const use = p.getByRole('button', { name: 'Use my screenshots', exact: true })
    await use.waitFor()
    await p.reload()
    await use.waitFor()
    assert.equal(await getSrc(), script)
    if (fallback) await checkFallback(p)
    await p.goto(url + '#/refund/study')
    await p.getByRole('heading', { name: 'Where did the refund go?' }).waitFor()
    await p.goto(url + '#/refund/device')
    await p.getByRole('button', { name: 'Run device checks' }).waitFor()
    await p.goto(url + 'check/')
    assert.equal((await p.locator('body').innerText()).trim().length > 50, true)
    await p.goto(url)
    await p.locator('h1').first().waitFor()
    assert.deepEqual(problems, [])
    console.log(
      engine.name(),
      engine.executablePath().split(/[\\/]/).at(-1),
      prior ? 'returning' : 'fresh',
      script,
      'home, refund, study, device, check, refresh passed',
    )
  } finally {
    await ctx.close()
    await browser?.close()
  }
}
