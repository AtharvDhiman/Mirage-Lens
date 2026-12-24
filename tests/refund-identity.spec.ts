import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const live = process.env.LENS_IDENTITY_LIVE === '1'
const local = process.env.LENS_IDENTITY_BASE
if (!live && local && !/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/.test(local))
  throw Error('Use a local preview or the public release')
test.use({
  browserName: process.env.LENS_IDENTITY_WEBKIT === '1' ? 'webkit' : 'chromium',
  serviceWorkers: 'block',
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  contextOptions: { reducedMotion: 'reduce' },
})

// Independently rendered fictional records, entered only via the normal picker.
async function picture(
  page: Page,
  role: 'approval' | 'posting',
  recipient: string,
  status = 'Credited',
  value = '400.00',
) {
  const image = await page.evaluate(
    async ({ role, recipient, status, value }) => {
      await document.fonts.ready
      const lines = [
        'Order ID: RF-362',
        'Refund ID: EP-417',
        ...('Destination: ' + recipient).split('\n'),
        ...(role === 'approval' ? [] : ['Posting ID: CR-956']),
        'Status: ' + (role === 'approval' ? 'Approved' : status),
        'Amount: INR ' + value,
        'Date: ' + (role === 'approval' ? '2026-12-17' : '2026-12-18'),
      ]
      const c = document.createElement('canvas')
      c.width = 1280
      c.height = 80 + lines.length * 82
      const ctx = c.getContext('2d')!
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.font = '36px Arial'
      ctx.fillStyle = '#232832'
      lines.forEach((line, i) => ctx.fillText(line, 64, 83 + 82 * i))
      return c.toDataURL().split(',')[1]
    },
    { role, recipient, status, value },
  )
  return {
    name: 'fictional-' + role + '.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  }
}
test('real recipient uploads compare entire identifiers, preserve a conflict and export redacted totals', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(225000)
  const root = live ? 'https://atharvdhiman.github.io/Mirage-Lens/' : (local ?? baseURL + '/')
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(e.name))
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(String(r.status()))
  })
  await page.route('**/*', (route) => {
    const r = route.request(),
      u = new URL(r.url())
    if (
      ['data:', 'blob:', 'about:'].includes(u.protocol) ||
      (r.method() === 'GET' &&
        u.href.startsWith(root) &&
        !u.search &&
        !u.href.includes('vision-worker'))
    )
      return route.continue()
    problems.push('Unexpected network request')
    return route.abort()
  })
  await page.goto(root + '#/refund')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const upload = page.getByLabel('Add screenshots', { exact: true })
  const expected = async (label: string) => {
    await expect(page.locator('.rf-pages button')).toHaveCount(2)
    await expect(button('Cancel reading')).toHaveCount(0, { timeout: 60000 })
    await expect(page.locator('.rf-result h2')).toContainText(label)
  }
  const exported = async (format: 'JSON' | 'HTML') => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      button('Download ' + format).click(),
    ])
    const data = readFileSync(await file.path(), 'utf8')
    expect(data).not.toMatch(
      /RF-362|EP-417|CR-956|8876|amber|@testbank|@otherbank|fictional-|data:image|blob:/i,
    )
    return data
  }
  const original = 'Bank Account 123456788876'
  const wrapped = 'Bank\nTo Account: 123456788876'
  const receiver = 'UPI\nReceiver UPI ID: amber@testbank'
  const cases = [
    [
      original,
      'Bank Account 923456788876',
      'Credited',
      '400.00',
      'Review needed',
      'review',
      0,
      null,
    ],
    [original, original, 'Credited', '400.00', '₹0 gap', 'exact', 40000, 0],
    [original, original, 'Pending', '400.00', '₹400 still', 'gap', 0, 40000],
    [original, original, 'Credited', '401.00', '₹1 in excess', 'excess', 40100, -100],
    [
      'UPI amber@testbank',
      'UPI amber@otherbank',
      'Credited',
      '400.00',
      'Review needed',
      'review',
      0,
      null,
    ],
    ['UPI amber@testbank', 'UPI amber@testbank', 'Credited', '400.00', '₹0 gap', 'exact', 40000, 0],
    [
      wrapped,
      'Bank\nTo Account: 923456788876',
      'Credited',
      '400.00',
      'Review needed',
      'review',
      0,
      null,
    ],
    [wrapped, wrapped, 'Credited', '400.00', '₹0 gap', 'exact', 40000, 0],
    [
      receiver,
      'UPI\nReceiver UPI ID: amber@otherbank',
      'Credited',
      '400.00',
      'Review needed',
      'review',
      0,
      null,
    ],
    [receiver, receiver, 'Credited', '400.00', '₹0 gap', 'exact', 40000, 0],
  ] as const
  await button('Use my screenshots').click()
  let prior = ''
  for (const [left, right, status, value, title, state, credited, gap] of cases) {
    const posting = await picture(page, 'posting', right, status, value)
    if (prior !== left) {
      if (prior) {
        await button('Clear case').click()
        await expect(page.locator('.rf-drop')).toBeVisible()
      }
      await upload.setInputFiles([await picture(page, 'approval', left), posting])
      prior = left
    } else {
      await button('Page 2').click()
      await page.getByLabel('Replace screenshot').setInputFiles(posting)
    }
    await expected(title)
    const data = JSON.parse(await exported('JSON'))
    expect(data.groups).toHaveLength(1)
    expect(data.groups[0]).toMatchObject({ state, approved: 40000, credited, gap })
    expect(data.rows.every((r: { reader: string }) => r.reader === 'ocr')).toBe(true)
    await expect(page.locator('.rf-report p')).toHaveText(data.note)
    if (state === 'review') {
      await button('Check disputed evidence').click()
      const panel = page.getByRole('group', { name: 'Recipient comparison' })
      await expect(panel).toContainText('Page 1')
      await expect(panel).toContainText('Page 2')
      await expect(panel).toContainText('destinations differ')
      expect(await panel.innerText()).not.toMatch(/8876|amber|@testbank|@otherbank/i)
      await panel.getByRole('button', { name: 'Inspect destination' }).click()
      await expect(page.getByLabel('Field to review')).toHaveValue('destination')
      if (left === original) {
        await page.getByLabel('Corrected destination').selectOption('voucher')
        await button('Apply correction').click()
        await expected(title)
        await button('Re-read page').click()
        await expected(title)
        const edited = JSON.parse(await exported('JSON'))
        expect(edited.groups[0]).toMatchObject({ state, approved: 40000, credited, gap })
        expect(edited.rows.some((r: { edited: boolean }) => r.edited)).toBe(true)
      }
      expect(await exported('HTML')).toContain('Comparison withheld')
    }
    console.log(left.startsWith('Bank') ? 'bank' : 'UPI', status, state, gap ?? 'withheld')
  }
  await button('Clear case').click()
  await expect(page.locator('.rf-view')).toHaveCount(0)
  expect(problems).toEqual([])
})
