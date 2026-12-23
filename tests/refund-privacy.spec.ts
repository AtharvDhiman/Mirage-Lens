import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const fixture = (name: string) => 'tools/vision/investigate/refunds/dev/' + name + '.png'
const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const picker = (page: Page) => page.locator('input[aria-label="Add screenshots"]')
const mode = (page: Page) => page.getByLabel('Reader mode')
const consent = (page: Page) => page.getByRole('checkbox', { name: /Allow local VisionPsy2/ })
const viewer = (page: Page) => page.locator('.rf-view')
const privateData =
  /private-statement|PX-986|AX-724|PY-538|RF-267|VN-345|TX-643|TX-928|LK-753|LK-486|data:image|blob:|https?:|Order ID:|Posting ID:/i

// Block unexpected requests even if the assertion later fails. Keep the
// rejected URL and all financial data out of test logs.
async function localOnly(page: Page, baseURL: string | undefined) {
  const origin = new URL(baseURL!).origin
  const rejected: string[] = []
  const calls: string[] = []
  await page.context().routeWebSocket(/.*/, (socket) => {
    rejected.push('WebSocket')
    return socket.close()
  })
  await page.context().route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (!/^https?:$/.test(url.protocol)) return route.continue()
    const allowed =
      /^\/(?:assets\/[\w.-]+-[\w-]{8}\.(?:js|css|png|woff2)|mirage\.svg|reader\/(?:worker\.min\.js|eng\.traineddata\.gz|tesseract-core-[\w-]+\.wasm\.js))?$/
    if (
      request.method() !== 'GET' ||
      url.origin !== origin ||
      url.search ||
      !allowed.test(url.pathname)
    ) {
      rejected.push(request.method() + ' ' + request.resourceType())
      return route.abort()
    }
    calls.push(url.pathname)
    return route.continue()
  })
  return { rejected, calls }
}

async function deliver(page: Page, source: string, type: 'drop' | 'paste') {
  const bytes = (await readFile(fixture(source))).toString('base64')
  await page.locator('main.rf').evaluate(
    (target, { bytes, type }) => {
      const data = new DataTransfer()
      const body = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))
      data.items.add(new File([body], 'private-statement.png', { type: 'image/png' }))
      const options = { bubbles: true, cancelable: true }
      if (type === 'paste')
        target.dispatchEvent(new ClipboardEvent(type, { ...options, clipboardData: data }))
      else target.dispatchEvent(new DragEvent(type, { ...options, dataTransfer: data }))
    },
    { bytes, type },
  )
}

async function readPage(page: Page, number: number, text: RegExp) {
  await expect(action(page, 'Page ' + number)).toBeVisible()
  await expect(action(page, 'Cancel reading')).toHaveCount(0, { timeout: 30000 })
  await action(page, 'Page ' + number).click()
  await expect(viewer(page)).toContainText('OCR only')
  await expect(viewer(page).locator('pre').first()).toHaveText(text)
}

async function exported(page: Page, format: 'HTML' | 'JSON', path: string) {
  const download = page.waitForEvent('download')
  await action(page, 'Download ' + format).click()
  const file = await download
  expect(file.suggestedFilename()).not.toMatch(privateData)
  await file.saveAs(path)
  const body = await readFile(path, 'utf8')
  expect(body).not.toMatch(privateData)
  return body
}

test('drag and paste read the actual pixels, reject a damaged PNG and retain good pages', async ({
  page,
  baseURL,
}) => {
  const network = await localOnly(page, baseURL)
  await page.goto('/#/refund')
  await action(page, 'Use my screenshots').click()
  await deliver(page, 'approval', 'drop')
  await readPage(page, 1, /Status: Approved/i)
  await deliver(page, 'credit', 'paste')
  await readPage(page, 2, /Status: Credited/i)
  // Correct PNG signature, corrupt image body. Decoding must fail safely.
  await picker(page).setInputFiles({
    name: 'private-statement.png',
    mimeType: 'image/png',
    buffer: (await readFile(fixture('order'))).subarray(0, 32),
  })
  await expect(page.getByText(/Use a valid PNG or JPEG/)).toBeVisible()
  await expect(action(page, 'Page 3')).toHaveCount(0)
  await readPage(page, 1, /Approved/i)
  await readPage(page, 2, /Credited/i)
  await expect(viewer(page)).not.toContainText('Saved model response')
  expect(network.calls).toContain('/reader/worker.min.js')
  expect(network.rejected).toEqual([])
  expect(page.url()).toMatch(/\/#\/refund$/)
  expect(JSON.stringify(await page.context().storageState({ indexedDB: true }))).not.toMatch(
    privateData,
  )
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toMatch(privateData)
  const url = await viewer(page).locator('img').getAttribute('src')
  expect(url).toMatch(/^blob:/)
  await action(page, 'Clear case').click()
  await expect(page.getByRole('heading', { name: 'Add your screenshots' })).toBeVisible()
  await expect(action(page, 'Page 1')).toHaveCount(0)
  expect(
    await page.evaluate(async (src) => {
      try {
        return (await fetch(src!)).ok
      } catch {
        return false
      }
    }, url),
  ).toBe(false)
})

test('replacing a saved page changes both sanitized downloads and the printable offline view', async ({
  page,
  baseURL,
  browserName,
}, info) => {
  const network = await localOnly(page, baseURL)
  await page.goto('/#/refund')
  await action(page, 'Try example').click()
  await action(page, 'Page 5').click()
  await expect(viewer(page)).toContainText('Saved model response')
  const before = JSON.parse(await exported(page, 'JSON', info.outputPath('partial.json')))
  expect(before.groups).toMatchObject([
    { approved: 40000, credited: 25000, initiated: 15000, gap: 15000 },
  ])
  expect(network.calls.some((path) => path.startsWith('/reader/'))).toBe(false)
  await page.locator('input[aria-label="Replace screenshot"]').setInputFiles({
    name: 'private-statement.png',
    mimeType: 'image/png',
    buffer: await readFile(fixture('posted')),
  })
  await readPage(page, 5, /Status: Credited/i)
  await viewer(page).getByLabel('Field to review').selectOption('posting')
  await viewer(page).getByLabel('Corrected posting id').fill('PX-986')
  await action(page, 'Apply correction').click()
  await expect(viewer(page)).toContainText('PX-986')
  await page.context().setOffline(true)
  const path = info.outputPath('refund.html')
  const html = await exported(page, 'HTML', path)
  const json = JSON.parse(await exported(page, 'JSON', info.outputPath('refund.json')))
  expect(json).toMatchObject({ schema: 'mirage-refund-summary-v1', unit: 'paise', currency: 'INR' })
  expect(json.groups).toMatchObject([{ approved: 40000, credited: 40000, initiated: 0, gap: 0 }])
  expect(json.rows).toHaveLength(5)
  expect(json.rows).toContainEqual(
    expect.objectContaining({
      image: 'Image 5',
      reader: 'ocr',
      saved: false,
      amount: 15000,
      disposition: 'counted',
      edited: true,
      changed: ['posting'],
    }),
  )
  expect(html).toContain("default-src 'none'")
  expect(html).not.toMatch(/<(?:script|iframe|img|link|form)\b/i)
  const opened = await page.context().newPage()
  // Playwright WebKit's offline switch also blocks file URLs. Reject every
  // HTTP(S) request explicitly before permitting a disk navigation there.
  await opened.route(/^https?:/, (route) => {
    network.rejected.push('Network request from downloaded report')
    return route.abort()
  })
  if (browserName === 'webkit') await opened.context().setOffline(false)
  await opened.emulateMedia({ media: 'print' })
  await opened.goto(pathToFileURL(path).href)
  await expect(opened.getByRole('heading', { name: 'Refund summary' })).toBeVisible()
  await expect(opened.locator('.figure')).toHaveText(json.groups[0].calculation)
  await expect(opened.locator('article')).toHaveCount(json.rows.length)
  await expect(opened.locator('.note')).toHaveText(json.note)
  if (browserName === 'chromium')
    expect((await opened.pdf()).subarray(0, 4).toString()).toBe('%PDF')
  expect(network.rejected).toEqual([])
})

test('an unavailable desktop model never starts a download and OCR can re-read the page', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
  const network = await localOnly(page, baseURL)
  await page.goto('/#/refund')
  await action(page, 'Use my screenshots').click()
  await mode(page).selectOption('vision')
  await picker(page).setInputFiles(fixture('approval'))
  const start = action(page, 'Read all pages')
  await expect(start).toBeDisabled()
  await expect(page.locator('#rf-reader')).toContainText('810 MB')
  await consent(page).check()
  await start.click()
  await expect(viewer(page)).toContainText('WebGPU is unavailable')
  expect(network.calls.some((path) => path.startsWith('/reader/'))).toBe(false)
  await mode(page).selectOption('ocr')
  await action(page, 'Re-read page').click()
  await readPage(page, 1, /Status: Approved/i)
  await expect(viewer(page)).not.toContainText('unavailable')
  expect(network.calls).toContain('/reader/worker.min.js')
  expect(network.rejected).toEqual([])
})

test.describe('mobile VisionPsy2 fault handling', () => {
  test.use({
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Test) Mobile',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  async function stall(page: Page, interruptFirst = false) {
    let workers = 0
    // Only failure and progress events. This worker never supplies model evidence.
    await page.route('**/reader/vision-worker-mobile.mjs', (route) => {
      const response =
        ++workers === 1 && interruptFirst
          ? { type: 'error', message: 'Interrupted download' }
          : { type: 'progress', message: 'Waiting for model data' }
      return route.fulfill({
        contentType: 'text/javascript',
        body:
          'self.onmessage = ({data}) => {data.bitmap.close(); self.postMessage(' +
          JSON.stringify(response) +
          ')}',
      })
    })
    return () => workers
  }

  test('explicit consent, interrupted download, retry, cancellation and clear during a stalled read', async ({
    page,
    baseURL,
  }) => {
    const network = await localOnly(page, baseURL)
    const workers = await stall(page, true)
    await page.goto('/#/refund')
    await action(page, 'Use my screenshots').click()
    await mode(page).selectOption('vision')
    await picker(page).setInputFiles(fixture('credit'))
    await expect(action(page, 'Page 1')).toBeVisible()
    const start = action(page, 'Read all pages')
    await expect(start).toBeDisabled()
    await expect(page.locator('#rf-reader')).toContainText('358 MB')
    expect(workers()).toBe(0)
    await consent(page).check()
    await expect(start).toBeEnabled()
    expect(workers()).toBe(0)
    await start.click()
    await expect(viewer(page)).toContainText('Reader unavailable or interrupted')
    await start.click()
    await expect(page.getByRole('status')).toContainText('Waiting for model data')
    await expect(action(page, 'Download HTML')).toHaveCount(0)
    await action(page, 'Cancel reading').click()
    await expect(page.getByRole('status')).toContainText('Reading cancelled')
    await start.click()
    await expect(page.getByRole('status')).toContainText('Waiting for model data')
    await action(page, 'Clear case').click()
    await expect(action(page, 'Cancel reading')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Add your screenshots' })).toBeVisible()
    await expect(action(page, 'Page 1')).toHaveCount(0)
    await expect(action(page, 'Download JSON')).toHaveCount(0)
    await expect(mode(page)).toHaveValue('ocr')
    await picker(page).setInputFiles(fixture('approval'))
    await readPage(page, 1, /Status: Approved/i)
    await expect(action(page, 'Page 2')).toHaveCount(0)
    expect(workers()).toBe(3)
    expect(network.rejected).toEqual([])
  })

  test('removal interrupts a re-read and exports only the remaining records', async ({
    page,
    baseURL,
  }, info) => {
    const network = await localOnly(page, baseURL)
    const workers = await stall(page)
    await page.goto('/#/refund')
    await action(page, 'Try example').click()
    await action(page, 'Page 4').click()
    await viewer(page).getByLabel('Corrected amount').fill('INR 249.99')
    await action(page, 'Apply correction').click()
    await expect(viewer(page)).toContainText('249.99')
    await action(page, 'Undo').click()
    await action(page, 'Page 4').click()
    await expect(viewer(page)).not.toContainText('249.99')
    await page.locator('#rf-reader summary').click()
    await mode(page).selectOption('vision')
    await consent(page).check()
    await action(page, 'Re-read page').click()
    await expect(page.getByRole('status')).toContainText('Waiting for model data')
    await action(page, 'Remove page').click()
    await expect(action(page, 'Cancel reading')).toHaveCount(0)
    await expect(action(page, 'Page 5')).toHaveCount(0)
    const body = await exported(page, 'JSON', info.outputPath('remaining.json'))
    const remaining = JSON.parse(body)
    expect(remaining.rows).toHaveLength(4)
    expect(remaining.groups).toMatchObject([
      { approved: 40000, credited: 0, initiated: 15000, gap: 40000 },
    ])
    expect(body).not.toMatch(/24999|25000|249\.99|₹250/)
    expect(workers()).toBe(1)
    expect(network.rejected).toEqual([])
  })
})
