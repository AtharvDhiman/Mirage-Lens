// Run the production OCR function in a clean Chromium tab on loopback.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

if (!process.argv[2]) throw Error('Pass a new path for the OCR JSON.')
const output = resolve(process.argv[2])
if (existsSync(output)) throw Error('Use a fresh filename.')
mkdirSync(dirname(output), { recursive: true })
const origin = 'http://127.0.0.1:4479'
const server = await createServer({
  configFile: resolve('vite.config.ts'),
  server: { host: '127.0.0.1', port: 4479, strictPort: true, hmr: false },
  cacheDir: resolve('.tmp/fieldtest/vite'),
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage()
  const denied = []
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue()
    if (url.origin !== origin || req.method() !== 'GET') {
      denied.push(url.hostname)
      return route.abort()
    }
    if (url.pathname === '/fieldtest')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset="utf-8">',
      })
    return route.continue()
  })
  await page.goto(origin + '/fieldtest')
  const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'))
  const record = {
    labelsSha256: manifest.labelsSha256,
    startedUtc: new Date().toISOString(),
    name: 'Tesseract.js',
    version: JSON.parse(readFileSync('node_modules/tesseract.js/package.json', 'utf8')).version,
    browser: 'Chromium ' + browser.version(),
    language: 'eng',
    pageSegmentation: 'SINGLE_BLOCK',
    results: {},
  }
  for (const name of Object.keys(manifest.images).sort()) {
    const bytes = readFileSync(new URL('./images/' + name + '.png', import.meta.url))
    if (createHash('sha256').update(bytes).digest('hex') !== manifest.images[name].sha256)
      throw Error('Input changed before inference.')
    const data = await page.evaluate(async (base64) => {
      const { scanText } = await import('/src/lens/ocr.ts')
      const img = new Image()
      img.src = 'data:image/png;base64,' + base64
      await img.decode()
      const start = performance.now()
      const read = await scanText(img, new AbortController().signal, () => {})
      return { seconds: Math.round(performance.now() - start) / 1000, raw: read.text }
    }, bytes.toString('base64'))
    record.results[name] = { pngSha256: createHash('sha256').update(bytes).digest('hex'), ...data }
    console.log(name, data.seconds)
  }
  if (denied.length) throw Error('Unexpected network request.')
  writeFileSync(output, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' })
} finally {
  await browser?.close()
  await server.close()
}
