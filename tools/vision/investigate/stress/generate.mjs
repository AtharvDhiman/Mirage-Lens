// All three fictional cases were fixed before the readers ran.
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const out = resolve(process.argv[2] || '.tmp/inv-stress/render')
mkdirSync(out, { recursive: true })
const font = readFileSync(
  new URL(
    '../../../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
    import.meta.url,
  ),
).toString('base64')
const base = `
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}
*{box-sizing:border-box}
body,h1,p{margin:0}
body{font:460 21px Inter;color:#322c25;font-variant-numeric:tabular-nums}
header,section{display:flex;align-items:center;justify-content:space-between}
header{font-size:.67em;font-weight:650;letter-spacing:.1em;text-transform:uppercase}
b{font-weight:570}
h1{font-size:1.32em;font-weight:660;letter-spacing:-.04em}
`
const row = (label, value) => '<section><span>' + label + '</span><b>' + value + '</b></section>'
const layouts = {
  tilted: [
    536,
    440,
    `
body{background:#d9d3c7;padding:29px 47px}
article{background:#fffcf3;border:1px solid #d1c4b2;padding:24px 31px;transform:rotate(-3deg);box-shadow:3px 9px 17px #302a1d29}
header{color:#786753}h1{margin:18px 0;color:#273a33}
section{height:53px;border-top:1px solid #dfdbd3}
section:last-child{border-top:2px dashed #83694e;height:69px;font-size:1.15em;font-weight:650}
`,
    `<article><header>Café receipt<span>Fictional</span></header><h1>Elm Street Bakery</h1>
${row('Subtotal', '$35.80')}${row('Tax', '$2.87')}${row('Tip', '$5.00')}${row('Total', '$43.67')}</article>`,
  ],
  compact: [
    304,
    204,
    `
body{font-size:13px;color:#768190;background:#edf1f5;padding:15px 17px}
header{font-size:10px;color:#586c82}h1{margin:12px 0;font-size:16px;color:#647386}
section{height:32px;border-top:1px solid #d5dce4}
section:last-child{font-weight:580;height:41px;color:#64768b}
`,
    `<header>Transfer<span>Fictional</span></header><h1>Payment sent</h1>
${row('Amount', '$304.10')}${row('Fee', '$0.90')}${row('Total debited', '$306.00')}`,
  ],
  columns: [
    628,
    378,
    `
body{padding:30px 33px;background:#14283b;color:#e2f3ff}
header{color:#afc9da}h1{margin:14px 0 22px}
article{display:grid;grid-template-columns:1fr 1fr;gap:12px}
section{align-items:start;flex-direction:column;background:#203e53;border-radius:13px;padding:17px 20px;height:107px}
span{font-size:17px;color:#bed3e3}b{font-size:29px}
section:first-child{background:#196455}
`,
    `<header>Shop receipt<span>Fictional</span></header><h1>Order summary</h1><article>
${row('Total', '$74.40')}${row('Discount', '$12.00')}${row('Subtotal', '$80.00')}${row('Tax', '$6.40')}</article>`,
  ],
}
for (const key of Object.keys(layouts))
  if (existsSync(resolve(out, key + '.png'))) throw Error('Choose an unused render directory.')
const b = await chromium.launch()
try {
  for (const [key, [width, height, style, html]] of Object.entries(layouts)) {
    const page = await b.newPage({ viewport: { width, height }, offline: true })
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><style>' + base + style + '</style>' + html,
    )
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: resolve(out, key + '.png') })
    await page.close()
  }
} finally {
  await b.close()
}
