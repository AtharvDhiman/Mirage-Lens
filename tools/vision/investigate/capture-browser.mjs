// Run the actual production worker against the preselected browser subset.
// A dedicated test profile can reuse the browser's immutable public model files.
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const file = process.argv[2]
if (!file || existsSync(file)) throw Error('Provide a new output JSON path')
mkdirSync(dirname(resolve(file)), { recursive: true })
const here = resolve('tools/vision/investigate')
const folder = resolve(here, 'fieldtest')
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))
const hash = (data) => createHash('sha256').update(data).digest('hex')
const source = readFileSync('dist/reader/vision-worker.mjs', 'utf8')
const revision = source.match(/const REVISION = '([a-f0-9]+)'/)[1]
const prompt = read(resolve(here, 'run.json')).prompts.transcribe
const port = 4398
const server = await preview({
  configFile: resolve('vite.config.ts'),
  preview: { host: '127.0.0.1', port, strictPort: true },
  logLevel: 'error',
})
let ctx
try {
  ctx = await chromium.launchPersistentContext(resolve('.tmp/fieldtest-chrome'), {
    channel: 'chrome',
    headless: true,
  })
  const page = await ctx.newPage()
  const bad = []
  ctx.on('request', (req) => {
    if (req.url().startsWith('http') && !['GET', 'HEAD'].includes(req.method()))
      bad.push(req.method())
  })
  await page.goto('http://127.0.0.1:' + port + '/')
  page.on('console', (m) => {
    if (m.text().startsWith('Model:')) console.log(m.text())
  })
  const gpu = await page.evaluate(async () => {
    const adapter = await navigator.gpu?.requestAdapter()
    if (!adapter?.features.has('shader-f16')) throw Error('WebGPU with shader-f16 is required')
    window.reader = new Worker('./reader/vision-worker.mjs', { type: 'module' })
    return { vendor: adapter.info.vendor, architecture: adapter.info.architecture }
  })
  async function transcribe(bytes) {
    const start = performance.now()
    const raw = await page.evaluate(
      async ({ encoded, prompt }) => {
        const bitmap = await createImageBitmap(
          new Blob([Uint8Array.from(atob(encoded), (v) => v.charCodeAt(0))], { type: 'image/png' }),
        )
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Model timeout')), 600000)
          window.reader.onmessage = ({ data }) => {
            if (data.type === 'progress') {
              console.log('Model: ' + data.message)
              return
            }
            clearTimeout(timer)
            if (data.type === 'done') resolve(data.raw)
            else reject(Error(data.message))
          }
          window.reader.onerror = () => {
            clearTimeout(timer)
            reject(Error('Reader crashed'))
          }
          window.reader.postMessage({ bitmap, prompt, cropped: false }, [bitmap])
        })
      },
      { encoded: bytes.toString('base64'), prompt },
    )
    return {
      raw,
      seconds: Number(((performance.now() - start) / 1000).toFixed(3)),
      pngSha256: hash(bytes),
    }
  }
  console.log('WebGPU', gpu)
  const warmup = await transcribe(readFileSync(resolve(here, 'receipt.png')))
  console.log('Unscored receipt warm-up', warmup.seconds)
  const manifestPath = resolve(folder, 'manifest.json')
  for (let i = 0; !existsSync(manifestPath) && i < 120; i++) await delay(2500)
  const manifest = read(manifestPath)
  const record = {
    labelsSha256: manifest.labelsSha256,
    startedUtc: new Date().toISOString(),
    name: 'cynthiateeters/VisionPsy2-850M-ONNX',
    revision,
    prompt,
    browser: 'Chrome ' + ctx.browser().version(),
    gpu,
    workerSha256: hash(source.replaceAll('\r\n', '\n')),
    warmup,
    results: {},
  }
  for (const id of manifest.sampleIds) {
    const bytes = readFileSync(resolve(folder, 'images', id + '.png'))
    if (hash(bytes) !== manifest.images[id].sha256) throw Error('Input changed')
    const result = await transcribe(bytes)
    console.log(id, result.seconds)
    record.results[id] = result
    writeFileSync(file + '.partial', JSON.stringify(record, null, 2) + '\n')
  }
  if (bad.length) throw Error('Unexpected network method')
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' })
} finally {
  await ctx?.close()
  await server.close()
}
