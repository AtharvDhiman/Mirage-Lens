import { test as base, chromium, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

// Keep the generated pixels consistent when testing WebKit. Its native
// renderer can drop the currency mark from OCR entirely. The application
// under test still runs in the selected browser and reads every upload.
const test = base.extend<{ draw: Awaited<ReturnType<typeof receiptGenerator>> }>({
  draw: async ({ browserName, page }, use) => {
    const renderer = browserName === 'chromium' ? undefined : await chromium.launch()
    try {
      await use(await receiptGenerator(renderer ? await renderer.newPage() : page))
    } finally {
      await renderer?.close()
    }
  },
})

// Latin-ext supplies the rupee glyph without OS font fallback.
async function receiptGenerator(page: Page) {
  for (const subset of ['latin', 'latin-ext']) {
    const path =
      'node_modules/@fontsource-variable/inter/files/inter-' + subset + '-wght-normal.woff2'
    const data = (await readFile(path)).toString('base64')
    await page.evaluate(
      async ({ data, subset }) => {
        const face = new FontFace(subset, 'url(data:font/woff2;base64,' + data + ')', {
          weight: '100 900',
        })
        document.fonts.add(await face.load())
      },
      { data, subset },
    )
  }
  return async (amount: string, credit = false) => {
    const png = await page.evaluate(
      ({ amount, credit }) => {
        const canvas = document.createElement('canvas')
        canvas.width = 744
        canvas.height = 490
        const ctx = canvas.getContext('2d')!
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.fillStyle = '#243447'
        ctx.font = '650 35px latin, latin-ext'
        ctx.fillText('Fictional refund', 42, 58)
        ctx.font = '540 30px latin, latin-ext'
        const lines = ['Order ID: MK-482', 'Refund ID: PQ-658', 'Destination: Bank']
        if (credit) lines.push('Posting ID: TN-864')
        lines.forEach((line, i) => ctx.fillText(line, 42, 124 + 53 * i))
        ctx.font = '520 34px latin, latin-ext'
        ctx.fillText('Amount: ', 42, 352)
        const x = 42 + ctx.measureText('Amount: ').width
        ctx.font = '620 34px latin, latin-ext'
        ctx.fillText(amount, x, 352)
        ctx.font = '550 30px latin, latin-ext'
        ctx.fillText(credit ? 'Status: Credited' : 'Status: Approved', 42, 430)
        return canvas.toDataURL().split(',')[1]
      },
      { amount, credit },
    )
    return {
      name: 'receipt.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png, 'base64'),
    }
  }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const heading = (page: Page) => page.locator('.rf-result h2')
const raw = (page: Page) => page.locator('.rf-view pre').first()
const checked = (page: Page) => page.getByText(/Currency checked against the image/)

async function exported(page: Page) {
  const download = page.waitForEvent('download')
  await button(page, 'Download JSON').click()
  return JSON.parse(await readFile(await (await download).path(), 'utf8'))
}

test.beforeEach(async ({ page }) => {
  await page.goto('./#/refund')
  await button(page, 'Use my screenshots').click()
})

test('refund currency distinguishes rupees and yen even when OCR gives identical text', async ({
  page,
  draw,
}) => {
  test.setTimeout(90000)
  const approval = '4,83,820.25'
  await page
    .getByLabel('Add screenshots', { exact: true })
    .setInputFiles([await draw('₹' + approval), await draw('INR ' + approval, true)])
  await expect(heading(page)).toBeVisible({ timeout: 45000 })
  await button(page, 'Page 1').click()
  await expect(raw(page)).toContainText('Amount: ¥' + approval)
  await expect(checked(page)).toBeVisible()
  await expect(heading(page)).toContainText('₹0 gap')
  const exact = await exported(page)
  expect(exact.groups).toMatchObject([
    { state: 'exact', approved: 48382025, credited: 48382025, gap: 0 },
  ])
  expect(exact.rows).toMatchObject([
    { reader: 'ocr', edited: false, saved: false, currencyChecked: true },
    { reader: 'ocr', edited: false, saved: false },
  ])

  // Matching IDs, perfect arithmetic and Indian grouping cannot prove INR.
  await page.getByLabel('Replace screenshot').setInputFiles(await draw('¥' + approval))
  await expect(heading(page)).toContainText('Review needed', {
    timeout: 30000,
  })
  await expect(raw(page)).toContainText('Amount: ¥' + approval)
  await expect(checked(page)).toHaveCount(0)
  const yen = await exported(page)
  expect(yen.groups).toMatchObject([{ state: 'review', approved: null, gap: null }])
  expect(yen.rows[0]).not.toHaveProperty('currencyChecked')
})

test('refund currency recovers a posted rupee amount and holds foreign or unreadable credits', async ({
  page,
  draw,
}) => {
  test.setTimeout(120000)
  await page
    .getByLabel('Add screenshots', { exact: true })
    .setInputFiles([await draw('INR 4,83,820.25'), await draw('₹483,810.24', true)])
  await expect(heading(page)).toBeVisible({ timeout: 45000 })
  await button(page, 'Page 2').click()
  await expect(raw(page)).toContainText('Amount: ¥483,810.24')
  await expect(checked(page)).toBeVisible()
  await expect(heading(page)).toContainText('₹10.01 still')
  const partial = await exported(page)
  expect(partial.groups).toMatchObject([{ state: 'gap', credited: 48381024, gap: 1001 }])
  expect(partial.rows[1]).toMatchObject({ currencyChecked: true, edited: false })

  for (const amount of [
    '¥4,83,820.25',
    'CNY 4,83,820.25',
    'JPY 4,83,820.25',
    'USD 4,83,820.25',
    '₹4,83,8?0.25', // A broken glyph can be mistaken for a seven.
    '₹4,83,820.??',
    '₹4,83,820.2',
  ]) {
    await test.step(amount, async () => {
      const source = page.locator('.rf-view img')
      const previous = await source.getAttribute('src')
      await page.getByLabel('Replace screenshot').setInputFiles(await draw(amount, true))
      await expect(source).not.toHaveAttribute('src', previous!)
      await expect(heading(page)).toContainText('Review needed', { timeout: 30000 })
      await expect(raw(page)).toContainText('Status: Credited')
      const held = await exported(page)
      expect(held.groups).toMatchObject([{ state: 'review', credited: 0, gap: null }])
      expect(held.rows[1]).not.toHaveProperty('currencyChecked')
    })
  }
})
