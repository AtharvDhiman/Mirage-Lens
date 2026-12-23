// Only synthetic pixels enter the readers. No fixture names, keys or OCR hints.
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { cpus, totalmem, platform } from 'node:os'
import { resolve } from 'node:path'
import {
  engines,
  promptVersion,
  transcript,
  targeted,
} from '../../../../apps/web/src/lens/refund/prompts.ts'

if (!process.argv.includes('--run-490m')) {
  console.log(
    'Opt in with --run-490m for local CPU inference (~358 MB + runtime). Optional --dev, --chrome and --resume=<fresh directory under .tmp/>.',
  )
  process.exit(0)
}
const root = resolve(
  'tools/vision/investigate/refunds',
  process.argv.includes('--round2') ? 'round2' : '.',
)
const sha = (b) => createHash('sha256').update(b).digest('hex')
const crops = process.argv.includes('--crops')
const dev = crops || process.argv.includes('--dev')
const chrome = process.argv.includes('--chrome')
const split = crops ? 'crops' : dev ? 'dev' : 'eval'
const dir =
  process.argv.find((x) => x.startsWith('--resume='))?.slice(9) ||
  '.tmp/refund-' + split + '-' + Date.now()
if (!/^\.tmp\/[\w-]+$/.test(dir)) throw Error('Choose a separate .tmp directory')
mkdirSync(dir, { recursive: true })
console.log('Saving to', dir)
const hashes = Object.fromEntries(
  [
    'tools/vision/vision-worker-mobile.mjs',
    'apps/web/src/lens/ocr.ts',
    'apps/web/src/lens/ocrPixels.ts',
    'apps/web/src/lens/refund/prompts.ts',
  ].map((file) => [file, sha(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'))]),
)
const inputs = JSON.parse(readFileSync(root + '/index.json', 'utf8')).images.filter((x) =>
  crops ? /^dev\/(pending|posted|cropped)\.png$/.test(x.file) : x.file.startsWith(split + '/'),
)
if (!inputs.length) throw Error('Missing inputs')
const server = await createServer({
  server: { host: '127.0.0.1', port: 4374, strictPort: true, hmr: false, watch: null },
  logLevel: 'error',
})
let ctx
try {
  await server.listen()
  ctx = await chromium.launchPersistentContext(
    resolve(chrome ? '.tmp/wasm-check-chrome' : '.tmp/refunds-chromium'),
    {
      channel: chrome ? 'chrome' : undefined,
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Test) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
      headless: true,
      reducedMotion: 'reduce',
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    },
  )
  const p = ctx.pages()[0]
  p.on('pageerror', (e) => console.error(e.message))
  const base = 'http://127.0.0.1:4374/'
  await p.route(base, (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  )
  await p.goto(base)
  const cached = await p.evaluate(async () => {
    const { VisionSession, scanText } = await import('/src/lens/ocr.ts')
    window.reader = new VisionSession()
    if (!window.reader.mobile) throw Error('Unexpected model')
    window.scan = scanText
    return (await caches.keys()).filter((x) => x.startsWith('mirage-visionpsy2-490m'))
  })
  const config = {
    split,
    hashes,
    model: engines.mobile,
    promptVersion,
    transcript,
    targeted,
    backend: 'WASM 490M Q4_K_M / Q8 projection · Android emulation',
    browser: ctx.browser()?.version(),
    platform: platform(),
    cpu: cpus()[0].model,
    logicalCpus: cpus().length,
    ramGiB: Math.round(totalmem() / 2 ** 30),
  }
  const info = dir + '/config.json'
  if (existsSync(info)) {
    if (JSON.stringify(config) !== JSON.stringify(JSON.parse(readFileSync(info, 'utf8'))))
      throw Error('Settings changed')
  } else writeFileSync(info, JSON.stringify(config, null, 2) + '\n', { flag: 'wx' })
  let first = true
  for (const { file, sha256 } of inputs) {
    if (!/^(eval|dev)\/[\w-]+\.png$/.test(file)) throw Error('Unexpected input path')
    const bytes = readFileSync(root + '/' + file)
    if (sha(bytes) !== sha256) throw Error('Input changed')
    const to = dir + '/' + file.split('/')[1].replace('.png', '.json')
    if (existsSync(to)) {
      if (JSON.parse(readFileSync(to, 'utf8')).sha256 !== sha256) throw Error('Capture mismatch')
      continue
    }
    const started = new Date().toISOString()
    const result = await p.evaluate(
      async ({ src, prompt, crops }) => {
        const image = new Image()
        image.src = src
        await image.decode()
        const signal = new AbortController().signal
        const start = performance.now()
        const { text, lines } = await window.scan(image, signal, () => {})
        const region = crops
          ? (await import('/src/lens/refund/parse.ts')).bounds(
              lines.filter((l) => /amount|status/i.test(l.text)).map((l) => l.box),
            )
          : undefined
        if (crops && !region) throw Error('No grounded region')
        const t = performance.now()
        const ocrMs = Math.round(t - start)
        let readyMs,
          error,
          vision = ''
        try {
          vision = await window.reader.run(
            image,
            prompt,
            signal,
            (m) => {
              if (m.startsWith('Reading locally')) readyMs = Math.round(performance.now() - t)
            },
            region,
          )
        } catch (e) {
          error = e.message
        }
        return {
          raw: text,
          lines,
          vision,
          region,
          ocrMs,
          visionMs: Math.round(performance.now() - t),
          readyMs,
          error,
        }
      },
      {
        src: 'data:image/png;base64,' + bytes.toString('base64'),
        crops,
        prompt: crops ? targeted : transcript,
      },
    )
    const entry = { sha256, started, first, cached: cached.length > 0, ...result }
    writeFileSync(to, JSON.stringify(entry, null, 2) + '\n', { flag: 'wx' })
    console.log(file, result.ocrMs, result.visionMs, result.error ?? 'OK')
    if (result.error) process.exitCode = 1
    first = false
  }
} finally {
  await ctx?.close()
  await server.close()
}
