import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Render independently of all six study layouts. No OCR hint or injected
// reader output. Run the same picker, re-use just the approval between cases.
async function receipt(page: Page, destination: string, body: string) {
  const encoded = await page.evaluate(
    async ({ destination, body }) => {
      await document.fonts.ready
      const canvas = document.createElement('canvas')
      const lines = [
        'Fictional account',
        'Order ID: AT-482',
        'Refund ID: RB-672',
        'Destination: ' + destination,
        ...body.split('\n'),
      ]
      canvas.width = 1230
      canvas.height = 80 + lines.length * 82
      const c = canvas.getContext('2d')!
      c.fillStyle = '#fff'
      c.fillRect(0, 0, canvas.width, canvas.height)
      c.fillStyle = '#232832'
      c.font = '36px Arial'
      lines.forEach((s, i) => c.fillText(s, 68, 83 + i * 82))
      return canvas.toDataURL().split(',')[1]
    },
    { destination, body },
  )
  return { name: 'independent.png', mimeType: 'image/png', buffer: Buffer.from(encoded, 'base64') }
}
const paid = 'Amount: INR 400.00\nStatus: Credited'
const approval = 'Status: Approved\nAmount: INR 400.00\nDate: 2026-12-17'
const cases = [
  ['INR 400.00 will be credited in 5 days', 'unpaid'],
  ['INR 400.00 to be credited', 'unpaid'],
  ['INR 400.00 should be credited by Friday', 'unpaid'],
  ['INR 400.00 will be\ncredited\nin 5 days', 'unpaid'],
  ['INR 400.00 credited?', 'unpaid'],
  [paid + '\nDate: 2026-11-10', 'review'],
  [paid + '\nDate: 2026-99-99', 'review'],
  [paid + '\nDate: 2026-11-31', 'review'],
  [paid + '\nStatus: Pending', 'review'],
  ['Amount: INR 400.00\nStatus: Pending', 'gap'],
  [paid + '\nDate: 2026-12-18', 'exact'],
  [paid, 'review'],
]
test('₹400 independent uploaded pixels, conflicting printed status and controls', async ({
  page,
}) => {
  test.setTimeout(240000)
  await page.goto('/#/refund')
  await page.getByRole('button', { name: 'Use my screenshots', exact: true }).click()
  const input = page.getByLabel('Add screenshots', { exact: true })
  const head = page.locator('.rf-result h2')
  for (const [i, [body, state]] of cases.entries()) {
    const instrument = i === cases.length - 1
    const row = await receipt(
      page,
      instrument ? 'Credit Card' : 'Bank',
      'Posting ID: CR-746\n' + body,
    )
    if (instrument) await page.getByRole('button', { name: 'Clear case' }).click()
    if (i === 0 || instrument)
      await input.setInputFiles([await receipt(page, instrument ? 'UPI' : 'Bank', approval), row])
    else {
      await page.getByRole('button', { name: 'Page 2', exact: true }).click()
      await page.getByLabel('Replace screenshot').setInputFiles(row)
    }
    await expect(page.getByRole('button', { name: 'Cancel reading' })).toHaveCount(0, {
      timeout: 50000,
    })
    await expect(head).toHaveCount(1)
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download JSON' }).click(),
    ])
    const raw = readFileSync(await file.path(), 'utf8')
    const data = JSON.parse(raw)
    expect(raw).not.toMatch(/AT-482|RB-672|CR-746/)
    expect(data.groups, body).toHaveLength(1)
    const g = data.groups[0]
    expect(g.approved, body).toBe(40000)
    if (state === 'unpaid') expect(['gap', 'review'], body).toContain(g.state)
    else expect(g.state, body).toEqual(state)
    expect(g.credited, body).toBe(state === 'exact' ? 40000 : 0)
    expect(g.gap, body).toBe(g.state === 'review' ? null : state === 'exact' ? 0 : 40000)
    await expect(head).toContainText(
      g.state === 'review' ? 'Review needed' : g.state === 'exact' ? '₹0 gap' : '₹400 still',
    )
    await expect(page.locator('.rf-report p')).toHaveText(data.note)
  }
})
