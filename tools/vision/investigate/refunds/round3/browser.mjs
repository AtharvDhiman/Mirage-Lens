// Run against the production build. Read only supplied fictional images.
import { chromium, webkit, expect } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { preview } from 'vite'
import { readFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:4484/'
const dir = '.tmp/row-walkthrough-' + Date.now()
mkdirSync(dir, { recursive: true })
console.log(dir)
const server = await preview({ preview: { host: '127.0.0.1', port: 4484, strictPort: true } })
const file = (n) => fileURLToPath(new URL('dev/' + n + '.png', import.meta.url))
const example = (n) => fileURLToPath(new URL('../dev/' + n + '.png', import.meta.url))
async function check(browser, width) {
  const ctx = await browser.newContext({
    viewport: { width, height: 844 },
    hasTouch: width <= 390,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const tag = browser.browserType().name() + '-' + width
  const p = await ctx.newPage()
  const problems = []
  p.on('pageerror', (e) => problems.push(e.name))
  await ctx.route('**/*', (route) => {
    const r = route.request(),
      u = new URL(r.url())
    if (
      ['blob:', 'data:', 'about:'].includes(u.protocol) ||
      (u.href.startsWith(base) &&
        !u.search &&
        r.method() === 'GET' &&
        !u.pathname.includes('vision-worker'))
    )
      return route.continue()
    problems.push('unexpected request')
    return route.abort()
  })
  p.on('response', (r) => {
    if (r.status() >= 400) problems.push(String(r.status()))
  })
  const button = (name) => p.getByRole('button', { name, exact: true })
  const upload = p.getByLabel('Add screenshots', { exact: true })
  const head = p.locator('.rf-result h2')
  const decision = async (label, pages = 2) => {
    try {
      await expect(p.locator('.rf-pages button')).toHaveCount(pages, { timeout: 90000 })
      await expect(button('Cancel reading')).toHaveCount(0, { timeout: 90000 })
      await expect(head).toContainText(label, { timeout: 90000 })
    } catch (error) {
      console.error(tag, problems, await p.locator('.rf').innerText())
      await image('failure')
      throw error
    }
  }
  const click = async (name) => (width <= 390 ? button(name).tap() : button(name).click())
  const clear = async () => {
    await click('Clear case')
    await expect(p.locator('.rf-view')).toHaveCount(0)
    await expect(p.locator('.rf-drop')).toBeVisible()
  }
  const geometry = async () => {
    await p.evaluate(() => document.fonts.ready)
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'Page overflow ' + tag,
    )
  }
  const image = async (label) =>
    p.screenshot({ path: dir + '/' + tag + '-' + label + '.png', animations: 'disabled' })
  const exported = async (format) => {
    const [d] = await Promise.all([p.waitForEvent('download'), click('Download ' + format)])
    const body = readFileSync(await d.path(), 'utf8')
    assert(!/AS-267|QP-748|JB-472|JX-402|<img|blob:|data:image|Posting ID:|\.png\b/.test(body))
    return body
  }
  try {
    await p.goto(base + '#/refund')
    const entry = button('Use my screenshots')
    await entry.focus()
    await p.keyboard.press('Enter')
    await upload.setInputFiles([file(625736), file(571561)])
    await decision('₹370 still')
    await geometry()
    await image('summary')
    const credit = p.locator('.rf-chain button').nth(1)
    await credit.focus()
    await p.keyboard.press('Enter')
    await expect(p.locator('#rf-detail')).toBeFocused()
    const explanation = p.locator('.rf-why')
    await explanation.locator('summary').focus()
    await p.keyboard.press('Enter')
    await expect(explanation).toContainText('JX-402')
    await expect(explanation).toContainText(/balance/i)
    await expect(explanation.locator('img')).toBeVisible()
    await explanation.evaluate((el) => el.scrollIntoView({ block: 'start' }))
    const tree = await explanation.ariaSnapshot()
    assert(
      tree.includes('Why this row?') && tree.includes('JX-402'),
      'Accessible source description',
    )
    await geometry()
    assert(
      await explanation.evaluate((el) => {
        const crop = el.querySelector('.rf-cut')
        const rect = crop.getBoundingClientRect(),
          wrap = el.getBoundingClientRect()
        return (
          rect.left >= wrap.left &&
          rect.right <= wrap.right &&
          getComputedStyle(crop).borderTopWidth === '0px'
        )
      }),
      'The crop must stay inside the panel with no receipt divider',
    )
    assert(
      await explanation.evaluate((el) => {
        const img = el.querySelector('.rf-cut img')
        const area = el.querySelector('.rf-cut').getBoundingClientRect()
        const hit = document.elementFromPoint(area.x + area.width / 2, area.y + area.height / 2)
        return hit === img
      }),
      'No sticky page preview may obscure the selected crop',
    )
    await image('row')
    if (width === 390 || width === 1440) {
      const errors = (await new AxeBuilder({ page: p }).include('.rf').analyze()).violations
      assert.deepEqual(
        errors.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        [],
      )
    }
    if (width === 1440 || width === 320) {
      await p.addStyleTag({
        content:
          '.rf :is(p,button,label,summary,small,samp,pre,select,input){font-size:200% !important}',
      })
      await geometry()
      await image('large')
      await p.reload()
      await expect(button('Try example')).toBeVisible()
    } else {
      await clear()
    }
    if (width === 390) {
      await upload.setInputFiles([file(625736), file(462903)])
      await decision('Review needed')
      await click('Page 2')
      await p.getByLabel('Replace screenshot').setInputFiles(file(128877))
      await decision('₹0 gap')
      await click('Page 2')
      await p.getByLabel('Corrected amount').fill('INR 739.99')
      await click('Apply correction')
      await decision('₹0.01')
      await click('Re-read page')
      await decision('₹0.01')
      const data = JSON.parse(await exported('JSON')),
        html = await exported('HTML')
      assert.equal(data.groups[0].gap, 1)
      assert(data.rows.some((r) => r.edited))
      assert(html.includes(data.note))
      await expect(p.locator('.rf-report p')).toHaveText(data.note)
      await clear()
      await upload.setInputFiles([file(625736), file(417771)])
      await decision('₹740 still')
      await clear()
      await upload.setInputFiles(['order', 'payment', 'approval', 'credit', 'pending'].map(example))
      await decision('₹150 still', 5)
      await upload.setInputFiles(example('copy'))
      await decision('₹150 still', 6)
      await upload.setInputFiles(example('posted'))
      await decision('₹0 gap', 7)
      await clear()
    }
    assert.deepEqual(problems, [])
    console.log(tag, 'passed')
  } finally {
    await ctx.close()
  }
}
try {
  for (const engine of [chromium, webkit]) {
    const b = await engine.launch()
    try {
      for (const w of [320, 390, 768, 1440]) await check(b, w)
    } finally {
      await b.close()
    }
  }
} finally {
  server.httpServer.close()
}
