import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const doc = 'tools/vision/investigate/'
for (const width of [320, 1440])
  test('comparison requires same record and recomputes edits at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await click(page, 'Compare screenshots')
    await click(page, 'Try example pair')
    const view = page.locator('.ix-pair')
    const consent = view.getByRole('checkbox')
    await expect(consent).toBeVisible({ timeout: 20000 })
    await expect(view).toContainText('Confirm the same record')
    await consent.check()
    await expect(view).toContainText('2 figures differ')
    await expect(view.getByText('+$2.00', { exact: true })).toHaveCount(2)
    await expect(view).toContainText('B · Figures agree')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
    const event = page.waitForEvent('download')
    await click(page, 'Save comparison')
    const report = await readFile(await (await event).path(), 'utf8')
    expect(report).toContain('+$2.00')
    expect(report).not.toMatch(/statement.png|blob:|Transfer complete/)
    await view.getByLabel('B Fee', { exact: true }).fill('$1.25')
    await expect(consent).not.toBeChecked()
    await consent.check()
    await expect(view).toContainText('1 figure differs')
    await expect(view).toContainText('B · Figures differ')
    await click(page, 'Undo B edits')
    await expect(consent).not.toBeChecked()
    await click(page, 'Read B with VisionPsy2')
    await expect(page.getByRole('dialog')).toContainText('810 MB')
    await click(page, 'Cancel')
    await click(page, 'Close comparison & clear B')
    await expect(view).toHaveCount(0)
  })
test('two local uploads keep independent scans and bad B never replaces the prior comparison', async ({
  page,
  baseURL,
}) => {
  const local = new URL('/', baseURL).href
  const unexpected: string[] = []
  page.on('request', (req) => {
    if (
      /^https?:/.test(req.url()) &&
      (!req.url().startsWith(local) ||
        req.method() !== 'GET' ||
        req.url().includes('vision-worker'))
    )
      unexpected.push(req.url())
  })
  await page.goto('/')
  await page.getByLabel('Screenshot file', { exact: true }).setInputFiles(doc + 'transfer.png')
  await expect(page.locator('.ix-verdict')).toContainText('251.25', { timeout: 20000 })
  await click(page, 'Compare screenshots')
  const other = page.getByLabel('Screenshot B', { exact: true })
  await other.setInputFiles(doc + 'statement.png')
  const panel = page.locator('.ix-pair')
  await panel.getByRole('checkbox').check({ timeout: 20000 })
  await expect(panel).toContainText('2 figures differ')
  await other.setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('abc') })
  await expect(panel.getByRole('alert')).toContainText('B was not changed')
  await expect(panel).toContainText('2 figures differ')
  await other.setInputFiles(doc + 'receipt.png')
  await expect(panel).toContainText('Check document types', { timeout: 20000 })
  await expect(panel.getByRole('checkbox')).toHaveCount(0)
  await expect(page.locator('.ix-verdict')).toContainText('251.25')
  await click(page, 'Clear image')
  await expect(panel).toHaveCount(0)
  expect(unexpected).toEqual([])
})

test('a stopped or disputed model result cannot silently clear the OCR reading', async ({
  page,
}) => {
  // Simulate a conflicting reader only for state transitions. Actual WebGPU
  // and physical extraction runs are documented separately.
  let count = 0
  await page.route('**/reader/vision-worker.mjs', async (route) => {
    count++
    await route.fulfill({
      contentType: 'application/javascript',
      body: "self.onmessage=({data})=>{ if(!data.bitmap)return self.close(); data.bitmap.close();self.postMessage({type:'done',raw:data.prompt.includes('Question:')?'$88.00':'Transfer\\nAmount $250.00\\nFee $1.25\\nTip $3.00\\nTotal debited $251.25'}) }",
    })
  })
  await page.goto('/')
  await page.getByLabel('Screenshot file', { exact: true }).setInputFiles(doc + 'transfer.png')
  await expect(page.locator('.ix-verdict')).toContainText('251.25', { timeout: 20000 })
  await click(page, 'Read with VisionPsy2')
  await click(page, 'Load and run')
  await expect(page.locator('.ix-verdict')).toContainText('Needs review')
  await expect(page.getByRole('table', { name: 'Unedited readings' })).toContainText('Tip')
  await click(page, 'OCR')
  await expect(page.locator('.ix-verdict')).toContainText('Needs review')
  await expect(page.getByRole('textbox', { name: 'Tip', exact: true })).toHaveValue('')
  await click(page, 'Does the math add up?')
  await expect(page.locator('.ix-notes')).toContainText('Needs review')
  for (let i = 0; i < 2; i++) {
    await page.locator('textarea').fill('What total?')
    await click(page, 'Ask VisionPsy2')
    await expect(page.locator('.ix-notes article').first()).toContainText('Incomplete evidence')
  }
  await expect(page.locator('.ix-notes article').first()).toContainText('Reused in this case')
  await click(page, 'I checked the selected figures against the image')
  await expect(page.locator('.ix-verdict')).toContainText('Figures agree')
  await page.getByRole('textbox', { name: 'Fee', exact: true }).fill('1.25')
  await expect(page.locator('.ix-verdict')).toContainText('Needs review')
  await click(page, 'Receipt')
  await expect(page.locator('.ix-notes article')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Release model' })).toBeVisible()
  await click(page, 'Release model')
  expect(count).toBe(1)
})
test('heading correction is explicit and can be undone', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 400 })
  await page.setContent(
    '<body style="font:32px/60px Arial;background:white;padding:20px">Tax Invoice<br>Subtotal $40.00<br>Tax $2.00<br>Total $42.00</body>',
  )
  const buffer = await page.screenshot()
  await page.goto('/')
  await page
    .getByLabel('Screenshot file', { exact: true })
    .setInputFiles({ name: 'tax.png', mimeType: 'image/png', buffer })
  await expect(page.getByRole('button', { name: 'Apply as my edits' })).toBeVisible({
    timeout: 20000,
  })
  await expect(page.locator('.ix-verdict')).toContainText('Needs review')
  await click(page, 'Apply as my edits')
  await expect(page.locator('.ix-verdict')).toContainText('Figures agree')
  await click(page, 'Undo edits')
  await expect(page.locator('.ix-verdict')).toContainText('Needs review')
})

test('earlier answers stay labeled after edits and a new answer in the report', async ({
  page,
}) => {
  await page.goto('/')
  await click(page, 'What is the total?')
  await page.getByRole('textbox', { name: 'Total', exact: true }).fill('129.60')
  await expect(page.locator('.ix-verdict')).toContainText('Figures agree')
  const notes = page.locator('.ix-notes article')
  await expect(notes.first()).toContainText('Earlier answer')
  await expect(notes.first()).toContainText('$135.60')
  await click(page, 'What is the total?')
  await expect(notes.first()).not.toContainText('Earlier answer')
  await expect(notes.first()).toContainText('129.60')
  await page.locator('.ix-report input[type=checkbox]').check()
  const downloaded = page.waitForEvent('download')
  await click(page, 'Download report')
  const report = await readFile(await (await downloaded).path(), 'utf8')
  expect(report).toContain('Earlier answer · Reviewed fields have changed')
  expect(report).toContain('129.60 (reviewed value)')
  await click(page, 'Undo edits')
  await expect(notes.first()).toContainText('Earlier answer')
  await click(page, 'Transfer')
  await expect(notes).toHaveCount(0)
  await expect(page.locator('.ix-report input[type=checkbox]')).not.toBeChecked()
})

test('B-only charges remain editable and rolling back A cannot restore confirmation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 780, height: 400 })
  await page.setContent(
    '<style>body{font:34px/65px Arial;margin:24px;background:white;color:black}</style>STORE RECEIPT<br>Subtotal $100.00<br>Tax $8.00<br>Handling charge $3.00<br>Total $111.00',
  )
  const buffer = await page.screenshot()
  await page.setViewportSize({ width: 375, height: 820 })
  await page.goto('/')
  await click(page, 'Compare screenshots')
  const panel = page.locator('.ix-pair')
  await page
    .getByLabel('Screenshot B', { exact: true })
    .setInputFiles({ name: 'handling.png', mimeType: 'image/png', buffer })
  const checkbox = panel.getByRole('checkbox')
  await checkbox.check({ timeout: 20000 })
  await page.getByRole('textbox', { name: 'Total', exact: true }).fill('129.60')
  await expect(checkbox).not.toBeChecked()
  await click(page, 'Undo edits')
  await expect(checkbox).not.toBeChecked()
  await expect(panel.locator('tr[data-state]')).toHaveCount(0)
  const handling = panel.getByLabel('B Handling', { exact: true })
  await handling.fill('')
  await expect(handling).toBeFocused()
  await expect(panel).toContainText('B · Needs review')
  await handling.fill('$3.00')
  await expect(panel).toContainText('B · Figures agree')
  await checkbox.check()
  await expect(panel.locator('tr[data-state]').first()).toBeVisible()
})

test('pasting or dropping within B keeps A intact and clearing B removes its errors', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Total', exact: true }).fill('129.60')
  await click(page, 'Compare screenshots')
  const panel = page.locator('.ix-pair')
  const send = async (type: 'paste' | 'drop', file: Buffer) =>
    panel.evaluate(
      (element, { type, base64 }) => {
        const data = new DataTransfer()
        data.items.add(
          new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'sample.png', {
            type: 'image/png',
          }),
        )
        const event =
          type === 'paste'
            ? new ClipboardEvent(type, { clipboardData: data, bubbles: true, cancelable: true })
            : new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true })
        element.dispatchEvent(event)
      },
      { type, base64: file.toString('base64') },
    )
  await expect(panel).toBeFocused()
  await send('paste', await readFile(doc + 'receipt.png'))
  await expect(panel.getByLabel('B Total', { exact: true })).toHaveValue('$135.60', {
    timeout: 20000,
  })
  await expect(page.getByRole('textbox', { name: 'Total', exact: true })).toHaveValue('129.60')
  const blank = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 400
    canvas.height = 300
    return canvas.toDataURL().split(',')[1]
  })
  await send('drop', Buffer.from(blank, 'base64'))
  await expect(panel.getByRole('alert')).toContainText('No readable text in B', { timeout: 20000 })
  await click(page, 'Close comparison & clear B')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Total', exact: true })).toHaveValue('129.60')
})
