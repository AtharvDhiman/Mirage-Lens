// Explicit, opt-in model benchmark. Only reads preselected fictional PNGs.
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'
import { resolve } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { fullPrompt } from '../../../../../apps/web/src/lens/investigation.ts'
import { audit } from '../../../../../apps/web/src/lens/audit.ts'
import { verdict } from '../../../../../apps/web/src/lens/investigation.ts'

if (process.argv[2] !== '--run-490m')
  throw Error('Run with --run-490m only when ready for a first download of about 375 MB.')
const get = (name) => readFile(new URL('../' + name, import.meta.url))
const manifest = JSON.parse(await get('manifest.json'))
const cases = JSON.parse(await get('cases.json'))
const out = '.tmp/lens-490m-rerun.json'
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const record = {
  started: new Date().toISOString(),
  model: 'qvac/VisionPsy2-490M-GGUF',
  revision: '6cf5815fe06c87445e4870523d0d27b4225416c9',
  prompt: fullPrompt,
  workerSha256: hash(await readFile('dist/reader/vision-worker-mobile.mjs')),
  browser: '',
  profile:
    'Android emulation in desktop Chrome, 390 by 844, cached session after a receipt warm-up',
  results: [],
}
await mkdir('.tmp', { recursive: true })
const server = await preview({
  configFile: resolve('vite.config.ts'),
  build: { outDir: resolve('dist') },
  preview: { host: '127.0.0.1', port: 4374, strictPort: true },
  logLevel: 'error',
})
let ctx
try {
  ctx = await chromium.launchPersistentContext(resolve('.tmp/wasm-check-chrome'), {
    channel: 'chrome',
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Test) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
    headless: true,
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const p = await ctx.newPage()
  record.browser = ctx.browser()?.version() ?? 'Chrome'
  const errors = []
  ctx.on('request', (r) => {
    if (r.url().startsWith('http') && (!['HEAD', 'GET'].includes(r.method()) || r.postData()))
      errors.push(r.method())
  })
  p.on('pageerror', (e) => errors.push(e.name))
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  await p.goto('http://127.0.0.1:4374/')
  await click('Auto-read with VisionPsy2')
  await expect(p.getByRole('dialog')).toContainText('358 MB')
  await expect(p.getByRole('dialog')).toContainText('490M')
  await click('Read and enable')
  const current = p.locator('.ix-right > .ix-bar > .ix-kicker')
  async function ready(timeout = 180000) {
    await expect(current).toContainText('Live 490M', { timeout })
    await expect(p.locator('.ix-progress')).toHaveCount(0, { timeout: 20000 })
    await expect(p.getByRole('button', { name: 'Turn off auto-read' })).toBeEnabled({
      timeout: 12000,
    })
  }
  await ready(600000)
  await expect(p.locator('.ix-verdict')).toContainText('129.60')
  for (const id of manifest.sampleIds) {
    const buffer = await get('images/' + id + '.png')
    assert.equal(hash(buffer), manifest.images[id].sha256)
    const start = Date.now()
    await p
      .getByLabel('Screenshot file', { exact: true })
      .setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer })
    await expect(current).not.toContainText('Live 490M')
    await ready()
    const ms = Date.now() - start
    const raw = await p.locator('.ix-raw pre').first().textContent()
    const shown = await p.locator('.ix-verdict h2').innerText()
    const view = shown.includes('Figures agree')
      ? 'match'
      : shown.includes('Figures differ')
        ? 'different'
        : 'unknown'
    assert(['Figures agree', 'Figures differ', 'Needs review'].includes(shown), shown)
    const ref = cases.find((c) => c.id === id).checks
    const expected = ref.includes('different')
      ? 'different'
      : ref.includes('unknown')
        ? 'unknown'
        : 'match'
    const plain = verdict(audit(raw)).tone
    const barred = await p
      .locator('.ix-right input[aria-invalid=true]')
      .evaluateAll((arr) => arr.map((x) => x.getAttribute('aria-label')))
    const fields = await p
      .locator('.ix-right .ix-row input')
      .evaluateAll((arr) =>
        Object.fromEntries(arr.map((x) => [x.getAttribute('aria-label'), x.value])),
      )
    const confirm = p.getByRole('button', {
      name: 'I checked the selected figures against the image',
      exact: true,
    })
    const canConfirm = await confirm.isVisible()
    if (id === '099') {
      assert.equal(view, 'unknown')
      assert.equal(fields['Exit price'], '')
      assert.equal(canConfirm, false)
      const dl = p.waitForEvent('download')
      await click('Download report')
      const text = await readFile(await (await dl).path(), 'utf8')
      assert(text.includes('Needs review') && !text.includes('Figures agree'))
    }
    let scripted
    if (id === '017' && canConfirm) {
      await confirm.click()
      scripted = await p.locator('.ix-verdict h2').innerText()
      await click('Undo visual confirmation')
    }
    console.log(id, expected, view, ms, barred, scripted ?? '')
    record.results.push({
      id,
      expected,
      plain,
      view,
      raw,
      ms,
      fields,
      barred,
      canConfirm,
      scripted,
    })
    await writeFile(out, JSON.stringify(record, null, 2) + '\n')
  }
  await click('Turn off auto-read')
  await click('Clear image')
  assert.deepEqual(errors, [])
  console.log('Complete', out)
} finally {
  await ctx?.close()
  await server.close()
}
