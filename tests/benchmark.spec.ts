import { test, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import scores from '../tools/vision/investigate/benchmark/results.json' with { type: 'json' }

const { desktop, ocr } = scores

function figures(run: typeof desktop | typeof ocr) {
  const d = run.documents
  const counts = d.confusionExpectedThenObserved
  const sum = (row: typeof counts.match) => row.match + row.different + row.unknown
  return [
    `${d.correct}/${d.total}`,
    `${d.attempted}/${d.resolvable}`,
    `${d.abstained}/${d.total}`,
    `${counts.different.different}/${sum(counts.different)}`,
    `${d.falseAlerts}/${sum(counts.match)}`,
    `${run.paired}/${run.visible}`,
    `${run.seconds.median.toFixed(2)} s`,
  ]
}

for (const width of [320, 1440]) {
  test('Saved benchmark figures, keyboard navigation and fit at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    const trigger = page.getByRole('button', { name: '33-case results' })
    const dialog = page.getByRole('dialog', { name: '33-case results' })
    await trigger.click()
    await expect(dialog.getByRole('button', { name: 'Close results' })).toBeFocused()
    const table = dialog.getByRole('table', { name: 'Saved reader results' })
    await expect(table.locator('td:nth-child(2)')).toHaveText(figures(desktop))
    await expect(table.locator('td:nth-child(3)')).toHaveText(figures(ocr))
    await expect(dialog).toContainText('browser version of VisionPsy2')
    await expect(dialog).toContainText('shipping charge')
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true)
    const replay = dialog.getByRole('link', { name: /replay the checks/ })
    await expect(replay).toHaveAttribute('href', /\/tools\/vision\/investigate\/benchmark#replay$/)
    await page.keyboard.press('Tab')
    await expect(replay).toBeFocused()
    const result = await new AxeBuilder({ page }).include('.ix-benchmark').analyze()
    expect(result.violations).toEqual([])
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await expect(trigger).toBeFocused()
    await trigger.click()
    await dialog.getByRole('button', { name: 'Close results' }).click()
    await expect(trigger).toBeFocused()
  })
}
