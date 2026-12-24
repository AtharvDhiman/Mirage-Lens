// Fictional packets only. Exercise the shipped UI and read its committed React
// state inside an isolated Playwright context. No data hooks in the web build.
import { preview } from 'vite'
import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { cpus } from 'node:os'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const flag = (name, fallback) =>
  args.find((s) => s.startsWith('--' + name + '='))?.slice(name.length + 3) ?? fallback
const gpu = args.includes('--run-850m')
const cpu = args.includes('--run-490m')
const dev = args.includes('--dev')
const port = Number(flag('port', 4374))
const dist = resolve(flag('dist', 'dist'))
const arms = flag('arms', gpu ? 'gpu' : cpu ? 'ocr,assisted,vision' : 'ocr').split(',')
assert(
  arms.every(
    (a) =>
      a === 'ocr' ||
      (cpu && ['assisted', 'vision', 'baseline'].includes(a)) ||
      (gpu && a === 'gpu'),
  ) && !(cpu && gpu),
  'Use --run-490m or --run-850m explicitly for local model downloads',
)
const live = args.includes('--live')
const regression = args.includes('--regression')
const input = new URL(regression ? '../round3/' : './', import.meta.url)
const dir = resolve('.tmp/run4-' + Date.now())
mkdirSync(dir, { recursive: true })
console.log('Output', dir)
const sha = (b) => createHash('sha256').update(b).digest('hex')
const read = (file) => readFileSync(new URL(file, input))
assert.equal(
  sha(read('fixtures.freeze.json')),
  regression
    ? 'd52559e7f69433d09cce2ab28c170aa8e09e10f716a2a519859292f38620c347'
    : '121a0aaa003917d1c051c61da7c86317243c5034381c79e038ba8ae4312b916e',
)
const pins = JSON.parse(read('fixtures.freeze.json')).sha256
function json(path) {
  const name = (dev ? 'dev/' : '') + path
  const bytes = read(name)
  assert.equal(sha(bytes), pins[name])
  return JSON.parse(bytes)
}
const groups = json('groups.json'),
  schedule = json('schedule.json')
const byFile = new Map(json('index.json').images.map(({ file, sha256 }) => [file, sha256]))
const requested = flag('ids', '').split(',').filter(Boolean)
const url = live ? 'https://atharvdhiman.github.io/Mirage-Lens' : 'http://127.0.0.1:' + port
const server = live
  ? null
  : await preview({
      configFile: false,
      build: { outDir: dist },
      preview: { port, host: '127.0.0.1', strictPort: true, open: false },
      logLevel: 'error',
    })
const options = {
  channel: args.includes('--chromium') ? undefined : 'chrome',
  reducedMotion: 'reduce',
  ...(gpu
    ? { viewport: { width: 1440, height: 930 } }
    : {
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Test) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
        isMobile: true,
        hasTouch: true,
        viewport: { width: 390, height: 844 },
      }),
}
const profile = flag('profile', gpu ? 'fieldtest-chrome' : 'wasm-check-chrome')
assert(/^[a-z0-9-]+$/.test(profile))
const save = (name, data) =>
  writeFileSync(dir + '/' + name + '.json', JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
const html = readFileSync(dist + '/index.html', 'utf8')
const bundle = html.match(/src="\.\/(assets\/index-[^"]+\.js)"/)[1]
assert(existsSync(dist + '/' + bundle))
const meta = {
  started: new Date(),
  live,
  regression,
  order: 'seeded-43',
  dev,
  arms,
  cpu: cpus()[0].model,
  bundle,
  sha256: sha(readFileSync(dist + '/' + bundle)),
  options,
}
let ctx
try {
  ctx = await chromium.launchPersistentContext(resolve('.tmp/' + profile), options)
  const page = ctx.pages()[0]
  const violations = []
  let allow = false
  await ctx.route('**/*', (r) => {
    const req = r.request(),
      u = new URL(req.url())
    if (!/^https?:$/.test(u.protocol)) return r.continue()
    if (
      req.method() === 'GET' &&
      ((u.href.startsWith(url + '/') && !u.search) ||
        (allow && u.protocol === 'https:' && /(^|\.)(huggingface\.co|hf\.co)$/.test(u.hostname)))
    )
      return r.continue()
    violations.push(u.origin)
    return r.abort()
  })
  save('acquisition', { ...meta, browser: ctx.browser().version() })
  await page.addInitScript(() => {
    window.calls = []
    window.workers = new Set()
    const original = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (data, ...rest) {
      if (data?.bitmap && typeof data.prompt === 'string') {
        const start = performance.now()
        const call = {
          workerCold: !window.workers.has(this),
          setupMs: null,
          heapBefore: performance.memory?.usedJSHeapSize ?? null,
          prompt: data.prompt,
          cropped: !!data.cropped,
          width: data.bitmap.width,
          height: data.bitmap.height,
          ms: null,
        }
        window.workers.add(this)
        window.calls.push(call)
        const done = ({ data }) => {
          if (data.type === 'progress') {
            if (data.message?.startsWith('Reading locally') && call.setupMs == null)
              call.setupMs = Math.round(performance.now() - start)
            return
          }
          call.heapAfter = performance.memory?.usedJSHeapSize ?? null
          this.removeEventListener('message', done)
          call.ms = Math.round(performance.now() - start)
          call.raw = data.raw ?? null
        }
        this.addEventListener('message', done)
      }
      return original.call(this, data, ...rest)
    }
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.name))
  for (const arm of arms) {
    const ids =
      arm === 'baseline'
        ? schedule.timingIds
        : arm === 'gpu'
          ? schedule.gpuIds
          : groups.map((g) => g.id)
    const rank = (g) => sha('43-' + g.id)
    const ordered = [...groups].sort((a, b) => rank(a).localeCompare(rank(b)))
    for (const { id, files } of ordered.filter(
      (g) => ids.includes(g.id) && (!requested.length || requested.includes(g.id)),
    )) {
      const inputs = files.map((file, i) => {
        const buffer = read(file)
        assert.equal(sha(buffer), byFile.get(file))
        return {
          name:
            (args.includes('--renamed')
              ? 'unrelated-name-' + i
              : file.split('/').pop().split('.')[0]) + '.png',
          mimeType: 'image/png',
          buffer,
        }
      })
      allow = false
      await page.goto(url + '/#/refund')
      await page.reload()
      assert.equal(await page.locator('script[type=module]').getAttribute('src'), './' + bundle)
      const button = (name) => page.getByRole('button', { name, exact: true })
      await button('Use my screenshots').click()
      await page
        .getByLabel('Reader mode')
        .selectOption(arm === 'vision' || arm === 'ocr' ? arm : 'assisted')
      if (arm !== 'ocr') {
        allow = true
        await page.getByLabel('Allow local VisionPsy2').check()
      }
      const picker = page.getByLabel('Add screenshots', { exact: true })
      await page.evaluate(() => {
        window.first = null
        window.end = null
        document.addEventListener(
          'change',
          () => {
            window.started = performance.now()
            const observer = new MutationObserver(() => {
              const stable = document.querySelector('.rf-result h2')
              if (!window.first && (stable || document.querySelector('.rf-provisional')))
                window.first = performance.now()
              if (stable) {
                window.end = performance.now()
                observer.disconnect()
              }
            })
            observer.observe(document.querySelector('.rf'), {
              subtree: true,
              childList: true,
              characterData: true,
            })
          },
          { once: true, capture: true },
        )
      })
      await picker.setInputFiles(inputs)
      await page.waitForFunction(() => window.end != null, null, { timeout: 1200000 })
      const record = await page.evaluate(() => {
        const main = document.querySelector('.rf')
        let node = main[Object.keys(main).find((k) => k.startsWith('__reactFiber'))]
        while (node.return) node = node.return
        let frame, view
        function walk(f) {
          if (!f || view) return
          if (f.tag === 0)
            for (let h = f.memoizedState; h; h = h.next) {
              const x = h.memoizedState
              if (x?.docs && x.changes) frame = x
              if (x?.[0]?.summary?.json && x[0].result?.groups) view = x[0]
            }
          walk(f.child)
          walk(f.sibling)
        }
        walk(node.stateNode.current)
        if (!frame || !view) throw Error('Expected production case and summary')
        const docs = frame.docs.map(
          ({ id, read, error, stats, digest, ocrCached, fullCached }) => ({
            id,
            read,
            error,
            stats,
            digest,
            ocrCached,
            fullCached,
          }),
        )
        return {
          docs,
          result: view.result,
          events: view.rows.map((r) => r.event),
          layout: view.rows.map((r) => r.layout ?? null),
          heading: Array.from(document.querySelectorAll('.rf-result h2'), (el) =>
            el.textContent.trim(),
          ).join(' / '),
          report: JSON.parse(view.summary.json),
          corrections: Object.keys(frame.changes).length,
          cancelled: false,
          elapsedMs: Math.round(window.end - window.started),
          firstMs: Math.round(window.first - window.started),
          calls: window.calls,
        }
      })
      assert.deepEqual(errors, [])
      assert.deepEqual(violations, [])
      assert.deepEqual(
        record.docs.map((d) => d.digest),
        files.map((f) => byFile.get(f)),
      )
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        button('Download JSON').click(),
      ])
      assert.deepEqual(JSON.parse(readFileSync(await download.path())), record.report)
      const failure = record.docs.find((d) => d.error)?.error
      save(arm + '-' + id, { id, arm, ...record, failure })
      // Inspect after timing and download. All inputs are sealed fictional
      // uploads. Capture the on-screen explanation, without confirming a field.
      if (
        !dev &&
        !regression &&
        arm === 'assisted' &&
        (record.calls.length || ['03', '39'].includes(id))
      ) {
        const selected = record.events.findIndex((e) => e.posting)
        if (selected >= 0) {
          await page.locator('.rf-chain button').nth(selected).click({ timeout: 10000 })
          const why = page.locator('.rf-why')
          await why.locator('summary').click({ timeout: 10000 })
          await page.evaluate(() => document.fonts.ready)
          const label = page.getByRole('group', { name: 'Recipient comparison' })
          const target = (await label.count()) ? label : why
          await target.evaluate((el) => el.scrollIntoView({ block: 'start' }))
          await page.screenshot({
            path: dir + '/evidence-' + id + '.png',
            animations: 'disabled',
            timeout: 12000,
          })
        }
      }
      console.log(
        arm,
        id,
        record.elapsedMs,
        'ms',
        record.calls.length,
        'calls',
        failure ?? 'complete',
      )
    }
  }
} finally {
  await ctx?.close()
  server?.httpServer.close()
}
