import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const root = 'tools/vision/investigate/refunds/round3/'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const add = (page: Page) => page.getByLabel('Add screenshots', { exact: true })
const fresh = (buffer: Buffer, i: number) => ({
  name: 'upload-' + i + '.png',
  mimeType: 'image/png',
  buffer,
})
const traffic = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page, baseURL }) => {
  const site =
    process.env.LENS_V4_LIVE === '1'
      ? 'https://atharvdhiman.github.io/Mirage-Lens/'
      : new URL('/', baseURL).href
  const errors: string[] = []
  traffic.set(page, errors)
  page.on('pageerror', (e) => errors.push(e.name))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(String(r.status()))
  })
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url())
    if (!/^https?:$/.test(url.protocol)) return route.continue()
    if (
      req.method() === 'GET' &&
      url.href.startsWith(site) &&
      !url.search &&
      !url.pathname.includes('vision-worker')
    )
      return route.continue()
    errors.push('Unexpected request')
    return route.abort()
  })
  await page.goto(site + '#/refund')
  await button(page, 'Use my screenshots').click()
})
test.afterEach(async ({ page }) => {
  expect(traffic.get(page)).toEqual([])
})
async function result(page: Page, count = 2) {
  await expect(page.locator('.rf-pages button')).toHaveCount(count)
  await expect(button(page, 'Cancel reading')).toHaveCount(0, { timeout: 90000 })
  await expect(page.locator('.rf-result h2')).toHaveCount(1)
  const file = page.waitForEvent('download')
  await button(page, 'Download JSON').click()
  const report = readFileSync(await (await file).path(), 'utf8')
  expect(report).not.toMatch(
    /HZ-357|TZ-083|GH-614|MN-7048|DV-5806|RE-004|upload-\d|RX-482|QS-647|data:image|blob:/,
  )
  return JSON.parse(report)
}
test('one WebKit startup trap retries on the local scalar engine with the original image', async ({
  page,
}) => {
  test.setTimeout(90000)
  await page.evaluate(() => {
    const send = Worker.prototype.postMessage
    let injected = false
    Worker.prototype.postMessage = function (
      m,
      options?: StructuredSerializeOptions | Transferable[],
    ) {
      if (!injected && m.action === 'initialize') {
        injected = true
        this.dispatchEvent(
          new MessageEvent('message', {
            data: { ...m, status: 'reject', data: 'RuntimeError: Out of bounds memory access' },
          }),
        )
        this.terminate()
        return
      }
      if (m.action === 'load' && injected) {
        document.body.dataset.fallbackEngine = m.payload.options.corePath.split('/').pop()
      }
      return Reflect.apply(send, this, [m, options])
    }
  })
  const { files } = JSON.parse(readFileSync(root + 'groups.json', 'utf8')).find(
    (p: { id: string }) => p.id === '01',
  )
  await add(page).setInputFiles(fresh(readFileSync(root + files[0]), 0))
  const report = await result(page, 1)
  expect(report.rows[0]).toMatchObject({ reader: 'ocr', edited: false, saved: false })
  expect(report.groups[0].approved).toBe(118044)
  await expect(page.locator('body')).toHaveAttribute(
    'data-fallback-engine',
    'tesseract-core-lstm.wasm.js',
  )
})
test('cancel during OCR PNG conversion never sends work to a terminated worker', async ({
  page,
}) => {
  await page.evaluate(() => {
    const send = Worker.prototype.postMessage
    const encode = HTMLCanvasElement.prototype.toBlob
    const state = document.body.dataset
    let armed = false
    state.ocrStarts = state.ocrJobs = state.ocrRejections = '0'
    window.addEventListener('unhandledrejection', () => {
      state.ocrRejections = String(Number(state.ocrRejections) + 1)
    })
    Worker.prototype.postMessage = function (
      m,
      options?: StructuredSerializeOptions | Transferable[],
    ) {
      if (m?.action === 'load') state.ocrStarts = String(Number(state.ocrStarts) + 1)
      if (m?.action === 'setParameters') armed = true
      if (m?.action === 'recognize') state.ocrJobs = String(Number(state.ocrJobs) + 1)
      return Reflect.apply(send, this, [m, options])
    }
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (!armed || state.ocrPng) return encode.call(this, callback, type, quality)
      armed = false
      encode.call(
        this,
        (blob) => {
          if (!blob || blob.type !== 'image/png') throw Error('Expected a real OCR PNG')
          window.addEventListener(
            'release-ocr-png',
            async () => {
              await callback(blob)
              state.ocrPng = 'released'
            },
            { once: true },
          )
          state.ocrPng = 'held'
        },
        type,
        quality,
      )
    }
  })
  const { files } = JSON.parse(readFileSync(root + 'groups.json', 'utf8')).find(
    (p: { id: string }) => p.id === '01',
  )
  await add(page).setInputFiles(fresh(readFileSync(root + files[0]), 0))
  const body = page.locator('body')
  await expect(body).toHaveAttribute('data-ocr-png', 'held', { timeout: 25000 })
  await button(page, 'Cancel reading').click()
  await expect(button(page, 'Cancel reading')).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('release-ocr-png')))
  await expect(body).toHaveAttribute('data-ocr-png', 'released')
  // Drain blob reads and deferred error delivery before checking the worker log.
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
  expect(await body.getAttribute('data-ocr-starts')).toBe('1')
  expect(await body.getAttribute('data-ocr-jobs')).toBe('0')
  expect(await body.getAttribute('data-ocr-rejections')).toBe('0')
  await expect(button(page, 'Cancel reading')).toHaveCount(0)
})
for (const cancel of [false, true]) {
  test('stalled worker · ' + (cancel ? 'cancel' : 'recover once'), async ({ page }) => {
    test.setTimeout(65000)
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage
      const nativeTimer = window.setTimeout.bind(window)
      // A single worker may recheck weak digits without a restart.
      const workers = new Set<Worker>()
      window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) =>
        nativeTimer(fn, ms === 15000 ? 4500 : ms, ...args)) as typeof window.setTimeout
      Worker.prototype.postMessage = function (
        message,
        options?: StructuredSerializeOptions | Transferable[],
      ) {
        if (message?.action === 'recognize') {
          workers.add(this)
          document.body.dataset.attempts = String(workers.size)
          if (workers.size === 1) return
        }
        return Reflect.apply(post, this, [message, options])
      }
    })
    const { files } = JSON.parse(readFileSync(root + 'groups.json', 'utf8')).find(
      (p: { id: string }) => p.id === '01',
    )
    await add(page).setInputFiles(fresh(readFileSync(root + files[0]), 0))
    await expect(page.locator('body')).toHaveAttribute('data-attempts', '1')
    if (cancel) {
      await button(page, 'Cancel reading').click()
      await page.waitForTimeout(4800)
      await expect(page.locator('body')).toHaveAttribute('data-attempts', '1')
      await expect(button(page, 'Cancel reading')).toHaveCount(0)
    } else {
      const r = await result(page, 1)
      expect(r.rows[0]).toMatchObject({ reader: 'ocr', edited: false, saved: false })
      await expect(page.locator('body')).toHaveAttribute('data-attempts', '2')
    }
  })
}
for (const [id, state, approved, credited, gap] of [
  ['11', 'exact', 58000, 58000, 0],
  ['15', 'exact', 90000, 90000, 0],
  ['16', 'excess', 90000, 90100, -100],
  ['17', 'gap', 90000, 0, 90000],
  ['03', 'review', 90000, 0, null],
  ['18', 'review', 90000, 0, null],
] as const) {
  test('real OCR on renamed originals · ' + id + ' · ' + state, async ({ page }) => {
    test.setTimeout(120000)
    const { files } = JSON.parse(readFileSync(root + 'groups.json', 'utf8')).find(
      (p: { id: string }) => p.id === id,
    )
    await add(page).setInputFiles(
      files.map((f: string, i: number) => fresh(readFileSync(root + f), i)),
    )
    const r = await result(page)
    expect(r.groups).toMatchObject([{ state, approved, credited, gap }])
    for (const row of r.rows)
      expect(row).toMatchObject({ reader: 'ocr', edited: false, saved: false })
    if (id === '11') {
      const chain = page.locator('.rf-chain button')
      await expect(chain).toHaveCount(4)
      for (const [ref, disposition] of [
        ['HZ-357', 'Counted'],
        ['GH-614', 'Excluded'],
        ['TZ-083', 'Counted'],
      ]) {
        const entry = chain.filter({ hasText: ref })
        await expect(entry).toContainText(disposition)
        await expect(entry).toContainText('₹290')
      }
      await chain.last().focus()
      await page.keyboard.press('Enter')
      await expect(page.locator('#rf-detail')).toBeFocused()
      const why = page.locator('.rf-why')
      await why.locator('summary').focus()
      await page.keyboard.press('Enter')
      await expect(why.getByRole('img', { name: /Separate column heading/ })).toBeVisible()
      await expect(why.locator('img')).toBeVisible()
      await expect(why).toContainText('TZ-083')
      await expect(why).toContainText(/Debit\s+Credit\s+Balance/)
      await expect(why).not.toContainText(/HZ-357|GH-614/)
    }
    if (id === '17')
      expect(r.rows).toContainEqual(
        expect.objectContaining({ status: 'pending', disposition: 'pending' }),
      )
  })
}
async function readRoundFour(page: Page, id: string) {
  const input = 'tools/vision/investigate/refunds/round4/'
  const { files } = JSON.parse(readFileSync(input + 'groups.json', 'utf8')).find(
    (p: { id: string }) => p.id === id,
  )
  await add(page).setInputFiles(
    files.map((f: string, i: number) => fresh(readFileSync(input + f), i)),
  )
  const r = await result(page)
  for (const row of r.rows)
    expect(row).toMatchObject({ reader: 'ocr', edited: false, saved: false })
  return r
}
test('a weak posting reference needs corroboration from the correct credit row', async ({
  page,
}) => {
  test.setTimeout(90000)
  const r = await readRoundFour(page, '21')
  expect(r.groups).toMatchObject([{ state: 'exact', approved: 69400, credited: 69400, gap: 0 }])
  expect(JSON.stringify(r)).not.toMatch(/PL-652|FD-576|NZ-487|ZX-452/i)
  const entries = page.locator('.rf-chain button')
  await expect(entries).toHaveCount(3)
  await expect(entries.filter({ hasText: 'NZ-487' })).toContainText('Counted')
  await expect(entries.filter({ hasText: 'ZX-452' })).toContainText('Excluded')
  await expect(page.locator('.rf-result h2')).toContainText('₹0 gap')
})
test('a shared refund ID with a conflicting order withholds the gap and opens both order IDs', async ({
  page,
}) => {
  test.setTimeout(90000)
  const r = await readRoundFour(page, '39')
  expect(r.groups).toMatchObject([{ state: 'review', approved: 100050, credited: 0, gap: null }])
  expect(r.note).toContain('order ID')
  await expect(page.locator('.rf-result h2')).toContainText('Review needed')
  expect(JSON.stringify(r)).not.toMatch(/PL-778|PK-578|NZ-613|FD-702/)
  await button(page, 'Inspect approved order').click()
  await expect(page.getByLabel('Field to review')).toHaveValue('order')
  await expect(page.locator('.rf-reason')).toContainText('approval')
  await button(page, 'Inspect other order').click()
  await expect(page.getByLabel('Field to review')).toHaveValue('order')
  await expect(page.locator('#rf-detail')).toBeFocused()
  await expect(page.locator('.rf-reason')).toContainText('different order')
})

test('new pixels · changed amounts, swapped statement order, missing currency and clipped digits', async ({
  page,
}) => {
  test.setTimeout(150000)
  const font = (subset: string) =>
    readFileSync(
      'node_modules/@fontsource-variable/inter/files/inter-' + subset + '-wght-normal.woff2',
    ).toString('base64')
  const pngs = await page.evaluate(
    async (fonts) => {
      for (const [name, body] of Object.entries(fonts)) {
        const font = new FontFace(name, 'url(data:font/woff2;base64,' + body + ')', {
          weight: '100 900',
        })
        document.fonts.add(await font.load())
      }
      const canvas = document.createElement('canvas')
      canvas.width = 1160
      canvas.height = 640
      const ctx = canvas.getContext('2d')!
      const pixels = () => canvas.toDataURL().split(',')[1]
      const title = () => {
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = '#182d36'
        ctx.font = '540 30px latin, ext'
        ;['Order ID: RX-482', 'Refund ID: QS-647', 'Destination: Bank'].forEach((s, i) =>
          ctx.fillText(s, 45, 73 + 60 * i),
        )
      }
      const approval = (amount: string) => {
        title()
        ctx.fillText('Status: Approved', 45, 315)
        ctx.font = '520 34px latin, ext'
        ctx.fillText('Amount: ' + amount, 45, 422)
        return pixels()
      }
      const table = (swap: boolean) => {
        title()
        const cells = (text: string[], y: number) =>
          text.forEach((s, i) => ctx.fillText(s, [45, 345, 615, 890][i], y))
        ctx.font = '650 28px latin, ext'
        cells(['Posting ID', 'Debit', 'Credit', 'Balance'], 278)
        ctx.font = '500 28px latin, ext'
        const entries = [
          ['CX-624', 'INR 318.50', '—', 'INR 318.50'],
          ['CX-782', '—', 'INR 318.50', 'INR 637.00'],
          ['CX-327', '—', 'INR 318.50', 'INR 955.50'],
        ]
        if (swap) entries.reverse()
        entries.forEach((line, i) => cells(line, 360 + i * 88))
        return pixels()
      }
      return [
        approval('₹637.00'),
        table(false),
        table(true),
        approval('637.00'),
        approval('₹637.0'),
      ]
    },
    { latin: font('latin'), ext: font('latin-ext') },
  )
  const file = (i: number) => fresh(Buffer.from(pngs[i], 'base64'), i)
  for (const i of [1, 2]) {
    await add(page).setInputFiles([file(0), file(i)])
    const data = await result(page)
    expect(data.groups).toMatchObject([
      { state: 'exact', approved: 63700, credited: 63700, gap: 0 },
    ])
    await expect(page.locator('.rf-chain button').filter({ hasText: 'CX-624' })).toContainText(
      'Excluded',
    )
    await button(page, 'Clear case').click()
    await expect(page.locator('.rf-view')).toHaveCount(0)
  }
  for (const i of [3, 4]) {
    await add(page).setInputFiles([file(i), file(1)])
    const data = await result(page)
    expect(data.groups).toMatchObject([{ state: 'review', approved: null, gap: null }])
    await button(page, 'Clear case').click()
    await expect(page.locator('.rf-view')).toHaveCount(0)
  }
})
