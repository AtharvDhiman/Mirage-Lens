import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const width of [320, 1280]) {
  test(
    'the optional challenge keeps the active case and feedback private at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 820 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      const panel = page.locator('.ix-challenge')
      const summary = panel.locator('summary')
      const click = (name: string) => panel.getByRole('button', { name, exact: true }).click()
      const stored = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
      const total = page.getByRole('textbox', { name: 'Total', exact: true })
      await total.fill('129.60')
      await expect(page.locator('.ix-verdict')).toContainText('Figures agree')
      const before = await stored()
      const requests: string[] = []
      page.on('request', (request) => {
        if (
          request.method() !== 'GET' ||
          (/^https?:/.test(request.url()) &&
            new URL(request.url()).origin !== new URL(page.url()).origin)
        )
          requests.push(request.method())
      })
      await expect(summary).toContainText('Try a 60-second challenge')
      await summary.click()
      await click('Start challenge')
      await expect(panel.getByRole('timer')).toBeVisible()
      await click('Show Lens check')
      await expect(panel).toContainText('Difference +$6.00.')
      await click('$6.00 too high')
      await expect(panel.getByRole('heading')).toHaveText('Correct. The total is $6.00 too high.')
      await expect(panel.getByRole('timer')).toHaveCount(0)
      await panel.getByLabel('How clear was the check?').selectOption('clear')
      await panel.getByLabel('Which device did you use?').selectOption('tablet')
      const download = page.waitForEvent('download')
      await click('Save feedback JSON')
      const report = await download
      expect(report.suggestedFilename()).toBe('mirage-lens-feedback.json')
      const feedback = JSON.parse(await readFile(await report.path(), 'utf8'))
      expect(feedback).toEqual({
        exercise: 'receipt-total-v1',
        answer: 'higher',
        correct: true,
        elapsedSeconds: expect.any(Number),
        openedCheck: true,
        clarity: 'clear',
        device: 'tablet',
      })
      expect(Number.isInteger(feedback.elapsedSeconds)).toBe(true)
      expect(feedback.elapsedSeconds).toBeGreaterThan(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      await click('Try again')
      await expect(panel).not.toContainText('Difference +$6.00.')
      await click('It matches')
      await expect(panel.getByRole('heading')).toHaveText('The total is $6.00 too high.')
      await expect(panel.getByLabel('Which device did you use?')).toHaveValue('')
      await summary.click()
      await expect(panel.getByRole('heading', { includeHidden: true })).toHaveCount(0)
      await summary.click()
      await expect(panel.getByRole('button', { name: 'Start challenge' })).toBeVisible()
      await expect(total).toHaveValue('129.60')
      expect(await stored()).toBe(before)
      expect(requests).toEqual([])
    },
  )
}
