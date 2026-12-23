import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const heading = (page: Page) => page.getByText('Review metrics · A only', { exact: true })

async function save(page: Page) {
  const download = page.waitForEvent('download')
  await button(page, 'Save review metrics JSON').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('mirage-review-metrics.json')
  return JSON.parse(await readFile(await file.path(), 'utf8'))
}

test('Review metrics count current corrections only and omit sensitive report data', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(button(page, 'Save review metrics JSON')).not.toBeVisible()
  const total = page.getByRole('textbox', { name: 'Total', exact: true })
  await total.fill('127')
  await total.fill('129.60')
  await page.locator('textarea').fill('Private question about 129.60')
  await button(page, 'Use reviewed fields').click()
  await page.locator('.ix-report input').check()
  await heading(page).click()
  const report = await save(page)
  expect(report).toEqual({
    schema: 'mirage-review-v1',
    source: 'saved',
    documentType: 'receipt',
    resolution: 'match',
    reviewed: false,
    correctedFields: 1,
    resolvedChecks: 1,
    totalChecks: 1,
    activeReviewSeconds: expect.any(Number),
    ocrMs: null,
    aiMs: null,
  })
  await total.fill('  $135.60 ')
  await expect(page.locator('.ix-verdict')).toContainText('Figures differ')
  expect(await save(page)).toMatchObject({ resolution: 'different', correctedFields: 0 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await button(page, 'Cropped total').click()
  await heading(page).click()
  expect(await save(page)).toMatchObject({
    resolution: 'unknown',
    correctedFields: 0,
    resolvedChecks: 0,
    activeReviewSeconds: 0,
  })
  await button(page, 'I checked the selected figures against the image').click()
  expect(await save(page)).toMatchObject({ reviewed: true, resolution: 'unknown' })
})

test('Review duration excludes hidden time and caps inactivity', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Total', exact: true }).fill('129.60')
  await page.clock.fastForward(60000)
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(60000)
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await heading(page).click()
  expect((await save(page)).activeReviewSeconds).toBe(30)
})
