import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const upload = (p: Page, name: string, b = false) =>
  p
    .getByLabel(b ? 'Screenshot B' : 'Screenshot file', { exact: true })
    .setInputFiles('tools/vision/investigate/' + name + '.png')

// Synthetic worker replies isolate the upload state machine and denial paths.
// Model quality is evaluated by the separate browser capture script.
async function setup(p: Page, mode: 'success' | 'error' | 'delay') {
  let workers = 0
  await p.route('**/reader/vision-worker.mjs', (route) => {
    workers++
    return route.fulfill({
      contentType: 'application/javascript',
      body: `
      let count=0
      self.onmessage=({data})=>{
        if(!data.bitmap){self.postMessage({type:'disposed'});return}
        data.bitmap.close()
        self.postMessage({type:'progress',message:'Loading VisionPsy2 on this device…'})
        const n=count++
        if (n>0 && '${mode}'==='delay')return
        const text=['Subtotal $128.00\\nTax $9.60\\nDiscount $8.00\\nTotal $135.60','Transfer\\nAmount $250.00\\nFee $1.25\\nTotal debited $251.25','Transfer\\nAmount $250.00\\nFee $3.25\\nTotal debited $253.25']
        setTimeout(()=>self.postMessage((n>0 && '${mode}'==='error')?{type:'error',message:'GPU unavailable.'}:{type:'done',raw:text[n]}),90)
      }`,
    })
  })
  await p.setViewportSize({ width: 320, height: 700 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto('/')
  return () => workers
}
const enable = async (p: Page) => {
  await button(p, 'Auto-read with VisionPsy2').click()
  await button(p, 'Read and enable').click()
  await expect(button(p, 'Turn off auto-read')).toBeVisible()
}
test('AI uploads require consent and reuse one worker for A and B until clear', async ({
  page,
}) => {
  const count = await setup(page, 'success')
  await button(page, 'Auto-read with VisionPsy2').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('810 MB')
  await button(page, 'Check GPU without downloading').click()
  await expect(dialog.locator('.ix-device small')).not.toBeEmpty()
  await button(page, 'Cancel').click()
  expect(count()).toBe(0)
  await enable(page)
  await upload(page, 'transfer')
  await expect(page.locator('.ix-right > .ix-bar')).toContainText('Live', { timeout: 25000 })
  await expect(page.locator('.ix-verdict')).toContainText('251.25')
  await expect(page.locator('.ix-verdict')).toContainText('Text scan')
  await button(page, 'Compare screenshots').click()
  await upload(page, 'statement', true)
  await expect(button(page, 'Use B text scan')).toBeVisible({ timeout: 25000 })
  await page.locator('.ix-pair-confirm input').check()
  await expect(page.locator('.ix-pair-summary')).toContainText('2 figures differ')
  expect(count()).toBe(1)
  await button(page, 'Clear image').click()
  await expect(button(page, 'Auto-read with VisionPsy2')).toHaveAttribute('aria-pressed', 'false')
  await upload(page, 'transfer')
  await expect(page.locator('.ix-verdict')).toContainText('251.25', { timeout: 25000 })
  await expect(page.locator('.ix-right > .ix-bar')).toContainText('Text scan')
  expect(count()).toBe(1)
})
for (const mode of ['error', 'delay'] as const) {
  test('Keep OCR and disarm auto reads on ' + mode, async ({ page }) => {
    const count = await setup(page, mode)
    await enable(page)
    await upload(page, 'transfer')
    if (mode === 'delay') {
      await expect(page.locator('.ix-progress')).toContainText('Loading VisionPsy2', {
        timeout: 25000,
      })
      expect(
        await button(page, 'Stop').evaluate(
          (el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().width > 58,
        ),
      ).toBe(true)
      await button(page, 'Stop').click()
    } else
      await expect(page.getByRole('alert')).toContainText('GPU unavailable', { timeout: 25000 })
    await expect(page.locator('.ix-verdict')).toContainText('251.25')
    await expect(button(page, 'Auto-read with VisionPsy2')).toHaveAttribute('aria-pressed', 'false')
    await expect(page.locator('.ix-progress')).toHaveCount(0)
    await expect(button(page, 'Live AI')).toHaveCount(0)
    expect(count()).toBe(1)
  })
}
test('device advice and upload controls fit at phone width and expose readable controls', async ({
  page,
}) => {
  await setup(page, 'success')
  await button(page, 'Auto-read with VisionPsy2').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Low memory can reload a phone tab')
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBeTruthy()
  const results = await new AxeBuilder({ page }).include('dialog[open]').analyze()
  expect(results.violations).toEqual([])
})

test.describe('mobile CPU reader', () => {
  test.use({
    userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Mobile Safari/537.36',
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 780 },
  })
  test('a hidden suffix cannot be confirmed or exported as a match after mobile inference', async ({
    page,
  }) => {
    await page.goto('/')
    const response =
      'Return 3.00%\nOpen price $200.00\nClose price $206.00\nShares 4\nTrading fee $0.04\nNet profit $23.96'
    await page.route('**/reader/vision-worker-mobile.mjs', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `self.onmessage = ({data}) => {
        if(!data.bitmap) return self.postMessage({type:'disposed'})
        data.bitmap.close()
        self.postMessage({type:'done',raw:${JSON.stringify(response)}})
      }`,
      }),
    )
    await button(page, '108-image study').click()
    await button(page, 'Scan hidden price 099').click()
    await expect(page.locator('.ix-right > .ix-bar')).toContainText('Text scan', { timeout: 30000 })
    await button(page, 'Read with VisionPsy2').click()
    await button(page, 'Load and run').click()
    await expect(page.locator('.ix-right > .ix-bar')).toContainText('Live 490M')
    await expect(page.locator('.ix-verdict h2')).toHaveText('Needs review')
    await expect(button(page, 'I checked the selected figures against the image')).toHaveCount(0)
    await button(page, 'Review Exit price in the image').click()
    const exit = page.getByRole('textbox', { name: 'Exit price', exact: true })
    await expect(exit).toBeFocused()
    await expect(exit).toHaveValue('')
    await expect(exit).toHaveAttribute('aria-invalid', 'true')
    const event = page.waitForEvent('download')
    await button(page, 'Download report').click()
    const body = await (
      await import('node:fs/promises')
    ).readFile(await (await event).path(), 'utf8')
    expect(body).toContain('Cannot verify Exit price')
    expect(body).not.toContain('Figures agree')
    await button(page, '108-image study').click()
    await button(page, 'Replace with receipt 034').click()
    await expect(page.locator('.ix-right > .ix-bar')).toContainText('Text scan', { timeout: 30000 })
    await expect(page.locator('.ix-verdict')).toContainText('53.95', { timeout: 30000 })
  })
  test('a phone sees the smaller download before consent and no GPU work', async ({ page }) => {
    let calls = 0
    const requests: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/reader/') || r.url().includes('huggingface.co')) requests.push(r.url())
    })
    await page.route('**/reader/vision-worker-mobile.mjs', (route) => {
      calls++
      return route.fulfill({
        contentType: 'text/javascript',
        body: `let run = 0; self.onmessage = ({data}) => {
        if (data.type === 'dispose') return self.postMessage({type:'disposed'})
        data.bitmap.close()
        self.postMessage({type:'done', raw:run++ ? 'Transfer amount: $312.84, Transfer fee: $3.95, Tax on fee: $0.71, Total charged: $317.49 activity details: DEMO ONLY' : 'Receipt\\nSubtotal $128.00\\nTax $9.60\\nDiscount $8.00\\nTotal $135.60'})
      }`,
      })
    })
    await page.goto('/')
    await button(page, 'Auto-read with VisionPsy2').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('490M')
    await expect(dialog).toContainText('358 MB')
    await expect(dialog).not.toContainText('810 MB')
    await button(page, 'Cancel').click()
    expect(requests).toEqual([])
    await enable(page)
    await expect(page.locator('.ix-summary')).toContainText('Live 490M')
    await expect(page.locator('.ix-verdict')).toContainText('129.60')
    expect(calls).toBe(1)
    expect(requests).toHaveLength(1)
    await button(page, '108-image study').click()
    await button(page, 'Scan this example').click()
    await expect(page.locator('.ix-verdict')).toContainText('Separated labeled amounts', {
      timeout: 25000,
    })
    await expect(page.locator('.ix-verdict')).toContainText('Needs review')
    await expect(page.getByRole('textbox', { name: 'Tax', exact: true })).toHaveValue('$0.71')
    await expect(page.getByRole('textbox', { name: 'Fee', exact: true })).toHaveValue('$3.95')
    await button(page, 'I checked the selected figures against the image').click()
    await expect(page.locator('.ix-verdict')).toContainText('Figures differ')
    await expect(page.locator('.ix-verdict')).toContainText('$0.01')
    expect(calls).toBe(1)
    await button(page, 'Turn off auto-read').click()
    await expect(button(page, 'Auto-read with VisionPsy2')).toHaveAttribute('aria-pressed', 'false')
  })
})
