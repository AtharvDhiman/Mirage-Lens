import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const intercept = async (page: Page) => {
  const problems: string[] = []
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
  page.on('pageerror', (e) => problems.push(e.name))
  await page.route('**/*', (route) => {
    const r = route.request(),
      u = new URL(r.url())
    if (
      ['blob:', 'data:'].includes(u.protocol) ||
      (r.method() === 'GET' && u.hostname === '127.0.0.1' && !u.pathname.includes('vision-worker'))
    )
      return route.continue()
    problems.push('unexpected request')
    return route.abort()
  })
  return problems
}
const exportData = async (page: Page, device = false) => {
  const save = page.getByRole('button', { name: 'Download anonymous result' })
  await expect(save).toBeDisabled()
  await page.getByText('Preview anonymous JSON').click()
  const preview = await page.locator('details pre').innerText()
  await page.getByLabel('I want to save').check()
  const download = page.waitForEvent('download')
  await save.click()
  const path = await (await download).path()
  const body = readFileSync(path, 'utf8')
  expect(JSON.parse(body)).toEqual(JSON.parse(preview))
  expect(body).not.toMatch(
    /INR|RF-|Bank Account|82241234|73261234|\.png|https:|blob:|userAgent|fingerprint/,
  )
  const summary = spawnSync(
    process.execPath,
    ['tools/vision/investigate/refunds/pilot/import.mjs', ...(device ? ['--device'] : []), path],
    { encoding: 'utf8' },
  )
  expect(summary.status).toBe(0)
  return JSON.parse(summary.stdout)
}
test('direct study link, fresh scans, explicit consent, withdrawal and anonymous automation export', async ({
  page,
}) => {
  test.setTimeout(105000)
  const problems = await intercept(page)
  await page.setViewportSize({ width: 320, height: 750 })
  await page.goto('/#/refund')
  await page.getByRole('link', { name: /Join the voluntary/ }).click()
  await expect(page).toHaveURL(/#\/refund\/study$/)
  await page.reload()
  await expect(page.getByRole('link', { name: /Open the public/ })).toHaveAttribute(
    'href',
    'https://atharvdhiman.github.io/Mirage-Lens/#/refund/study',
  )
  const begin = page.getByRole('button', { name: 'Start two cases' })
  const agree = page.getByLabel('I agree to this local')
  await expect(begin).toBeDisabled()
  const violations = await new AxeBuilder({ page }).include('.rp').analyze()
  expect(violations.violations.map((v) => v.id)).toEqual([])
  const prepare = async () => {
    await page.getByLabel('Participation').selectOption('independent')
    await page.getByLabel('Have you seen').selectOption('first')
    await agree.check()
    await expect(begin).toBeDisabled()
    await page.getByLabel('Allow VisionPsy2').check()
    await begin.click()
  }
  await prepare()
  await page.getByRole('button', { name: 'Withdraw and clear' }).click()
  await expect(agree).not.toBeChecked()
  await expect(page.getByLabel('Participation')).toHaveValue('')
  await prepare()
  for (const label of ['Next case', 'Finish study']) {
    const next = page.getByRole('button', { name: label })
    await expect(next).toBeVisible({ timeout: 44000 })
    await expect(next).toBeDisabled()
    await expect(page.locator('.rp-pages img')).toHaveCount(2)
    await expect(page.locator('.rp-pages pre').first()).toContainText('INR')
    await expect(page.locator('.rp-pages pre').last()).toContainText('INR')
    await page.getByLabel('Credited to the approved').check()
    await page.getByLabel('Different account').check()
    await expect(next).toBeDisabled()
    await page.getByLabel('A completed entry').check()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    )
    await next.click()
  }
  const summary = await exportData(page)
  expect(summary).toMatchObject({
    independent: { sessions: 0 },
    practice: { sessions: 0 },
    automation: {
      sessions: 1,
      attempts: 2,
      failedOrStopped: 1,
      completed: 1,
      changed: 2,
      initiallyCleared: 2,
      wrongClearances: 0,
    },
  })
  await page.getByRole('button', { name: 'Clear results' }).click()
  await expect(page.getByLabel('Allow VisionPsy2')).not.toBeChecked()
  await expect(page.getByText('Preview anonymous JSON')).toHaveCount(0)
  expect(problems).toEqual([])
})
test('device route checks real fictional images on this build with local OCR and no download', async ({
  page,
}) => {
  test.setTimeout(90000)
  const problems = await intercept(page)
  await page.goto('/#/refund/device')
  await page.getByLabel('Test setup').selectOption('android')
  await page.getByLabel('I agree to this local').check()
  await expect(page.getByLabel('Optional · Allow VisionPsy2')).not.toBeChecked()
  await page.getByRole('button', { name: 'Run device checks' }).click()
  await expect(page.getByRole('heading', { name: 'Device results' })).toBeVisible({
    timeout: 75000,
  })
  await expect(page.locator('.rp-test')).toHaveCount(3)
  for (const name of ['Matching credit', 'Pending entry', 'Account mismatch'])
    await expect(page.getByText(name + ' · Passed', { exact: true })).toBeVisible()
  await expect(page.getByText(/No live model answer/)).toBeVisible()
  await page.setViewportSize({ width: 744, height: 360 })
  const result = await exportData(page, true)
  expect(result).toMatchObject({
    android: { sessions: 0 },
    iphone: { sessions: 0 },
    automation: { sessions: 1, allFixtureChecksPassed: 1, requestedVisual: 0 },
  })
  await page.getByRole('button', { name: 'Clear results' }).click()
  await expect(page.getByLabel('I agree to this local')).not.toBeChecked()
  expect(problems).toEqual([])
})
