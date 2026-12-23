import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const width of [320, 1280]) {
  test(
    'Volunteer test keeps the first answer and reveals no scores early at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      const panel = page.locator('.ix-challenge')
      const click = async (name: string) => panel.getByRole('button', { name, exact: true }).click()
      const storage = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
      const total = page.getByRole('textbox', { name: 'Total', exact: true })
      await total.fill('129.60')
      const before = await storage()
      const requests: string[] = []
      page.on('request', (r) => {
        if (/^https?:/.test(r.url())) requests.push(r.method())
      })
      await panel.locator('summary').click()
      await click('Volunteer test')
      await panel.getByLabel(/Have you seen/).selectOption('no')
      const seen = new Set<string>()
      const expected = []
      for (let i = 0; i < 3; i++) {
        await click(i ? 'Next receipt' : 'Open first receipt')
        await expect(panel.getByRole('timer')).toBeVisible()
        await expect(panel.locator('.ix-challenge-math')).toHaveCount(0)
        const [merchant, ...figures] = await panel.locator('dl div').allTextContents()
        seen.add(merchant)
        const [sub, tax, discount, printed] = figures.map((v) =>
          Math.round(Number(v.split('$')[1]) * 100),
        )
        const delta = printed - sub - tax + discount
        if (i === 1) {
          await click('Show Lens check')
          await expect(panel.getByRole('status')).toContainText(
            '$' + ((sub + tax - discount) / 100).toFixed(2),
          )
        }
        const answer = i === 2 ? 'unsure' : delta === 0 ? 'equal' : delta > 0 ? 'higher' : 'lower'
        await click(
          { equal: 'It matches', higher: 'Too high', lower: 'Too low', unsure: 'I’m not sure' }[
            answer
          ],
        )
        expected.push({
          card: expect.any(Number),
          answer,
          correct: i !== 2,
          elapsedSeconds: expect.any(Number),
          openedCheck: i === 1,
        })
        await expect(panel.getByRole('timer')).toHaveCount(0)
        if (i < 2) await expect(panel).not.toContainText(/correct|Incorrect|Your results/i)
      }
      expect(seen.size).toBe(3)
      await expect(panel).toContainText('2 of 3 right')
      await expect(panel.locator('li')).toHaveCount(3)
      await panel.getByLabel(/Which device/).selectOption('emulator')
      const event = page.waitForEvent('download')
      await click('Save feedback JSON')
      const file = await event
      expect(file.suggestedFilename()).toBe('mirage-volunteer.json')
      const data = JSON.parse(await readFile(await file.path(), 'utf8'))
      expect(data).toEqual({
        exercise: 'volunteer-receipts-v1',
        priorExposure: 'no',
        device: 'emulator',
        clarity: null,
        responses: expected,
      })
      for (const response of data.responses) {
        expect(response.elapsedSeconds).toBeGreaterThan(0)
        expect(Number.isInteger(response.elapsedSeconds)).toBe(true)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
      await click('Exit and clear test')
      await click('Volunteer test')
      await expect(panel.getByLabel(/Have you seen/)).toHaveValue('')
      await click('Open first receipt')
      await panel.locator('summary').click()
      await expect(panel.locator('.ix-vol')).toHaveCount(0)
      await expect(total).toHaveValue('129.60')
      expect(await storage()).toBe(before)
      expect(requests).toEqual([])
    },
  )
}
