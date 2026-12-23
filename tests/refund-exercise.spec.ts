import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const aggregate = (...paths: string[]) =>
  spawnSync(process.execPath, ['tools/vision/investigate/refunds/round3/aggregate.mjs', ...paths], {
    encoding: 'utf8',
  })
const open = async (page: Page) => {
  await page.goto('/#/refund')
  await page.getByRole('button', { name: 'Compare two scans' }).click()
  const dialog = page.getByRole('dialog', { name: 'Compare two scans' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Start comparison' })).toBeDisabled()
  await dialog.getByLabel('Have you seen').selectOption('first')
  await expect(dialog.getByRole('button', { name: 'Start comparison' })).toBeDisabled()
  await dialog.getByLabel('Allow one local visual check').check()
  await dialog.getByRole('button', { name: 'Start comparison' }).click()
  return page.getByRole('dialog')
}

test('practice dry run uses fresh OCR, keeps unavailable vision separate and requires consent to export', async ({
  page,
}, info) => {
  test.setTimeout(100_000)
  await page.setViewportSize({ width: 360, height: 740 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined }))
  const blocked: string[] = []
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (!/^https?:$/.test(url.protocol)) return route.continue()
    if (
      url.hostname === '127.0.0.1' &&
      request.method() === 'GET' &&
      !url.pathname.includes('vision-worker')
    )
      return route.continue()
    blocked.push(url.origin)
    return route.abort()
  })
  const dialog = await open(page)
  let unavailable = 0
  for (const label of ['Next packet', 'Finish comparison']) {
    await expect(dialog.getByRole('button', { name: 'Short' })).toBeVisible({ timeout: 42000 })
    await expect(dialog.getByRole('img')).toHaveCount(2)
    await expect(dialog.locator('pre')).toHaveCount(2)
    await expect(dialog.locator('pre').first()).toContainText(/INR/)
    await expect(dialog.locator('pre').last()).toContainText(/INR/)
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    if (await dialog.getByText('The model could not complete', { exact: false }).isVisible())
      unavailable++
    else await expect(dialog.getByRole('button', { name: label })).toBeDisabled()
    await dialog.getByRole('button', { name: 'Short' }).click()
    await dialog.getByRole('button', { name: 'Equal' }).click()
    await dialog.getByRole('button', { name: label }).click()
  }
  expect(unavailable).toBe(1)
  await expect(dialog).toContainText('1 of 2 usable attempts')
  const save = dialog.getByRole('button', { name: 'Download comparison' })
  await expect(save).toBeDisabled()
  await dialog.getByLabel('I want a local anonymous copy').check()
  const violations = (await new AxeBuilder({ page }).include('.rf-exercise').analyze()).violations
  expect(violations.map((v) => v.id)).toEqual([])
  const download = page.waitForEvent('download')
  await save.click()
  const path = await (await download).path()
  const raw = readFileSync(path, 'utf8')
  const data = JSON.parse(raw)
  expect(data).toMatchObject({
    schema: 'mirage-refund-comparison-v1',
    source: 'practice',
    prior: 'first',
  })
  expect(raw).not.toMatch(/INR|Order ID|Refund ID|TX-|https:|device|timestamp|userAgent|VisionPsy/)
  expect(data.results[0].packet).not.toBe(data.results[1].packet)
  for (const result of data.results)
    expect(result).toMatchObject({ corrections: 1, answer: 'exact' })
  const output = aggregate(path)
  expect(output.status).toBe(0)
  expect(JSON.parse(output.stdout)).toMatchObject({
    independent: { exports: 0 },
    practice: {
      exports: 1,
      completedPairs: 0,
      byArm: {
        ocr: { attempts: 1, finished: 1, answerChanges: 1 },
        targeted: { attempts: 1, finished: 0, failed: 1 },
      },
    },
  })
  expect(aggregate(path, path).status).toBe(1)
  const invalid = info.outputPath('invalid.json')
  writeFileSync(invalid, JSON.stringify({ ...data, extra: 'unsafe-free-text' }))
  const rejected = aggregate(invalid)
  expect(rejected.status).toBe(1)
  expect(rejected.stdout).toBe('')
  expect(rejected.stderr).not.toContain('unsafe-free-text')
  expect(rejected.stderr).not.toContain(invalid)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Compare two scans' }).click()
  await expect(dialog.getByLabel('Allow one local visual check')).not.toBeChecked()
  await expect(dialog.getByLabel('Have you seen')).toHaveValue('')
  expect(blocked).toEqual([])
  expect(errors).toEqual([])
})

test('a stopped comparison cannot reopen a packet or overwrite the main case', async ({ page }) => {
  let release!: () => void
  const stalled = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/reader/worker.min.js', async (route) => {
    await stalled
    await route.continue()
  })
  const dialog = await open(page)
  await dialog.getByRole('button', { name: 'Stop reading' }).click()
  release()
  await expect(dialog).toContainText('Reading stopped')
  await dialog.getByRole('button', { name: 'Close and clear' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Try example', exact: true }).click()
  await expect(page.locator('.rf-result h2')).toContainText('₹150')
  await expect(dialog).toHaveCount(0)
})

test('the local scorer keeps both arm positions and changes separate in synthetic practice data', async ({}, info) => {
  const first = {
    arm: 'targeted',
    packet: 1,
    status: 'ready',
    answer: 'gap',
    corrections: 2,
    seconds: 4,
    loadSeconds: 6,
  }
  const second = {
    arm: 'ocr',
    packet: 2,
    status: 'ready',
    answer: 'excess',
    corrections: 0,
    seconds: 9,
    loadSeconds: 2,
  }
  const results = [
    [first, second],
    [
      { ...second, answer: 'exact' },
      { ...first, packet: 3, answer: 'excess' },
    ],
  ]
  const paths = results.map((pair, i) => {
    const path = info.outputPath('practice-' + i + '.json')
    writeFileSync(
      path,
      JSON.stringify({
        schema: 'mirage-refund-comparison-v1',
        source: 'practice',
        prior: i ? 'seen' : 'first',
        results: pair,
      }),
    )
    return path
  })
  const output = aggregate(...paths)
  expect(output.status).toBe(0)
  expect(JSON.parse(output.stdout)).toMatchObject({
    independent: { exports: 0 },
    practice: {
      exports: 2,
      completedPairs: 2,
      priorExposure: { seen: 1, first: 1 },
      byArm: { ocr: { correct: 1 }, targeted: { correct: 2, answerChanges: 4 } },
      first: { targeted: { attempts: 1 } },
      second: { targeted: { attempts: 1 } },
      firstTimeOnly: { ocr: { attempts: 1, correct: 0 } },
      targetedOnlyCorrect: 1,
      plainOnlyCorrect: 0,
      medianPairedTargetedMinusPlainSeconds: -5,
    },
  })
})
