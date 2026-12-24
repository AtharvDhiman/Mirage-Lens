// Recreate fictional study cards in a new folder. QR generation uses the
// qrcode-terminal renderer bundled with npm 11.6.2. No online QR service.
import { chromium } from 'playwright'
import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const base =
  process.argv[2] ||
  join(dirname(process.execPath), 'node_modules/npm/node_modules/qrcode-terminal/vendor/QRCode')
const QRCode = require(base)
const level = require(join(base, 'QRErrorCorrectLevel')).M
const code = new QRCode(-1, level)
code.addData('https://atharvdhiman.github.io/Mirage-Lens/#/refund/study')
code.make()
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync('.tmp/voluntary-pilot-')
console.log(dir)
const browser = await chromium.launch()
try {
  const p = await browser.newPage({ viewport: { width: 900, height: 600 } })
  const qr = await p.evaluate((modules) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = (modules.length + 8) * 8
    const g = canvas.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = '#000'
    modules.forEach((row, y) =>
      row.forEach((dot, x) => {
        if (dot) g.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8)
      }),
    )
    return canvas.toDataURL().split(',')[1]
  }, code.modules)
  writeFileSync(join(dir, 'study.png'), Buffer.from(qr, 'base64'), { flag: 'wx' })
  const packets = [
    ['HP-834', 'RF-764', 'JK-462', '82241234', '73261234', '490.00', 'Credited'],
    ['KB-435', 'RF-728', 'NM-468', '34827654', '34827654', '610.00', 'Pending'],
    ['DK-457', 'RF-693', 'NP-926', '58642735', '58642735', '720.00', 'Credited'],
  ]
  for (const [i, [order, refund, post, source, recipient, value, status]] of packets.entries()) {
    for (const bank of [false, true]) {
      const lines = [
        bank ? 'Statement entry' : 'Refund confirmation',
        'Order ID: ' + order,
        'Refund ID: ' + refund,
      ]
      if (bank) lines.push('Posting ID: ' + post)
      lines.push(
        'Destination: Bank Account ' + (bank ? recipient : source),
        'Amount: INR ' + value,
        'Status: ' + (bank ? status : 'Approved'),
      )
      await p.setContent(
        '<style>body{margin:0;font:34px/1.85 Arial;color:#101325}main{width:840px;padding:22px 30px;background:#fff;border-top:12px solid ' +
          (bank ? '#3b738f' : '#a15b36') +
          '}div:first-child{font-weight:bold;color:#142539}</style><main>' +
          lines.map((line) => '<div>' + line + '</div>').join('') +
          '</main>',
      )
      await p.locator('main').screenshot({ path: join(dir, i + 1 + (bank ? 'b' : 'a') + '.png') })
    }
  }
} finally {
  await browser.close()
}
