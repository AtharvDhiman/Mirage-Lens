import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true })
const check = (page: Page) => page.locator('.ix-verdict')
const file = async (name: string) => ({
  name: 'private-upload.png',
  mimeType: 'image/png',
  buffer: await readFile('tools/vision/investigate/' + name + '.png'),
})
const upload = async (page: Page, name: string) =>
  page.locator('input[type=file]').setInputFiles(await file(name))

for (const width of [320, 1440]) {
  test(
    'Investigation opens on the homepage and evidence follows the selected document at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 870 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(width === 320 ? '/#/' : '/')
      await expect(page.locator('h1')).toHaveText('Mirage Lens')
      await expect(check(page)).toContainText('129.60')
      await expect(check(page)).toContainText('6.00')
      await expect(field(page, 'Total')).toHaveValue('$135.60')
      await expect(button(page, 'Locate Total')).toHaveClass(/problem/)
      await button(page, 'Inspect Tax').click()
      await expect(button(page, 'Locate Tax')).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('.ix-focus')).toContainText('9.60')
      await field(page, 'Total').fill('129.60')
      await expect(check(page)).toContainText('Figures agree')
      await button(page, 'Undo edits').click()
      await button(page, 'Compare readers').click()
      await expect(page.getByRole('table', { name: 'Unedited readings' })).toContainText('$135.60')
      await button(page, 'Transfer').click()
      await expect(check(page)).toContainText('Figures agree')
      await expect(check(page)).toContainText('251.25')
      await button(page, 'Trade').click()
      await expect(check(page)).toContainText('Figures differ')
      await expect(check(page)).toContainText('12.00%')
      await expect(button(page, 'Locate Return')).toHaveClass(/problem/)
      await button(page, 'Cropped total').click()
      await expect(check(page)).toContainText('Needs review')
      await expect(field(page, 'Total')).toHaveValue('')
      await expect(page.locator('.ix-probes')).toContainText('$55.00')
      await button(page, 'Does the math add up?').click()
      await expect(page.locator('.ix-notes')).toContainText(/unknown|missing|incomplete/i)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      await button(page, 'Receipt').click()
      await expect(page.locator('.ix-notes article')).toHaveCount(0)
      await page.getByRole('link', { name: 'Scorecards', exact: true }).click()
      await expect(page.locator('#ml-net')).toHaveValue('+2.00')
      await page.getByRole('link', { name: 'Investigate', exact: true }).click()
      await expect(check(page)).toContainText('Figures differ')
    },
  )
}
test('fresh uploads stay local and cancel never triggers a model download', async ({
  page,
  baseURL,
}) => {
  const local = new URL('/', baseURL).origin
  const unexpected: string[] = []
  page.on('request', (r) => {
    if (
      /^https?:/.test(r.url()) &&
      (r.method() !== 'GET' ||
        new URL(r.url()).origin !== local ||
        r.url().includes('vision-worker'))
    )
      unexpected.push(r.url())
  })
  await page.goto('/')
  await upload(page, 'transfer')
  await expect(field(page, 'Total debited')).toHaveValue('$251.25', { timeout: 20000 })
  await expect(page.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Text scan')
  await expect(button(page, 'Saved AI')).toHaveCount(0)
  await button(page, 'Read with VisionPsy2').click()
  await expect(page.getByRole('dialog')).toContainText('810 MB')
  await button(page, 'Cancel').click()
  await button(page, 'Select area').click()
  await page.getByLabel('Crop y').press('ArrowUp')
  await button(page, 'Recheck with VisionPsy2').click()
  await page.keyboard.press('Escape')
  await button(page, 'Reset selection').click()
  await page.locator('textarea').fill('What is the fee?')
  await button(page, 'Use reviewed fields').click()
  await expect(page.locator('.ix-notes')).toContainText('1.25')
  await upload(page, 'cropped')
  await expect(page.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Text scan', {
    timeout: 20000,
  })
  await expect(check(page)).toContainText('Needs review')
  await expect(field(page, 'Total')).toHaveValue('')
  await expect(page.locator('.ix-notes article')).toHaveCount(0)
  await button(page, 'Clear image').click()
  await expect(page.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Saved')
  expect(unexpected).toEqual([])
})
test('private exports are minimal, explicit detailed exports escape questions and preserve edits', async ({
  page,
}) => {
  await page.goto('/')
  await field(page, 'Total').fill('129.60')
  await page.locator('textarea').fill('What tax? <script>alert(100)</script>')
  await button(page, 'Use reviewed fields').click()
  for (const full of [false, true]) {
    if (full) await page.locator('.ix-report input').check()
    const event = page.waitForEvent('download')
    await button(page, 'Download report').click()
    const d = await event
    const html = await readFile(await d.path(), 'utf8')
    expect(html.includes('What tax?')).toBe(full)
    expect(html.includes('Clay &amp; Pine')).toBe(full)
    expect(html).toContain('135.60')
    expect(html).toContain('129.60')
    expect(html).toContain('edited')
    expect(html).not.toMatch(/<img|<script|blob:|data:image/i)
    if (full) expect(html).toContain('&lt;script&gt;')
  }
})
test('invalid files do not replace or misidentify the current image', async ({ page }) => {
  await page.goto('/')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'not.png', mimeType: 'image/png', buffer: Buffer.from('invalid') })
  await expect(page.getByRole('alert')).toContainText('previous case')
  await expect(page.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Saved')
})
test('the new homepage and OCR comparison pass WCAG A and AA scans', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Compare readers').click()
  const a = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(a.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
})
test('standalone investigation replays the saved evidence without a network', async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/Mirage.html')).href)
  await expect(check(page)).toContainText('129.60')
  await button(page, 'Trade').click()
  await expect(check(page)).toContainText('12.00%')
  await expect(button(page, 'Read with VisionPsy2')).toHaveCount(0)
  await expect(page.locator('.ix-image img')).toHaveJSProperty('naturalWidth', 808)
})
test('the layout comparison traces the model contribution to actual pairs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  await button(page, 'Why VisionPsy2?').click()
  const panel = page.getByRole('dialog')
  await expect(panel).toContainText('VisionPsy2 paired 11')
  await expect(panel).toContainText('OCR paired 7')
  await expect(panel.getByText('VisionPsy2 · 4/4 pairs')).toBeVisible()
  await expect(panel.getByText('Tesseract OCR · 0/4 pairs')).toBeVisible()
  await button(page, 'Small transfer').click()
  await expect(panel.getByText('Tesseract OCR · 3/3 pairs')).toBeVisible()
  await button(page, 'Tilted receipt').click()
  await expect(panel.getByText('Tesseract OCR · 4/4 pairs')).toBeVisible()
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
})

test.describe('Phone amount visibility', () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 720 },
  })
  test('keeps edited figures and evidence visible at phone widths and larger text sizes', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const fits = async (name: string) => {
      await expect
        .poll(() => field(page, name).evaluate((input) => input.scrollWidth - input.clientWidth), {
          message: name + ' clipped on a small screen',
        })
        .toBeLessThanOrEqual(1)
    }
    await button(page, 'Trade').tap()
    await field(page, 'Profit').fill('+$1,234.56')
    await field(page, 'Return').tap()
    await expect(page.locator('.ix-row small', { hasText: 'Edited' })).toBeVisible()
    await fits('Profit')
    await button(page, 'Compare screenshots').tap()
    await button(page, 'Try example pair').tap()
    const pair = page.locator('.ix-pair')
    const same = pair.getByRole('checkbox')
    await expect(same).toBeVisible({ timeout: 25000 })
    await field(page, 'B Total debited').fill('$1,202.75')
    await same.tap()
    await expect(pair).toContainText('+$951.50')
    for (const width of [320, 360, 390, 412, 915]) {
      await page.setViewportSize({ width, height: width === 915 ? 412 : 720 })
      await fits('B Total debited')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
    await button(page, 'Undo B edits').tap()
    await same.tap()
    await page.addStyleTag({
      content:
        'html,body,body *{-webkit-text-size-adjust:130%!important;text-size-adjust:130%!important;}',
    })
    for (const width of [320, 360, 390, 412]) {
      await page.setViewportSize({ width, height: 720 })
      await fits('B Total debited')
      await fits('B Amount')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    }
  })
})

test('on-device smoke checks exercise fictional data and keep all reports in memory', async ({
  page,
  baseURL,
}) => {
  const local = new URL('/', baseURL).href
  const failures: string[] = []
  page.on('download', () => failures.push('unexpected download'))
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('request', (r) => {
    if (
      r.url().startsWith('http') &&
      (!r.url().startsWith(local) || r.url().includes('vision-worker') || r.method() !== 'GET')
    )
      failures.push('unexpected request')
  })
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Check this device' }).click()
  const historySize = await page.evaluate(() => history.length)
  await button(page, 'Run checks').click()
  await expect(page.getByRole('status')).toHaveText('12/12 passed', { timeout: 35000 })
  await expect(page.locator('iframe')).toHaveCount(0)
  expect(await page.evaluate(() => history.length)).toBe(historySize)
  await button(page, 'Run again').click()
  await button(page, 'Stop').click()
  await expect(page.getByRole('status')).toHaveText('Stopped')
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.goBack()
  await expect(page.getByRole('link', { name: 'Check this device' })).toBeVisible()
  expect(failures).toEqual([])
})
