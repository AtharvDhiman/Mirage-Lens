// Development-only comparison on fictional examples. No answer key is imported.
import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { cpus } from 'node:os'
import { engines } from '../../../../../apps/web/src/lens/refund/prompts.ts'
if (!process.argv.includes('--run-490m'))
  throw Error('Use --run-490m for free local CPU inference, approximately 375 MB on first run.')
const url = new URL('dev/groups.json', import.meta.url)
const dev = JSON.parse(readFileSync(url))
const dir = '.tmp/row-prompts-' + Date.now()
mkdirSync(dir, { recursive: true })
console.log(dir)
const server = await createServer({
  server: { host: '127.0.0.1', port: 4374, strictPort: true, hmr: false, watch: null },
  logLevel: 'error',
})
await server.listen()
const ctx = await chromium.launchPersistentContext(resolve('.tmp/wasm-check-chrome'), {
  channel: 'chrome',
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Test) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
  viewport: { width: 390, height: 844 },
  isMobile: true,
})
try {
  const p = ctx.pages()[0]
  const base = 'http://127.0.0.1:4374/'
  await p.route(base, (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  )
  await p.goto(base)
  await p.evaluate(async () => {
    const { VisionSession, scanText } = await import('/src/lens/ocr.ts')
    window.v = new VisionSession()
    window.ocr = scanText
  })
  const runs = []
  for (const [n, kind] of [
    [6, 'status'],
    [7, 'posting'],
    [2, 'direction'],
    [3, 'status'],
    [5, 'status'],
  ]) {
    const file = dev[n - 1].files.at(-1)
    const src =
      'data:image/png;base64,' + readFileSync(new URL(file, import.meta.url)).toString('base64')
    const prompts = {
      status: [
        'Copy the printed status. Use ? if unreadable.',
        'What is the transaction status? Return the exact words around credited, including any future wording.',
      ],
      direction: [
        'Which column contains the amount for the first transaction, credit or debit? Copy the heading.',
        'Transcribe the first transaction including the column heading, posting ID and amount.',
      ],
      posting: [
        'Copy the posting ID exactly including any * or ? marks.',
        'Transcribe the reference label and its value. Use ? for hidden characters.',
      ],
    }[kind]
    const result = await p.evaluate(
      async ({ prompts, kind, src }) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const signal = new AbortController().signal
        const { lines } = await window.ocr(img, signal, () => {})
        const target = lines.find((l) =>
          kind === 'status'
            ? /status|credited|pending|amount/i.test(l.text)
            : /posting|credit|debit/i.test(l.text),
        )
        const box = target?.box
        const y = kind === 'direction' ? 0 : Math.max(0, (box?.y ?? 0.5) - 0.12)
        const region = {
          x: 0,
          width: 1,
          y,
          height: Math.min(1 - y, kind === 'direction' ? 0.85 : 0.49),
        }
        const results = []
        for (const prompt of prompts) {
          const start = performance.now()
          const raw = await window.v.run(img, prompt, signal, () => {}, region)
          results.push({ prompt, raw, ms: Math.round(performance.now() - start) })
        }
        return { region, results }
      },
      { src, prompts, kind },
    )
    runs.push({ file, kind, ...result })
    console.log(
      file,
      kind,
      result.results.map((r) => [r.raw.slice(0, 100), r.ms]),
    )
    writeFileSync(
      dir + '/trial-' + n + '.json',
      JSON.stringify(
        { model: engines.mobile, cpu: cpus()[0].model, browser: ctx.browser().version(), runs },
        null,
        2,
      ) + '\n',
      { flag: 'wx' },
    )
  }
} finally {
  await ctx.close()
  await server.close()
}
