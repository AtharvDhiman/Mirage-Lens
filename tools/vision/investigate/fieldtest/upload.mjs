import { chromium, expect } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
const base = process.argv[2] || 'http://127.0.0.1:4272/'
const output = process.argv[3] || '.tmp/ui-108.json'
const rehearse = process.argv[4] === '--rehearse'
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)) throw new Error('Use a local preview URL')
const folder = 'tools/vision/investigate/fieldtest/'
const manifest = JSON.parse(await readFile(folder + 'cases.json', 'utf-8'))
const erratum = JSON.parse(await readFile(folder + 'erratum.json', 'utf-8'))
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const tab = await browser.newPage({
  reducedMotion: 'reduce',
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})
const ext = [],
  errors = [],
  cases = [],
  review = []
tab.on('request', (r) => {
  if (
    /^https?:/.test(r.url()) &&
    (!r.url().startsWith(base) || r.method() !== 'GET' || r.url().includes('vision-worker'))
  )
    ext.push(r.method())
})
tab.on('pageerror', (e) => errors.push(e.message))
try {
  await tab.goto(base)
  await expect(tab.getByRole('button', { name: '108-image study' })).toBeVisible()
  for (const { id, checks } of manifest) {
    const ref = id === erratum.id ? erratum.checks : checks
    const expected = ref.includes('different')
      ? 'different'
      : ref.includes('unknown')
        ? 'unknown'
        : 'match'
    const buffer = await readFile(folder + 'images/' + id + '.png')
    await tab
      .locator('input[type=file]')
      .setInputFiles({ name: 'judge.png', mimeType: 'image/png', buffer })
    await expect(tab.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Text scan', {
      timeout: 35000,
    })
    await expect(tab.locator('.ix-progress')).toHaveCount(0, { timeout: 35000 })
    await expect(tab.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Text scan')
    if (cases.length % 10 === 0) console.log('Running', id)
    await expect(tab.locator('.ix-verdict h2')).toHaveText(
      /^(Figures agree|Figures differ|Needs review)$/,
      { timeout: 35000 },
    )
    const label = (await tab.locator('.ix-verdict h2').innerText()).trim()
    const seen = label.includes('Figures agree')
      ? 'match'
      : label.includes('Figures differ')
        ? 'different'
        : 'unknown'
    cases.push({ id, expected, seen, label })
    // Freeze the untouched verdict first. The second measurement deliberately
    // exercises the generic confirmation on synthetic inputs. No field edits.
    if (rehearse) {
      const raw = await tab.locator('.ix-raw pre').first().textContent()
      const warnings = await tab.locator('.ix-verdict .ix-warning').allTextContents()
      const button = tab.getByRole('button', {
        name: 'I checked the selected figures against the image',
        exact: true,
      })
      const clicked = await button.isVisible()
      if (clicked) await button.click()
      const after = (await tab.locator('.ix-verdict h2').innerText()).trim()
      if (!['Needs review', 'Figures agree', 'Figures differ'].includes(after))
        throw Error('Incomplete review measurement')
      review.push({ id, raw, warnings, clicked, after })
    }
    await tab.getByRole('button', { name: 'Clear image' }).click()
    await expect(tab.locator('.ix-right > .ix-bar > .ix-kicker')).toContainText('Saved')
  }
} finally {
  await browser.close()
  const result = {
    total: cases.length,
    correctDeterminate: cases.filter((c) => c.seen !== 'unknown' && c.seen === c.expected).length,
    wrongDeterminate: cases.filter((c) => c.seen !== 'unknown' && c.seen !== c.expected),
    expUnknownHeld: cases.filter((c) => c.expected === 'unknown' && c.seen === 'unknown').length,
    additionalHolds: cases
      .filter((c) => c.expected !== 'unknown' && c.seen === 'unknown')
      .map((c) => c.id),
    ext,
    errors,
  }
  console.log(result)
  console.log([...new Set(cases.map((c) => c.label))])
  await writeFile(
    output,
    JSON.stringify(
      {
        browser: browser.version(),
        method:
          'Uploaded 108 fictional benchmark images individually in signed-out Chrome at 390 CSS pixels via the file input, fresh OCR, automatic safeguards, without edits, manual review or a model download. No use of file names as hints.',
        result,
        cases,
        ...(rehearse ? { simulatedConfirmation: review } : {}),
      },
      null,
      2,
    ) + '\n',
  )
  if (
    result.total !== 108 ||
    result.wrongDeterminate.length ||
    result.expUnknownHeld !== 18 ||
    ext.length ||
    errors.length
  )
    process.exitCode = 1
}
