import { expect, test } from '@playwright/test'

// Re-create the six screenshots that exposed silent charge omissions. Let the
// browser rasterize the fixture, then use the same local OCR as a user upload.
const receipt = ['STORE RECEIPT', 'Subtotal $100.00', 'Tax $8.00']
const handling = [...receipt, 'Handling charge $3.00']
const transfer = ['TRANSFER', 'Amount $1000.00', 'Fee $10.00', 'GST $1.80']
const tip = [...receipt, 'Tip $3.00']
for (const [labels, total, expected] of [
  [handling, 'Total $111.00', 'Figures agree'],
  [handling, 'Total $108.00', 'Figures differ'],
  [transfer, 'Total debited $1011.80', 'Figures agree'],
  [transfer, 'Total debited $1010.00', 'Figures differ'],
  [tip, 'Total $111.00', 'Figures agree'],
  [tip, 'Total $108.00', 'Figures differ'],
] as const) {
  test('real OCR includes ' + labels.at(-1) + ' with ' + total, async ({ page }) => {
    const lines = [...labels, total]
    await page.setViewportSize({ width: 780, height: 400 })
    await page.setContent(
      '<style>body{font:34px/65px Arial;margin:24px;background:white;color:black}</style>' +
        lines.map((text) => '<div>' + text + '</div>').join(''),
    )
    const buffer = await page.screenshot()
    await page.goto('/')
    await page.locator('input[type=file]').setInputFiles({
      name: 'fixture.png',
      mimeType: 'image/png',
      buffer,
    })
    await expect(page.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Text scan', {
      timeout: 35000,
    })
    await expect(page.locator('.ix-raw pre').first()).toHaveText(lines.join('\n'))
    await expect(page.locator('.ix-verdict h2')).toHaveText(expected)
  })
}
