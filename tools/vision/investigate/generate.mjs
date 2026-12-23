// Fictional screenshots for four investigations and one comparison. Render from local fonts, without outside assets.
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const here = new URL('./', import.meta.url)
function font(name) {
  const path =
    '../../../node_modules/@fontsource-variable/' +
    name +
    '/files/' +
    name +
    '-latin-wght-normal.woff2'
  const data = readFileSync(new URL(path, here)).toString('base64')
  return (
    '@font-face{font-family:' +
    name +
    ';src:url(data:font/woff2;base64,' +
    data +
    ') format("woff2");font-weight:100 900}'
  )
}
const shared = `
  ${font('inter')}
  ${font('manrope')}
  *{box-sizing:border-box}
  body,h1,p{margin:0}
  body{height:100vh;overflow:hidden;font:480 28px/1.25 inter,sans-serif;font-variant-numeric:tabular-nums}
  header,section,footer{display:flex;align-items:center;justify-content:space-between}
  h1{font:750 44px/1.12 manrope;letter-spacing:-1.7px}
  b{font-weight:615}
  header{font-weight:650;font-size:18px;letter-spacing:1.7px;text-transform:uppercase}
  svg{display:block}
`
const line = (k, v) => '<section><span>' + k + '</span><b>' + v + '</b></section>'
const examples = {
  receipt: [
    756,
    620,
    `
    body{padding:0 52px;background:#fcf6e9;color:#35261a;border-top:11px solid #ac4e27}
    header{height:84px;color:#95401e}
    h1{display:flex;align-items:center;gap:16px;font-size:47px;letter-spacing:-1.9px;
       padding:10px 0 33px;border-bottom:2px solid #6f5542}
    section{height:86px;border-bottom:1px solid #d1beaa;font-size:30px}
    section:nth-last-child(2){border:0}
    section:last-child{height:117px;border-top:2px dashed #9a826d;font-size:42px;font-weight:660}
    section:last-child b{color:#913811}
  `,
    `
    <header><span>Store receipt</span><span>Fictional example</span></header>
    <h1><svg width="49" height="55" viewBox="0 0 49 55" fill="#a84720">
      <path d="M22 41Q2 39 1 19Q21 20 22 41M27 41Q47 39 48 19Q28 20 27 41M24 28Q11 15 24 0Q38 15 24 28"/>
      <path d="M6 46H43V51H6Z"/></svg>Clay &amp; Pine</h1>
    ${line('Subtotal', '$128.00')}${line('Tax', '$9.60')}${line('Discount', '$8.00')}
    ${line('Total', '$135.60')}
  `,
  ],
  transfer: [
    792,
    614,
    `
    body{background:#edf4f6;color:#143948;padding:0 46px}
    header{height:77px;color:#385867}
    article{background:white;border:1px solid #ccdde4;border-radius:30px;padding:0 40px;
            box-shadow:0 13px 26px #25596a0d}
    h1{display:flex;align-items:center;justify-content:center;gap:19px;letter-spacing:-1.35px;
       height:152px;font-size:42px;border-bottom:1px solid #cddde3}
    section{height:87px;font-size:29px;color:#385464}
    section b{font-size:31px;color:#0e2c39}
    section:last-child{background:#dff4ec;color:#0b5849;margin:14px -18px 23px;
                       padding:0 18px;height:100px;border-radius:15px;font-weight:650}
    section:last-child b{font-size:37px;color:inherit}
  `,
    `
    <header>Payment details<span>Fictional example</span></header>
    <article>
    <h1><svg width="57" height="57" viewBox="0 0 60 60"><circle cx="30" cy="30" r="29" fill="#11745f"/>
      <path d="M17 30l9 9 17-19" stroke="#fff" stroke-width="5" stroke-linecap="round"
        stroke-linejoin="round" fill="none"/></svg>Transfer complete</h1>
    ${line('Amount', '$250.00')}${line('Fee', '$1.25')}${line('Total debited', '$251.25')}
    </article>
  `,
  ],
  trade: [
    808,
    676,
    `
    body{background:#111926;color:#f1f6ff;padding:0 48px}
    header{height:79px;color:#b2c2da}
    h1{font-size:46px;margin-bottom:25px;display:flex;align-items:center;justify-content:space-between}
    section{font-size:28px;height:77px;border-top:1px solid #354050;color:#d7e0f2}
    section b{font-size:30px;color:white}
    section:first-of-type b{letter-spacing:1.7px;font-size:26px;color:#f7c590}
    section:nth-last-child(-n+2) b{color:#90f1cd;font-weight:625}
    section:nth-last-child(2){border-top:2px solid #74839a}
  `,
    `
    <header>Trade summary<span>Fictional example</span></header>
    <h1>Position closed<svg width="152" height="48" viewBox="0 0 152 48" fill="none">
      <path d="M0 42 L24 30 L40 36 L76 12 L99 22 L143 7 L143 48 L0 48Z" fill="#1b3440"/>
      <path d="M0 42 L24 30 L40 36 L76 12 L99 22 L143 7" stroke="#83dbbd" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="143" cy="7" r="5" fill="#99f1d4"/></svg></h1>
    ${line('Side', 'LONG')}${line('Entry price', '$125.00')}${line('Exit price', '$140.00')}
    ${line('Quantity', '8')}${line('Profit', '+$120.00')}${line('Return', '+18.00%')}
  `,
  ],
  statement: [
    816,
    508,
    `
    body{background:#f1f4f9;color:#222c47;padding:0 48px;border-top:9px solid #3a5794}
    header{height:82px;color:#365391}
    h1{font-size:40px;letter-spacing:-1px;padding:14px 0 30px;border-bottom:2px solid #6581b3}
    section{height:92px;font-size:31px}
    section:last-child{height:115px;border-top:2px dashed #8093bb;font-size:37px;color:#234383}
    `,
    `
    <header>Bank statement<span>Fictional example</span></header>
    <h1>Transfer details</h1>
    ${line('Amount', '$250.00')}${line('Fee', '$3.25')}${line('Total debited', '$253.25')}
    `,
  ],
  cropped: [
    636,
    482,
    `
    body{background:#f6f8f1;color:#1f332d;padding:0 42px;border-left:9px solid #477467}
    header{color:#31594b;height:87px;border-bottom:2px dashed #6d827a;font-size:18px}
    section{height:80px;font-size:28px}
    section:last-child{border-top:2px solid #334e44;font-size:38px;font-weight:610;height:112px}
    section:last-child b{position:absolute;left:603px;white-space:nowrap}
  `,
    `
    <header>Store receipt<span>Fictional example</span></header>
    ${line('Subtotal', '$53.00')}${line('Tax', '$4.24')}${line('Discount', '$3.00')}
    ${line('Total', '$54.24')}
  `,
  ],
}

const output = resolve(process.argv[2] ?? '.tmp/investigate-render')
mkdirSync(output, { recursive: true })
if (Object.keys(examples).some((name) => existsSync(resolve(output, name + '.png')))) {
  throw new Error('Choose a fresh output directory to preserve earlier images.')
}

const browser = await chromium.launch()
try {
  for (const [name, [width, height, css, html]] of Object.entries(examples)) {
    const page = await browser.newPage({ viewport: { width, height }, offline: true })
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><style>' + shared + css + '</style>' + html,
    )
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: resolve(output, name + '.png') })
    await page.close()
  }
} finally {
  await browser.close()
}
