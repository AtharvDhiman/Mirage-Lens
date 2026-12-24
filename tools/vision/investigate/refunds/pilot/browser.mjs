// Signed-out route checks with fictional images only. No model consent, device
// assumption or uploaded study record. Serve the built output under its Pages path.
import { chromium, webkit, expect } from '@playwright/test'
import { preview } from 'vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { aggregate } from './import.mjs'

const options = process.argv.slice(2)
const live = options.includes('--live')
const option = (name) =>
  options.find((s) => s.startsWith('--' + name + '='))?.slice(name.length + 3)
const revision = option('source')
if (revision) assert.match(revision, /^[a-f0-9]{40}$/)
const base = '/Mirage-Lens/'
const hosted = 'https://atharvdhiman.github.io' + base
const url = live ? hosted : 'http://127.0.0.1:4392' + base
const server = live
  ? null
  : await preview({
      configFile: false,
      base,
      build: { outDir: resolve(option('dist') ?? 'dist') },
      preview: { host: '127.0.0.1', port: 4392, strictPort: true },
    })
async function exercise(engine) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
    const problems = []
    page.on('pageerror', (error) => problems.push(error.name))
    page.on('response', (r) => {
      if (r.status() >= 400) problems.push('HTTP ' + r.status())
    })
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push('Console error')
    })
    await page.route('**/*', (route) => {
      const request = route.request()
      const address = request.url()
      if (
        ['data:', 'blob:'].some((s) => address.startsWith(s)) ||
        (address.startsWith(url) &&
          !address.includes('?') &&
          request.method() === 'GET' &&
          !address.includes('vision-worker'))
      )
        return route.continue()
      problems.push('Unexpected request')
      return route.abort()
    })
    await page.goto(url + '#/refund/study', { timeout: 90000 })
    const title = page.getByRole('heading', { name: 'Where did the refund go?' })
    await expect(title).toBeVisible({ timeout: 45000 })
    await page.reload()
    await expect(title).toBeVisible({ timeout: 45000 })
    await expect(page.getByRole('link', { name: /Open the public/ })).toHaveAttribute(
      'href',
      hosted + '#/refund/study',
    )
    await expect(page.locator('aside img')).toHaveJSProperty('naturalHeight', 328, {
      timeout: 30000,
    })
    await expect(page.getByRole('button', { name: 'Start two cases' })).toBeDisabled()
    await expect(page.getByLabel('Allow VisionPsy2')).not.toBeChecked()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    await page.getByRole('link', { name: /Device check/ }).tap()
    await expect(page).toHaveURL(url + '#/refund/device')
    await page.getByLabel('Test setup').selectOption('emulated')
    await page.getByLabel('I agree to this local').check()
    await expect(page.getByLabel('Optional · Allow VisionPsy2')).not.toBeChecked()
    await page.getByRole('button', { name: 'Run device checks' }).tap()
    await expect(page.getByRole('heading', { name: 'Device results' })).toBeVisible({
      timeout: 110000,
    })
    await expect(page.locator('.rp-test b')).toHaveText([
      'Account mismatch · Passed',
      'Matching credit · Passed',
      'Pending entry · Passed',
    ])
    const save = page.getByRole('button', { name: 'Download anonymous result' })
    await expect(save).toBeDisabled()
    await page.getByLabel('I want to save').check()
    const download = page.waitForEvent('download')
    await save.tap()
    const file = await download
    const exported = JSON.parse(readFileSync(await file.path(), 'utf8'))
    const report = aggregate([exported], true)
    assert.equal(report.automation.allFixtureChecksPassed, 1)
    assert.equal(report.automation.requestedVisual, 0)
    if (revision) assert.equal(report.build, revision)
    await page.getByRole('button', { name: 'Clear results' }).tap()
    await expect(page.getByLabel('I agree to this local')).not.toBeChecked()
    assert.deepEqual(problems, [])
    console.log(
      engine.name(),
      browser.version(),
      url,
      report.build,
      'Study link, QR, consent, 3 OCR fixture checks, anonymous export and reset passed. Browser automation only.',
    )
  } finally {
    await browser.close()
  }
}
try {
  for (const engine of [chromium, webkit]) await exercise(engine)
} finally {
  await server?.close()
}
