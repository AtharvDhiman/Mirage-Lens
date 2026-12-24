import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const fixture = (name: string) => 'tools/vision/investigate/refunds/dev/' + name + '.png'
const example = async (p: Page) => {
  await p.goto('/#/refund')
  await button(p, 'Try example').click()
  await expect(p.locator('.rf-result h2')).toHaveText(
    '₹150 still unaccounted for in these screenshots',
  )
}
const axe = async (p: Page) => {
  await p.evaluate(() => document.fonts.ready)
  const violations = (await new AxeBuilder({ page: p }).include('.rf').analyze()).violations
  expect(violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])).toEqual(
    [],
  )
}
test('home, direct links, keyboard entry, refresh and history reset local evidence', async ({
  page: p,
}) => {
  await p.goto('/')
  const home = p.getByRole('link', { name: 'Check a refund' })
  await home.focus()
  await p.keyboard.press('Enter')
  await expect(p).toHaveTitle(/Refund Investigator/)
  await expect(p.locator('h1')).toBeFocused()
  await axe(p)
  await button(p, 'Try example').press('Enter')
  await expect(p.locator('.rf-result h2')).toContainText('₹150')
  await p.goBack()
  await expect(home).toBeVisible()
  await p.goForward()
  await expect(button(p, 'Try example')).toBeVisible()
  await p.reload()
  await expect(p.locator('.rf-result')).toHaveCount(0)
})
test('sample shows matched evidence, unrelated order, resized duplicate, two credit links, undo', async ({
  page: p,
}) => {
  await example(p)
  await button(p, '₹150 initiated').click()
  await expect(p.locator('#rf-detail')).toBeFocused()
  await expect(p.locator('.rf-sheet i')).toBeVisible()
  await expect(p.locator('.rf-reading')).toContainText('VisionPsy2 saw Initiated')
  await p.getByText('Original reader answers').click()
  await expect(p.locator('.rf-view pre').last()).toContainText('Status: Initiated')
  await button(p, 'Add resized copy').click()
  await expect(p.locator('.rf-totals')).toContainText('₹250')
  await expect(p.locator('.rf-reason')).toContainText(/duplicate/i)
  await button(p, 'Try different order').click()
  await expect(p.locator('.rf-reason')).toContainText('different order')
  await expect(p.locator('.rf-result h2')).toContainText('₹150')
  // Both variants use the same posting ID. When they coexist they contradict each other.
  await button(p, 'Add posted ₹150').click()
  await expect(p.locator('.rf-result h2')).toContainText('Review needed')
  await expect(p.locator('.rf-result')).toContainText('repeated posting')
  await button(p, 'Undo').click()
  await button(p, 'Page 7').click()
  await button(p, 'Remove page').click()
  await button(p, 'Add posted ₹150').click()
  await expect(p.locator('.rf-result h2')).toContainText('₹0 gap')
  await expect(p.locator('.rf-chain')).toContainText('Superseded')
  await expect(p.locator('.rf-parts button')).toHaveCount(2)
  await button(p, 'Undo').click()
  await expect(p.locator('.rf-result h2')).toContainText('₹150')
  await expect(p.locator('.rf-report')).toContainText('₹250')
})
test('cropped evidence remains inspectable after attaching and verifying a complete view', async ({
  page: p,
}) => {
  await example(p)
  await button(p, 'Try cropped amount').click()
  await expect(p.locator('.rf-result h2')).toContainText('Review needed')
  await expect(p.locator('.rf-reading')).toContainText('right edge')
  await button(p, 'Add posted ₹150').click()
  await expect(p.locator('.rf-result h2')).toContainText('Review needed')
  await button(p, 'Page 6').click()
  await p.getByText('Review links and clearer copies').click()
  await p.getByLabel('Same posting verified in').selectOption({ index: 1 })
  await expect(p.locator('.rf-result h2')).toContainText('₹0 gap')
  await expect(p.locator('.rf-reason')).toContainText('clearer')
  await p.getByText('Original reader answers').click()
  await expect(p.locator('.rf-view pre').first()).toContainText('INR 150.C')
  await button(p, 'Undo').click()
  await expect(p.locator('.rf-result h2')).toContainText('Review needed')
})
test('real multiselect OCR, repeated file, source-specific edit, undo and reorder', async ({
  page: p,
}) => {
  test.setTimeout(90000)
  await p.goto('/#/refund')
  await button(p, 'Use my screenshots').click()
  const same = {
    name: 'nothing-to-do-with-it.png',
    mimeType: 'image/png',
    buffer: readFileSync(fixture('credit')),
  }
  await p
    .getByLabel('Add screenshots', { exact: true })
    .setInputFiles(['approval', 'payment', 'credit', 'pending'].map(fixture))
  await expect(p.locator('.rf-result h2')).toContainText('₹150 still', { timeout: 45000 })
  await p.getByLabel('Add screenshots', { exact: true }).setInputFiles(same)
  await expect(p.locator('.rf-result h2')).toContainText('₹150 still', { timeout: 25000 })
  await expect(p.locator('.rf-chain')).toContainText('Duplicate')
  await expect(p.locator('.rf-view')).not.toContainText('Saved model response')
  await button(p, 'Remove page').click()
  await button(p, 'Page 3').click()
  await p.getByLabel('Corrected amount').fill('Rs. 249.99')
  await button(p, 'Apply correction').click()
  await expect(p.locator('.rf-result h2')).toContainText('₹150.01')
  await expect(p.locator('.rf-edited')).toContainText('250.00 → Rs. 249.99')
  await button(p, 'Undo').click()
  await button(p, 'Move page earlier').click()
  await expect(p.locator('.rf-result h2')).toContainText('₹150 still')
  await expect(p.locator('.rf-report')).not.toContainText('249.99')
})
test('volunteer exercise download requires a deliberate action and excludes identity', async ({
  page: p,
}) => {
  await p.goto('/#/refund')
  await p.getByRole('button', { name: /volunteer exercise/ }).click()
  await expect(p.locator('.rf-pages button')).toHaveCount(2)
  await button(p, 'Short').click()
  await p.getByLabel('Optional feedback').selectOption('source')
  const receipt = p.waitForEvent('download')
  await button(p, 'Download anonymous task').click()
  const data = JSON.parse(readFileSync(await (await receipt).path(), 'utf8'))
  expect(data).toMatchObject({
    schema: 'mirage-task-v1',
    task: 'refund',
    feedback: 'source',
    completion: true,
    corrections: 0,
    result: 'gap',
  })
  expect(Object.keys(data).sort()).toEqual([
    'completion',
    'corrections',
    'feedback',
    'observed',
    'result',
    'schema',
    'seconds',
    'task',
  ])
})
for (const width of [320, 390, 768, 1024, 1440]) {
  test(
    'responsive evidence, keyboard focus and accessible controls at ' + width,
    async ({ page: p }) => {
      await p.setViewportSize({ width, height: 844 })
      await example(p)
      if (width === 1440 || width === 390) await axe(p)
      if (width === 1440)
        await p.evaluate(() => {
          document.body.style.zoom = '200%'
        })
      await button(p, '₹400 approved').click()
      await expect(p.locator('#rf-detail')).toBeFocused()
      await expect(p.locator('.rf-reading')).toContainText('INR 400.00')
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
        true,
      )
      await button(p, 'Back to evidence ↑').click()
      await expect(p.locator('#rf-evidence')).toBeFocused()
    },
  )
}

// Explicitly opt in outside CI. No test double, screenshot lookup or second model.
if (process.env.LENS_REAL === '1') {
  test('real 490M production upload with opt-in and a repeated file', async ({ playwright }) => {
    test.setTimeout(1200000)
    const { preview } = await import('vite')
    const server = await preview({ preview: { port: 4374, host: '127.0.0.1', strictPort: true } })
    const channel = process.env.LENS_CHROME === '1'
    const ctx = await playwright.chromium.launchPersistentContext(
      channel ? '.tmp/wasm-check-chrome' : '.tmp/refunds-chromium',
      {
        channel: channel ? 'chrome' : undefined,
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Test) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
        isMobile: true,
        hasTouch: true,
        viewport: { width: 390, height: 844 },
        reducedMotion: 'reduce',
      },
    )
    try {
      const page = ctx.pages()[0]
      const received: string[] = []
      let allowed = false
      await ctx.route('**/*', (r) => {
        const u = new URL(r.request().url())
        if (!['http:', 'https:'].includes(u.protocol)) return r.continue()
        if (u.origin === 'http://127.0.0.1:4374' && r.request().method() === 'GET') {
          if (u.pathname.endsWith('vision-worker-mobile.mjs')) received.push('worker')
          return r.continue()
        }
        if (
          allowed &&
          r.request().method() === 'GET' &&
          u.protocol === 'https:' &&
          /(^|\.)(huggingface\.co|hf\.co)$/.test(u.hostname)
        ) {
          received.push('model')
          return r.continue()
        }
        received.push('rejected')
        return r.abort()
      })
      await page.goto('http://127.0.0.1:4374/#/refund')
      await button(page, 'Use my screenshots').click()
      await page.getByLabel('Reader mode').selectOption('assisted')
      expect(received).toEqual([])
      allowed = true
      await page.getByLabel('Allow local VisionPsy2').check()
      await page.getByLabel('Also check the first clear transfer').check()
      const start = Date.now()
      await page
        .getByLabel('Add screenshots', { exact: true })
        .setInputFiles([fixture('packet-1a'), fixture('packet-1b')])
      await expect(page.locator('.rf-result h2')).toContainText('₹210 still', { timeout: 1100000 })
      const first = Date.now() - start
      await button(page, 'Page 2').click()
      await page.getByText('Original reader answers').click()
      await expect(page.locator('.rf-view pre').last()).toContainText('Credited')
      await expect(page.locator('.rf-view')).toContainText('Assisted review')
      const second = Date.now()
      await page.getByLabel('Add screenshots', { exact: true }).setInputFiles(fixture('packet-1b'))
      await expect(page.locator('.rf-chain')).toContainText('Duplicate')
      await expect(page.locator('.rf-result h2')).toContainText('₹210 still')
      await expect(page.locator('.rf-view')).not.toContainText('Saved model response')
      console.log({
        firstMs: first,
        repeatedMs: Date.now() - second,
        workers: received.filter((v) => v === 'worker').length,
        modelRequests: received.filter((v) => v === 'model').length,
      })
      expect(received).toContain('worker')
      expect(received).not.toContain('rejected')
    } finally {
      await ctx.close()
      server.httpServer.close()
    }
  })
}
