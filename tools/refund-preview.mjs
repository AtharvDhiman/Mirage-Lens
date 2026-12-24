// Serve only the verified nested deployment files, never the workspace.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { refundSite } from './refund-site.mjs'

const { files, base } = refundSite()
const port = Number(process.env.LENS_PREVIEW_PORT || 4199)
assert(Number.isInteger(port) && port > 1023 && port <= 65535)
const host = '127.0.0.1'
const origin = 'http://' + host + ':' + port
const start = origin + base
const mime = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
}
const server = createServer((request, response) => {
  const path = request.url.split('?', 1)[0]
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return response.writeHead(405, { Allow: 'GET, HEAD' }).end()
  if (path === base.slice(0, -1) || path === base + 'check')
    return response.writeHead(308, { Location: path + '/' }).end()
  if (!path.startsWith(base)) return response.writeHead(404).end()
  const name = path.slice(base.length) + (path.endsWith('/') ? 'index.html' : '')
  const bytes = files.get(name)
  if (!bytes) return response.writeHead(404).end()
  response.writeHead(200, {
    'Content-Type': mime[extname(name)] || 'application/octet-stream',
    'Content-Length': bytes.length,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  })
  response.end(request.method === 'HEAD' ? undefined : bytes)
})

async function verifyRoutes() {
  const head = async (url) => fetch(url, { method: 'HEAD' })
  for (const [name, bytes] of files) {
    const response = await head(start + name)
    assert.equal(response.status, 200, name)
    assert.equal(Number(response.headers.get('content-length')), bytes.length, name)
    if (name !== '.nojekyll')
      assert.equal(response.headers.get('content-type'), mime[extname(name)], name)
  }
  for (const path of ['Mirage.html', 'manifest.json', '../package.json', '%2E%2E%2Fpackage.json'])
    assert.equal((await head(start + path)).status, 404, 'Unexpected preview route')
  assert.equal((await fetch(start, { method: 'POST' })).status, 405)
}

async function smoke(browser, offline) {
  const disk = new URL('../dist/Mirage.html', import.meta.url)
  const target = (offline ? disk.href : start) + '#/refund'
  // WebKit's offline switch also blocks local file and blob reads. Block
  // all HTTP(S) and sockets throughout, enabling native offline emulation
  // for interactions after those reads. Chromium stays offline throughout.
  const webkitFile = offline && browser.browserType().name() === 'webkit'
  const context = await browser.newContext({
    offline: offline && !webkitFile,
    serviceWorkers: 'block',
    acceptDownloads: false,
    reducedMotion: 'reduce',
  })
  const problems = []
  try {
    const allowed = (url) => !offline && url.startsWith(start)
    await context.route(/^https?:\/\//, (route) => {
      const req = route.request()
      if (allowed(req.url()) && ['GET', 'HEAD'].includes(req.method())) return route.continue()
      problems.push('Unexpected network request')
      return route.abort()
    })
    await context.routeWebSocket(/.*/, (socket) => {
      problems.push('Unexpected socket')
      socket.close()
    })
    context.on('request', (request) => {
      const url = request.url()
      if (/^https?:/.test(url) && !allowed(url)) problems.push('External request')
      if (url.startsWith('file:') && url.split('#')[0] !== disk.href)
        problems.push('External file dependency')
    })
    context.on('response', (response) => {
      if (response.status() >= 400) problems.push('HTTP ' + response.status())
    })
    const page = await context.newPage()
    page.on('pageerror', (e) => problems.push(e.message))
    page.setDefaultTimeout(12000)
    const sample = page.getByRole('button', { name: 'Try example', exact: true })
    await page.goto(target)
    if (webkitFile) await context.setOffline(true)
    await sample.waitFor()
    await sample.click()
    await page.waitForFunction(() =>
      document.body.innerText
        .replace(/\s+/g, '')
        .includes('₹150stillunaccountedforinthesescreenshots'),
    )
    await page.waitForFunction(
      (assets) =>
        Array.from(document.images).some(
          (image) =>
            image.naturalWidth > 400 &&
            (image.src.startsWith('data:image/png') || (assets && image.src.startsWith(assets))),
        ),
      offline ? null : start + 'assets/',
    )
    if (webkitFile) await context.setOffline(false)
    await page.reload()
    await sample.waitFor()
    assert.equal(new URL(page.url()).hash, '#/refund')
    await page.waitForFunction(() => /refund investigator/i.test(document.title))
    if (offline) {
      await page.getByRole('button', { name: 'Use my screenshots', exact: true }).click()
      const buffer = readFileSync(
        new URL('./vision/investigate/refunds/dev/approval.png', import.meta.url),
      )
      await page
        .locator('input[aria-label="Add screenshots"]')
        .setInputFiles({ name: 'test-screen.png', mimeType: 'image/png', buffer })
      await page.waitForFunction(
        (width) =>
          Array.from(document.images).some(
            (image) => image.naturalWidth === width && image.src.startsWith('blob:'),
          ),
        buffer.readUInt32BE(16),
      )
      if (webkitFile) await context.setOffline(true)
      const amount = page.getByLabel('Corrected amount', { exact: true })
      await amount.fill('INR 400.00')
      await page.getByRole('button', { name: 'Apply correction', exact: true }).click()
      await page
        .getByText(/Your edit.+400\.00/)
        .first()
        .waitFor()
      await page.getByRole('button', { name: 'Undo', exact: true }).click()
      await amount.waitFor()
      assert.equal(await amount.inputValue(), '', 'Manual entry should be reversible')
    } else {
      await page.goto(start + 'check/')
      const run = page.getByRole('button', { name: 'Run checks' })
      await run.waitFor()
      if (process.argv.includes('--device') && browser.browserType().name() === 'chromium') {
        await run.click()
        await page.waitForFunction(
          () => /passed|stopped/i.test(document.querySelector('#status').textContent),
          null,
          { timeout: 120000 },
        )
        const status = await page.locator('#status').innerText()
        assert.equal(status, '12/12 passed', await page.locator('#steps').innerText())
        console.log('Nested Chromium device checks', status)
      }
    }
    assert.deepEqual(problems, [])
    console.log(
      browser.browserType().name(),
      browser.version(),
      offline
        ? webkitFile
          ? 'HTTP and sockets blocked · disk example, refresh, manual upload, edit and undo'
          : 'offline example, refresh, manual upload, edit and undo'
        : 'nested example, refresh and device-check route',
      'passed',
    )
  } finally {
    await context.close()
  }
}
async function test() {
  await verifyRoutes()
  const { chromium, webkit } = await import('@playwright/test')
  for (const type of [chromium, webkit]) {
    if (type === webkit && !existsSync(type.executablePath())) {
      console.log(
        'WebKit is unavailable. Install it with npx playwright install webkit to include it.',
      )
      continue
    }
    const browser = await type.launch()
    try {
      await smoke(browser, false)
      await smoke(browser, true)
    } finally {
      await browser.close()
    }
  }
}

await new Promise((resolve, reject) => {
  server.once('error', reject)
  server.listen(port, host, resolve)
})
console.log('Local staged preview', start + '#/refund')
if (process.argv.includes('--test')) {
  try {
    await test()
  } finally {
    server.close()
    server.closeAllConnections()
  }
}
