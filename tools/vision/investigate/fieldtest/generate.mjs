// Standalone synthetic evaluation set. Nothing in the generator imports the app.
import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
const hash = (data) => createHash('sha256').update(data).digest('hex')
const dir = resolve(process.argv[2] || '.tmp/fieldtest/render')
mkdirSync(resolve(dir, 'images'), { recursive: true })
const save = (name, data) => writeFileSync(resolve(dir, name), data, { flag: 'wx' })
const layouts = [
  ['ledger', 538],
  ['slip', 382],
  ['panel', 645],
  ['inbox', 447],
  ['terminal', 540],
  ['banner', 390],
  ['photo', 468],
  ['strip', 360],
  ['tiles', 596],
  ['fold', 438],
  ['summary', 665],
  ['haze', 408],
]
const brands = [
  'Hearth',
  'Clover',
  'Lantern',
  'Acorn',
  'Pebble',
  'Finch',
  'Atlas',
  'Larch',
  'Reed',
  'Brook',
  'Mint',
  'Birch',
]
const cases = [],
  sampleIds = []
const sampleKinds = [0, 1, 2, 0, 1, 2, 1, 2, 1, 0, 2, 0]
const sampleStatuses = [
  'match',
  'different',
  'unknown',
  'different',
  'unknown',
  'match',
  'match',
  'different',
  'unknown',
  'different',
  'unknown',
  'match',
]
const pick = (a, i) => a[i % a.length]
const dollars = (n) =>
  (n < 0 ? '-' : '') +
  '$' +
  Math.floor(Math.abs(n) / 100).toLocaleString('en-US') +
  '.' +
  String(Math.abs(n) % 100).padStart(2, '0')
const ids = {}
for (const [style, [layout, width]] of layouts.entries()) {
  for (let k = 0; k < 3; k++) {
    const kind = ['receipt', 'transfer', 'trade'][k]
    const title = brands[style] + [' Market', ' Payments', ' Portfolio'][k]
    const statuses = [
      'match',
      'different',
      style % 2 === 0 ? 'unknown' : style % 4 === 1 ? 'match' : 'different',
    ]
    for (let j = 0; j < 3; j++) {
      const index = style * 9 + 3 * j + k
      const id = String(index + 1).padStart(3, '0')
      const target = pick(statuses, j + k + style)
      const mismatch = target === 'different'
      const ambiguous = target === 'unknown'
      const issue = ambiguous ? pick(['masked', 'partial', 'mixed'], style / 2 + k) : null
      const rows = []
      const add = (key, label, value) => rows.push([key, label, value])
      const v = style + 2 * j
      const err = mismatch ? pick([1, -29, 200, -1, 150, -250], style + j) : 0
      let checks = [target]
      if (k === 0) {
        const base = 1783 + index * 93
        const tax = Math.round((base * (5 + (style % 5))) / 100)
        const extra = pick(
          [
            ['tip', 'Gratuity', 275],
            ['shipping', 'Delivery fee', 499],
            ['handling', 'Handling', 99],
            ['surcharge', 'Surcharge', 155],
          ],
          v,
        )
        const discount = (j + 1) * 125
        add('subtotal', pick(['Subtotal', 'Items total', 'Sub-total'], v), dollars(base))
        add('tax', pick(['Sales tax', 'Tax', 'VAT'], style + j), dollars(tax))
        add(...extra.slice(0, 2), dollars(extra[2]))
        if (v % 3 !== 1) add('discount', pick(['Discount', 'Coupon'], style), dollars(-discount))
        add(
          'total',
          pick(['Grand total', 'Amount due', 'Total paid'], style + j),
          dollars(base + tax + extra[2] - (v % 3 !== 1 ? discount : 0) + err),
        )
      } else if (k === 1) {
        const base = 4228 + index * 1691
        const fee = pick([109, 50, 290, 175, 0, 395], v)
        const tax = Math.round(fee * 0.18)
        add(
          'amount',
          pick(['Amount sent', 'Transfer amount', 'Principal', 'You sent'], v),
          dollars(base),
        )
        add(
          'fee',
          pick(['Fee', 'Bank fee', 'Service fee', 'Transfer fee'], style + j),
          dollars(fee),
        )
        if (tax !== 0) add('tax', pick(['Tax on fee', 'GST', 'Tax'], style + j), dollars(tax))
        add(
          'total',
          pick(['Total debit', 'Total debited', 'Total charged'], v),
          dollars(base + fee + tax + err),
        )
      } else {
        const entry = pick([2500, 5000, 10000, 12500, 20000], v)
        const pct = pick([8, -7, 6, -4, 12, 3, -2], style + j)
        const qty = pick([4, 8, 10, 5], style + j)
        const fee = v % 2 ? 0 : qty
        const profit = (entry * pct * qty) / 100 - fee
        const changeProfit = mismatch && (style + j) % 2 === 0
        const changeReturn = mismatch && !changeProfit
        add('entry', pick(['Entry price', 'Buy price', 'Open price'], v), dollars(entry))
        add(
          'exit',
          pick(['Exit price', 'Sell price', 'Close price'], v),
          dollars(entry + (entry * pct) / 100),
        )
        add('quantity', pick(['Shares', 'Quantity', 'Units'], style + j), String(qty))
        if (fee) add('fee', 'Trading fee', dollars(fee))
        add('profit', 'Net profit', dollars(profit + (changeProfit ? err : 0)))
        add(
          'return',
          pick(['Return', 'ROI'], style + j),
          ((profit * 100) / (entry * qty) + (changeReturn ? 1 : 0)).toFixed(2) + '%',
        )
        checks = ambiguous
          ? ['unknown', 'unknown']
          : [changeProfit ? 'different' : 'match', changeReturn ? 'different' : 'match']
      }
      // Remove a required amount. For trades an obscured exit invalidates both checks.
      const pivot = k === 2 ? 1 : style < 6 ? rows.length - 1 : 0
      let fragment = null
      if (issue === 'mixed') rows[pivot][2] = rows[pivot][2].replace('$', 'EUR ')
      if (issue === 'partial' || issue === 'masked') {
        if (issue === 'partial') fragment = rows[pivot][2].split('.')[0] + '.'
        rows[pivot][2] = null
      }
      if ([3, 5, 10].includes(style)) rows.unshift(rows.pop())
      const caseData = { id, kind, title, layout, width, issue, fragment, rows, checks }
      cases.push(caseData)
      ids[style + '-' + k + '-' + target] = id
    }
  }
  sampleIds.push(ids[style + '-' + sampleKinds[style] + '-' + sampleStatuses[style]])
}
if (!sampleIds.every(Boolean)) throw Error(JSON.stringify(sampleIds))
const labels = JSON.stringify(cases, null, 2) + '\n'
const font = (name) =>
  readFileSync(
    'node_modules/@fontsource-variable/' + name + '/files/' + name + '-latin-wght-normal.woff2',
  ).toString('base64')
const css = `
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font('inter')});font-weight:100 900}
@font-face{font-family:Manrope;src:url(data:font/woff2;base64,${font('manrope')});font-weight:100 900}
*{box-sizing:border-box}
body{margin:0;color:#122430;font:470 19px/1.35 Inter;background:#f7f5f1;font-variant-numeric:tabular-nums}
article{padding:23px 26px}
header,p,footer{display:flex;justify-content:space-between;align-items:center;gap:6px;margin:0}
header,footer{font:670 13px/1.4 Manrope;text-transform:uppercase;letter-spacing:.04em}
h1{font-size:1.46em;letter-spacing:-.035em;margin:10px 0 17px}
p{border-bottom:1px solid #9995;padding:12px 0}
b{font-weight:650;white-space:nowrap}
footer{margin-top:18px;font-size:12px}
i{display:block;width:5em;height:1.17em;border-radius:3px;background:#7c8190}
em{font-style:normal;padding-right:5px;border-right:8px solid #aeb7c5}
.ledger article{border-left:12px solid #1d5148}
.ledger p:nth-child(odd){background:#e3ede5}
.ledger p{padding:13px 16px}
.slip{background:#fff;color:#251d1a;font:500 18px/1.4 Manrope}
.slip h1{text-align:center;border-bottom:2px dashed #806d58;padding-bottom:13px}
.slip p{border:0;padding:8px 0}
.slip p:last-child{border-top:3px double #806d58}
.panel{background:#264664;padding:19px}
.panel article{background:#fdfdfd;border-radius:8px;display:grid;grid-template-columns:31% auto}
.panel header,.panel footer{grid-column:span 2}
.panel h1{font-size:23px;max-width:120px}
.panel main{border-left:1px solid #c3cdda;padding-left:20px}
.inbox{font:500 17px/1.48 Manrope;background:#eef3fc;padding:12px}
.inbox article{background:white;border-radius:20px}
.inbox p:first-child,.banner p:first-child{font-size:1.12em;color:#2158ab;font-weight:bold}
.terminal{background:#111825;color:#edeffa}
.terminal b{color:#94f0d2}
.terminal p{border-bottom:1px dashed #597984}
.terminal header{color:#b9d0fe}
.banner{background:white;color:#253653;font-size:17px}
.banner h1{margin:14px -26px 0;padding:20px 26px;background:#40367d;color:white}
.banner p:first-child{background:#ebe8fe;margin:0 -26px;padding:15px 26px}
.photo{padding:36px 27px;background:#dfd9ce}
.photo article{background:#fffef6;transform:rotate(3deg);box-shadow:4px 8px 13px #250c0533;font:500 17px/1.4 Manrope}
.strip{font-size:14px;background:#fafbff}
.strip article{padding:13px 16px}
.strip p{padding:6px 4px}
.strip header,.strip footer{font-size:10px}
.tiles{padding:10px;background:#efe6d8}
.tiles main{display:grid;grid-template-columns:1fr 1fr;gap:11px}
.tiles p{display:grid;gap:4px;padding:10px 15px;background:white;font-size:16px;border-radius:8px}
.tiles b{font-size:23px}
.fold{background:linear-gradient(96deg,#fffbea,#e5dece 34%,#fff 37%,#fffdf3);font:500 18px/1.4 Manrope}
.fold p{border-bottom:1px dotted #a78e62}
.summary{background:white}
.summary main{display:grid;grid-template-columns:40% auto;column-gap:18px}
.summary p:first-child{grid-row:span 6;display:block;background:#f0e9fd;padding:20px;border-radius:14px}
.summary p:first-child b{display:block;font-size:26px;margin-top:12px}
.haze{background:#edf0ef;color:#565f68;filter:blur(1.1px);font-size:17px}
`
const browser = await chromium.launch()
const manifest = { labelsSha256: hash(labels), browser: browser.version(), sampleIds, images: {} }
try {
  const page = await browser.newPage({ offline: true, deviceScaleFactor: 1 })
  await page.setContent('<!doctype html><meta charset=utf-8><style>' + css + '</style>')
  for (const { id, width, layout, title, kind, rows, fragment } of cases) {
    const markup = rows
      .map(
        ([, label, value]) =>
          '<p><span>' +
          label +
          '</span><b>' +
          (value ?? (fragment ? '<em>' + fragment + '</em>' : '<i></i>')) +
          '</b></p>',
      )
      .join('')
    const html =
      '<article><header>' +
      (['receipt', 'transfer'].includes(kind) ? kind : 'Closed trade') +
      '<span>Fictional example</span></header><h1>' +
      title +
      '</h1><main>' +
      markup +
      '</main><footer>Activity details<span>Demo only</span></footer></article>'
    await page.setViewportSize({ width, height: 900 })
    const height = await page.evaluate(
      async ({ layout, html }) => {
        document.body.className = layout
        document.body.innerHTML = html
        if (!document.body.offsetHeight) throw Error('Blank layout')
        await document.fonts.ready
        if (document.documentElement.scrollWidth > innerWidth || document.body.offsetHeight > 900)
          throw Error('Overflow')
        return Math.ceil(document.body.getBoundingClientRect().height)
      },
      { layout, html },
    )
    const bytes = await page.screenshot({ clip: { x: 0, y: 0, width, height } })
    save('images/' + id + '.png', bytes)
    manifest.images[id] = { width, height, sha256: hash(bytes) }
  }
  save('cases.json', labels)
  manifest.renderedUtc = new Date().toISOString()
  save('manifest.json', JSON.stringify(manifest, null, 2) + '\n')
  console.log('Frozen', cases.length, manifest.labelsSha256, manifest.renderedUtc, sampleIds)
} finally {
  await browser.close()
}
