import { expect, test } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
for (const width of [320, 1280]) {
  test(
    'Inspect the original one-cent evidence and scan the actual file at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 750 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const bad: string[] = []
      page.on('request', (r) => {
        if (
          r.url().startsWith('http') &&
          (!r.url().startsWith('http://127.0.0.1:4193/') ||
            r.method() !== 'GET' ||
            r.url().includes('vision-worker'))
        )
          bad.push(r.url())
      })
      await page.goto('/')
      await page.getByRole('button', { name: '108-image study' }).click()
      const study = page.getByRole('dialog', { name: 'One missing cent' })
      await expect(study.locator('.ix-study-read b')).toHaveText(['$0.7', '$0.71'])
      await expect(study.locator('img')).toBeVisible()
      await study.locator('summary').click()
      await expect(study.locator('pre').nth(1)).toContainText('Tax on fee $0.71')
      expect(await study.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true)
      expect((await new AxeBuilder({ page }).include('dialog[open]').analyze()).violations).toEqual(
        [],
      )
      await study.getByRole('button', { name: 'Scan this example' }).click()
      await expect(page.locator('.ix-right > .ix-bar')).toContainText('Text scan', {
        timeout: 25000,
      })
      await expect(page.locator('.ix-verdict')).toContainText('Needs review')
      await expect(page.locator('.ix-verdict')).toContainText('decimal')
      await expect(page.locator('.ix-raw pre').first()).toContainText('Tax on fee $0.7')
      await expect(page.locator('input[aria-label="Tax"]')).toHaveValue('$0.7')
      await page.locator('input[aria-label="Tax"]').fill('$0.71')
      await expect(page.locator('.ix-verdict')).toContainText('Figures differ')
      await expect(page.locator('.ix-verdict')).toContainText('$0.01')
      expect(bad).toEqual([])
    },
  )
}
