import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
test.setTimeout(125000)
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const unexpected = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page, baseURL }) => {
  const site =
    process.env.LENS_V4_LIVE === '1'
      ? 'https://atharvdhiman.github.io/Mirage-Lens/'
      : new URL('/', baseURL).href
  const errors: string[] = []
  unexpected.set(page, errors)
  page.on('pageerror', (e) => errors.push(e.name))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(String(r.status()))
  })
  await page.route('**/*', (route) => {
    const req = route.request(),
      url = new URL(req.url())
    if (
      !/^https?:$/.test(url.protocol) ||
      (req.method() === 'GET' &&
        url.href.startsWith(site) &&
        !url.search &&
        !url.pathname.includes('vision-worker'))
    )
      return route.continue()
    errors.push('unexpected request')
    return route.abort()
  })
  await page.goto(site + '#/refund')
})
test.afterEach(async ({ page }) => {
  expect(unexpected.get(page)).toEqual([])
})

test('Fictional practice reads real images. Changing desktop engine revokes consent and reset clears the comparison', async ({
  page,
}) => {
  await button(page, 'Investigate a faint status').click()
  const panel = page.getByRole('region', { name: 'Reader comparison' })
  await expect(panel).toBeVisible({ timeout: 90000 })
  await expect(page.locator('.rf-pages button')).toHaveCount(2)
  await expect(page.locator('.rf-saved')).toContainText('New reading')
  await expect(page.locator('.rf-result h2')).toContainText('Review needed')
  await button(page, 'Inspect status').click()
  await expect(page.getByLabel('Field to review')).toHaveValue('status')
  await button(page, 'Compare with VisionPsy2').click()
  const engine = page.getByLabel('VisionPsy2 engine')
  const consent = page.getByLabel('Allow local VisionPsy2')
  await expect(engine).toHaveValue('cpu')
  await expect(consent).not.toBeChecked()
  await expect(button(page, 'Read all pages')).toBeDisabled()
  await consent.check()
  await expect(button(page, 'Read all pages')).toBeEnabled()
  await engine.selectOption('gpu')
  await expect(consent).not.toBeChecked()
  await expect(button(page, 'Read all pages')).toBeDisabled()
  await button(page, 'Clear case').click()
  await expect(panel).toHaveCount(0)
  await expect(page.getByLabel('Reader mode')).toHaveValue('ocr')
  await expect(page.locator('.rf-pages button')).toHaveCount(0)
})
test('Second practice at 320px keeps the unconfirmed amount out of the subtotal', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 650 })
  await button(page, 'Use my screenshots').click()
  await button(page, 'Faint status B').click()
  await expect(page.locator('.rf-result h2')).toBeVisible({ timeout: 90000 })
  await expect(page.locator('.rf-pages button')).toHaveCount(2)
  const file = page.waitForEvent('download')
  await button(page, 'Download JSON').click()
  const report = JSON.parse(readFileSync(await (await file).path(), 'utf8'))
  expect(report.groups).toMatchObject([{ approved: 40500, credited: 0 }])
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
  ).toBeTruthy()
})
test('The original two pages resolve a weak posting reference once, in either order', async ({
  page,
}) => {
  await button(page, 'Use my screenshots').click()
  const files = ['427903', '933592'].map((id, i) => ({
    name: 'test-' + i + '.png',
    mimeType: 'image/png',
    buffer: readFileSync('tools/vision/investigate/refunds/round4/eval/' + id + '.png'),
  }))
  for (const images of [files, [...files].reverse()]) {
    await page.getByLabel('Add screenshots', { exact: true }).setInputFiles(images)
    await expect(page.locator('.rf-result h2')).toContainText('₹0 gap', { timeout: 60000 })
    await expect(page.locator('.rf-chain button').filter({ hasText: 'NZ-487' })).toContainText(
      'Counted',
    )
    const file = page.waitForEvent('download')
    await button(page, 'Download JSON').click()
    const text = readFileSync(await (await file).path(), 'utf8')
    expect(text).not.toMatch(/NZ-487|PL-652|FD-576/i)
    expect(JSON.parse(text).groups).toMatchObject([{ state: 'exact', credited: 69400, gap: 0 }])
    await button(page, 'Clear case').click()
  }
})
