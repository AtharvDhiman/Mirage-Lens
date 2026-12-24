import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const fixture = (n: number) => 'tools/vision/investigate/refunds/round3/dev/' + n + '.png'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const add = (page: Page) => page.getByLabel('Add screenshots', { exact: true })
const headline = (page: Page) => page.locator('.rf-result h2')
const ready = { timeout: 45000 }
async function report(page: Page, format: 'JSON' | 'HTML') {
  const file = page.waitForEvent('download')
  await button(page, 'Download ' + format).click()
  return readFileSync(await (await file).path(), 'utf8')
}

// No uploads or remote model traffic are permitted in this deterministic suite.
const audit = new WeakMap<Page, string[]>()
test.afterEach(async ({ page }) => {
  expect(audit.get(page)).toEqual([])
})
test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  audit.set(page, errors)
  page.on('pageerror', (err) => errors.push(err.message))
  await page.route('**/*', (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (!/^https?:$/.test(url.protocol)) return route.continue()
    if (url.hostname === '127.0.0.1' && req.method() === 'GET') return route.continue()
    errors.push(url.origin + ' ' + req.method())
    return route.abort()
  })
  await page.goto('/#/refund')
  await button(page, 'Use my screenshots').click()
})
test('a new wrapped promise upload agrees with the offline note, printable HTML and JSON', async ({
  page,
}) => {
  await add(page).setInputFiles([fixture(625736), fixture(417771)])
  await expect(headline(page)).toContainText('₹740 still', ready)
  await expect(page.locator('.rf-chain')).toContainText('Pending')
  await button(page, 'Page 2').click()
  await page.getByLabel('Field to review').selectOption('status')
  await expect(page.locator('.rf-reading').first()).toContainText(/will be\s+credited\s+in 5 days/)
  await page.context().setOffline(true)
  const data = JSON.parse(await report(page, 'JSON'))
  const html = await report(page, 'HTML')
  expect(data.groups).toMatchObject([{ state: 'gap', approved: 74000, credited: 0, gap: 74000 }])
  expect(data.rows).toContainEqual(
    expect.objectContaining({ status: 'pending', disposition: 'pending' }),
  )
  await expect(page.locator('.rf-report p')).toHaveText(data.note)
  expect(html).toContain(data.groups[0].calculation)
  expect(html).toContain(data.note)
  for (const text of [html, JSON.stringify(data)])
    expect(text).not.toMatch(/KL-826|AS-267|QP-748|417771\.png/)
})
test('posted, debited and running balance stay separate and each statement row is inspectable', async ({
  page,
}) => {
  await add(page).setInputFiles([fixture(625736), fixture(571561)])
  await expect(headline(page)).toContainText('₹370 still', ready)
  const rows = page.locator('.rf-chain button')
  await expect(rows).toHaveCount(3)
  for (const [i, disposition, ref] of [
    [1, 'Counted', 'JX-402'],
    [2, 'Excluded', 'AZ-982'],
  ] as const) {
    await expect(rows.nth(i)).toContainText(disposition)
    await rows.nth(i).click()
    await expect(page.locator('#rf-detail')).toHaveText('Page 2 · Row ' + i)
    await page.getByLabel('Field to review').selectOption('posting')
    await expect(page.locator('.rf-reading').first()).toContainText(ref)
    await expect(page.locator('.rf-sheet i')).toBeVisible()
    const detail = page.locator('.rf-view summary').filter({ hasText: /Why this row/ })
    if (!(await detail.evaluate((s) => s.parentElement?.hasAttribute('open')))) await detail.click()
    await expect(page.locator('.rf-why img')).toBeVisible()
    await expect(page.locator('.rf-why')).toContainText('Excluded balance')
    await expect(page.locator('.rf-why')).toContainText(/Debit\s+Credit\s+Balance/i)
  }
  const data = JSON.parse(await report(page, 'JSON'))
  expect(data.groups).toMatchObject([{ gap: 37000, credited: 37000 }])
  expect(
    data.rows.filter((r: { disposition: string }) => r.disposition === 'counted'),
  ).toHaveLength(1)
})
test('two independently printed equal credits count once each and edits survive a retry and undo', async ({
  page,
}) => {
  // Render a fictional source here, independent of the evaluation renderer.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1000
    c.height = 950
    const ctx = c.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.fillStyle = '#202029'
    ctx.font = '38px Arial'
    const text = [
      'Order ID: AS-267',
      'Refund ID: QP-748',
      'Destination: Bank',
      'Posting ID: CX-729',
      'Amount: INR 370.00',
      'Status: Credited',
      'Posting ID: CX-846',
      'Amount: INR 370.00',
      'Status: Credited',
    ]
    text.forEach((s, i) => ctx.fillText(s, 70, 95 + i * 95))
    return c.toDataURL('image/png').split(',')[1]
  })
  await add(page).setInputFiles([fixture(625736)])
  await expect(headline(page)).toContainText('₹740', ready)
  await add(page).setInputFiles({
    name: 'new-statement.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  })
  await expect(headline(page)).toContainText('₹0 gap', ready)
  await expect(page.locator('.rf-parts button')).toHaveCount(2)
  await page.locator('.rf-chain button').last().click()
  await page.getByLabel('Corrected amount').fill('INR 369.99')
  await button(page, 'Apply correction').click()
  await expect(headline(page)).toContainText('₹0.01')
  await button(page, 'Re-read page').click()
  await expect(headline(page)).toContainText('₹0.01', ready)
  await button(page, 'Undo').click()
  await expect(headline(page)).toContainText('₹0.01')
  await button(page, 'Undo').click()
  await expect(headline(page)).toContainText('₹0 gap')
})
test('confirming a visible value cannot clear an unreadable posting reference', async ({
  page,
}) => {
  await add(page).setInputFiles([fixture(625736), fixture(462903)])
  await expect(headline(page)).toContainText('Review needed', ready)
  await button(page, 'Page 2').click()
  await page.getByLabel('Field to review').selectOption('amount')
  await button(page, 'Confirm visible amount').click()
  await expect(headline(page)).toContainText('Review needed')
  const data = JSON.parse(await report(page, 'JSON'))
  expect(data.groups).toMatchObject([{ state: 'review', credited: 0, gap: null }])
})

test.describe('fault injection and explicit disagreement at the visual worker boundary', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Test) AppleWebKit/537.36 Chrome/145.0.0.0 Mobile Safari/537.36',
  })
  // Exercise actual file validation, Tesseract, planning, bitmap cropping,
  // messaging, state and exports. Only the designated worker is substituted.
  async function fault(page: Page, action: 'delay' | 'fail' | 'conflict', answer = '?') {
    let workers = 0
    await page.route('**/reader/vision-worker-mobile.mjs', (route) => {
      workers++
      const reply =
        action === 'delay' && workers === 1
          ? "postMessage({type:'progress',message:'Test worker is waiting'}); setTimeout(()=>postMessage({type:'done',raw:'Credited'}),2500)"
          : action === 'fail' && workers === 1
            ? "postMessage({type:'error',message:'Injected reader interruption'})"
            : "postMessage({type:'done',raw:" + JSON.stringify(answer) + '})'
      return route.fulfill({
        contentType: 'text/javascript',
        body:
          "self.onmessage=({data})=>{if(data.type==='dispose'){close();return} if(!data.cropped||!data.bitmap?.width||!data.prompt)throw Error('Expected a cropped visual question');data.bitmap.close();" +
          reply +
          '}',
      })
    })
    await page.getByLabel('Reader mode').selectOption('assisted')
    await page.getByLabel('Allow local VisionPsy2').check()
    // A deliberate reading now replaces the former automatic spot check.
    await page.getByLabel('Also check the first clear transfer').check()
    return () => workers
  }
  test('failure on page two preserves the third original, its counted subtotal and a safe retry', async ({
    page,
  }) => {
    const workers = await fault(page, 'fail')
    await add(page).setInputFiles([fixture(625736), fixture(128877), fixture(194370)])
    await expect(headline(page)).toContainText('Review needed', ready)
    expect(workers()).toBe(1)
    await expect(page.locator('.rf-message')).toContainText(/retry/i)
    await button(page, 'Page 3').click()
    await expect(page.locator('.rf-reason')).toContainText('Counted')
    await expect(page.locator('.rf-reading').first()).toContainText('260.00')
    const data = JSON.parse(await report(page, 'JSON'))
    expect(data.groups).toMatchObject([{ state: 'review', credited: 26000, gap: null }])
    await button(page, 'Page 2').click()
    await expect(page.locator('.rf-view')).toContainText(/interrupted/i)
    await button(page, 'Re-read page').click()
    await expect(headline(page)).toContainText('₹260 in excess', ready)
    expect(workers()).toBe(2)
    await button(page, 'Undo').click()
    await expect(headline(page)).toContainText('Review needed')
  })
  test('replacing the source while a worker is active discards its late credit', async ({
    page,
  }) => {
    const workers = await fault(page, 'delay')
    await add(page).setInputFiles([fixture(625736)])
    await expect(headline(page)).toContainText('₹740', ready)
    await add(page).setInputFiles([fixture(128877)])
    await expect(page.locator('.rf-message')).toContainText('Test worker is waiting', ready)
    await page.getByLabel('Replace screenshot').setInputFiles(fixture(417771))
    await expect(headline(page)).toContainText('₹740 still', ready)
    expect(workers()).toBe(2)
    await expect(page.locator('.rf-chain button')).toHaveCount(2)
    await expect(page.locator('.rf-chain button').last()).toContainText('Pending')
    const data = JSON.parse(await report(page, 'JSON'))
    expect(data.groups).toMatchObject([{ state: 'gap', credited: 0, gap: 74000 }])
    expect(data.rows).toHaveLength(2)
  })
  for (const [file, reply] of [
    [128877, 'Pending'],
    [417771, 'Credited'],
    [571561, 'Posting ID: JX-402\nDebit: INR 370.00\nBalance: INR 740.00'],
  ] as const) {
    test(
      'contradictory ' + reply.split('\n')[0] + ' response remains disputed after confirmation',
      async ({ page }) => {
        const workers = await fault(page, 'conflict', reply)
        await add(page).setInputFiles([fixture(625736), fixture(file)])
        await expect(headline(page)).toContainText('Review needed', ready)
        expect(workers()).toBe(1)
        await button(page, 'Page 2').click()
        await page.getByLabel('Field to review').selectOption('status')
        await expect(page.locator('.rf-reading').first()).toContainText(/disagree/i)
        await button(page, 'Confirm visible status').click()
        await expect(headline(page)).toContainText('Review needed')
        const data = JSON.parse(await report(page, 'JSON'))
        expect(data.groups).toMatchObject([{ state: 'review', credited: 0, gap: null }])
      },
    )
  }
})
