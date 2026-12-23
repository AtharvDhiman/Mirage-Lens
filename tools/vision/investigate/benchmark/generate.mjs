import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'

const hash = (data) => createHash('sha256').update(data).digest('hex')
const specs = readFileSync(new URL('cases.json', import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const cases = JSON.parse(specs)
const directory = resolve(process.argv[2] || '.tmp/benchmark/render')
mkdirSync(resolve(directory, 'images'), { recursive: true })
const font = readFileSync(
  'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
).toString('base64')
const style = `
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format('woff2');font-weight:100 900}
*{box-sizing:border-box}
body{margin:0;color:#20373b;font:440 20px/1.3 Inter;background:#fdfaf2;font-variant-numeric:tabular-nums}
article{padding:21px 27px}
header,section{display:flex;align-items:center;justify-content:space-between}
header{font-size:.7em;letter-spacing:.1em;text-transform:uppercase;font-weight:620;color:#22726a}
h1{margin:13px 0 18px;font-size:1.35em;letter-spacing:-.04em;font-weight:660}
section{border-top:1px solid #89999066;min-height:47px}
b{font-weight:570}
s{height:1em;width:4em;background:repeating-linear-gradient(45deg,#859398 3px,#859398 6px,#a6b3ba 6px,#a6b3ba 9px);border-radius:4px}
section:last-child{font-weight:650;border-color:currentColor;padding-top:5px}
.mobile{background:#e4f2ee;font-size:17px}
.mobile article{margin:14px;background:white;border-radius:19px;padding:25px 19px}
.mobile section{min-height:52px}
.paper{font-size:19px;background:#fffaf0;color:#392a1e}
.paper header{color:#975231}
.paper section{border-top:1px dashed #c2b198}
.night{background:#1c2431;color:#e0f1fd}
.night header,.night h1{color:#9cdbc0}
.grid{background:#e9eefb;color:#202952}
.grid header{color:#363782}
.grid main{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.grid section{display:grid;gap:5px;font-size:17px;background:white;border:0;border-radius:15px;padding:13px 17px}
.grid b{font-size:23px}
.tilt{background:#dcd7cf;padding:25px 23px}
.tilt article{background:#fffdf5;transform:rotate(-3deg);box-shadow:0 6px 8px #47371f20}
.compact{background:#f1f4fa;color:#727c89;font-size:13px}
.compact article{padding:14px 16px}
.compact section{min-height:30px}
.blur{filter:blur(1.25px);background:#f7f7f7;color:#373842}
.wide{background:#edf2ff;font-size:18px}
.wide section{min-height:42px}
.wide header{color:#244873}
`
const widths = {
  mobile: 348,
  paper: 438,
  night: 492,
  grid: 510,
  tilt: 506,
  compact: 306,
  blur: 470,
  wide: 690,
}
const browser = await chromium.launch()
const manifest = { labelsSha256: hash(specs), browser: browser.version(), images: {} }
try {
  const page = await browser.newPage({ offline: true, deviceScaleFactor: 1 })
  for (const { id, style: variant, kind, title, rows } of cases) {
    const width = widths[variant]
    const body = rows
      .map(
        ([, k, v]) =>
          '<section><span>' +
          k +
          '</span>' +
          (v === null ? '<s></s>' : '<b>' + v + '</b>') +
          '</section>',
      )
      .join('')
    await page.setViewportSize({ width, height: 900 })
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><style>' +
        style +
        '</style><body class="' +
        variant +
        '"><article><header>' +
        kind +
        '<span>Fictional</span></header><h1>' +
        title +
        '</h1><main>' +
        body +
        '</main></article></body>',
    )
    await page.evaluate(() => document.fonts.ready)
    const height = await page.evaluate(
      () =>
        Math.ceil(document.querySelector('body').getBoundingClientRect().height) +
        (document.body.className === 'mobile' ? 28 : 0),
    )
    const bytes = await page.screenshot({ clip: { x: 0, y: 0, width, height } })
    writeFileSync(resolve(directory, 'images', id + '.png'), bytes, { flag: 'wx' })
    manifest.images[id] = { width, height, sha256: hash(bytes) }
  }
  manifest.renderedUtc = new Date().toISOString()
  writeFileSync(resolve(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', {
    flag: 'wx',
  })
  console.log('Frozen', cases.length, 'cases', manifest.labelsSha256, manifest.renderedUtc)
} finally {
  await browser.close()
}
