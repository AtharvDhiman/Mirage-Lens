// Test-only authoring library. Do not import from the browser or capture process.
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const sha = (value) => createHash('sha256').update(value).digest('hex')
const json = (data) => JSON.stringify(data, null, 2) + '\n'
const sourceSha = (file) =>
  sha(readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n'))
const styles = ['inter', 'manrope', 'exo-2']
  .map((face) => {
    const file =
      '../../../../../node_modules/@fontsource-variable/' +
      face +
      '/files/' +
      face +
      '-latin-wght-normal.woff2'
    const bytes = readFileSync(new URL(file, import.meta.url)).toString('base64')
    return (
      '@font-face{font-family:"' +
      face +
      '";src:url(data:font/woff2;base64,' +
      bytes +
      ');font-weight:100 900;}'
    )
  })
  .join('\n')
export const money = (paise) =>
  'INR ' +
  (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const line = (label, value, classes = '') =>
  '<p class="' + classes + '"><span>' + label + ': </span><b>' + value + '</b></p>'
export function sheet(seed, split) {
  const docs = [],
    cases = [],
    pairs = []
  function add({ records, body, css, width, family, jpeg, scale = 1 }) {
    const number =
      (Number.parseInt(sha(seed + '-' + docs.length).slice(0, 10), 16) % 900000) + 100000
    const file = split + '/' + number + '.png'
    assert(!docs.some((d) => d.file === file))
    docs.push({ file, records, body, css, width, family, jpeg, scale })
    return file
  }
  function packet(files, state, approved, credited, links, reason, challenge = false) {
    const id = String(cases.length + 1).padStart(2, '0')
    const family = docs.find((d) => d.file === files.at(-1)).family
    const gap = state === 'review' ? null : approved - credited
    assert(state === 'review' || state === (gap === 0 ? 'exact' : gap > 0 ? 'gap' : 'excess'), id)
    const rows = files.flatMap((f) => docs.find((d) => d.file === f).records)
    assert(
      rows.some((r) => r.status === 'approved' && r.amount === approved),
      id,
    )
    assert.equal(new Set(links).size, links.length)
    const total = links.reduce((sum, posting) => {
      const credit = rows.find((r) => r.posting === posting && r.status === 'posted')
      assert(credit && credit.amount > 0, id + ' ' + posting)
      assert(
        !rows.some(
          (r) => r.reverses === posting && r.status === 'reversed' && r.amount === credit.amount,
        ),
      )
      return sum + credit.amount
    }, 0)
    assert.equal(total, credited, id)
    cases.push({
      id,
      family,
      files,
      challenge,
      expected: { state, approved, credited, gap, links, reason },
    })
    return id
  }
  function pair(field, ...ids) {
    pairs.push({ field, cases: ids })
  }
  return { docs, cases, pairs, add, packet, pair, seed, split }
}

const base =
  '*{box-sizing:border-box} body,p,h1,h2,table{margin:0}body{font-variant-numeric:tabular-nums} p,b,td,th{white-space:nowrap} table{width:100%;border-collapse:collapse} td,th{text-align:right} td:first-child,th:first-child{text-align:left} b{font-weight:610}header{display:flex;justify-content:space-between;align-items:center}header small{text-transform:uppercase;letter-spacing:2px;font-size:17px;}'
export async function render(root, models, entry) {
  const browser = await chromium.launch()
  try {
    for (const { docs, cases, pairs, seed, split } of models) {
      const dir = join(root, split)
      mkdirSync(dir)
      const out = split === 'dev' ? dir : root
      const write = (name, data) => writeFileSync(join(out, name), json(data), { flag: 'wx' })
      const images = {},
        records = {}
      for (const { file, records: rows, body, css, width, jpeg, scale } of docs) {
        const page = await browser.newPage({
          viewport: { width, height: 1480 },
          deviceScaleFactor: scale,
          offline: true,
        })
        try {
          await page.setContent(
            '<!doctype html><meta charset="UTF-8"><style>' +
              styles +
              base +
              css +
              '</style><body>' +
              body +
              '</body>',
          )
          await page.evaluate(() => document.fonts.ready)
          const problem = await page.evaluate(() =>
            Array.from(document.querySelectorAll('body, p, b, table, td, header, h1, main'))
              .filter(
                (el) =>
                  el.scrollWidth > el.clientWidth + 1 ||
                  el.getBoundingClientRect().right > innerWidth + 1,
              )
              .map((el) => el.tagName + ' ' + el.className),
          )
          assert.deepEqual(problem, [], file)
          let bytes = await page
            .locator('body')
            .screenshot(jpeg ? { type: 'jpeg', quality: jpeg } : { type: 'png' })
          // Preserve JPEG compression artifacts inside the same lossless PNG container for every study input.
          if (jpeg)
            bytes = Buffer.from(
              await page.evaluate(
                async (src) => {
                  const im = new Image()
                  im.src = src
                  await im.decode()
                  const canvas = document.createElement('canvas')
                  canvas.width = im.naturalWidth
                  canvas.height = im.naturalHeight
                  canvas.getContext('2d').drawImage(im, 0, 0)
                  return canvas.toDataURL('image/png').split(',')[1]
                },
                'data:image/jpeg;base64,' + bytes.toString('base64'),
              ),
              'base64',
            )
          assert(bytes.length > 0 && bytes.length < 4194304)
          const dims = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
          assert(dims[0] * dims[1] <= 8000000)
          writeFileSync(join(root, file), bytes, { flag: 'wx' })
          images[file] = {
            width: dims[0],
            height: dims[1],
            sha256: sha(bytes),
            scale,
            ...(jpeg ? { jpegQuality: jpeg } : {}),
          }
          records[file] = rows
        } finally {
          await page.close()
        }
      }
      const index = {
        images: Object.keys(images).map((file) => ({ file, sha256: images[file].sha256 })),
      }
      assert.equal(index.images.length, new Set(index.images.map((i) => i.sha256)).size)
      const groups = cases.map(({ id, files }) => ({ id, files }))
      const schedule = {
        sampleIds: ['01', '02', '03'],
        gpuIds: ['01', '02', '03'],
        timingIds: ['01', '02', '03', '04', '05', '06'],
      }
      const uses = groups.flatMap((g) => g.files)
      assert.equal(new Set(uses).size, docs.length)
      const manifest = {
        schema: 'mirage-refund-evaluation-v4',
        round: 4,
        split,
        seed,
        rights:
          'Original fictional records. Inter, Manrope and Exo 2 Latin typefaces from Fontsource, SIL Open Font License. No external site content or personal information.',
        renderer: {
          name: 'Playwright Chromium',
          version: browser.version(),
          system: process.platform,
          node: process.version,
        },
        renderedUtc: new Date().toISOString(),
        generators: Object.fromEntries(['fixture-kit.mjs', entry].map((f) => [f, sourceSha(f)])),
        indexSha256: sha(json(index)),
        groupsSha256: sha(json(groups)),
        scheduleSha256: sha(json(schedule)),
        ...schedule,
        mixedIds: cases.filter((c) => !c.challenge).map((c) => c.id),
        challengeIds: cases.filter((c) => c.challenge).map((c) => c.id),
        units:
          'INR paise. A positive gap means not all approved money is accounted for. A negative gap means excess. Review withholds the gap.',
        scoring:
          'One decision and signed gap per packet. Review counts only if expected and the gap is withheld. Strict scoring also requires approved amount, credited subtotal, and the set of distinct eligible posting IDs net of full reversals. A readable case held for review is a miss. Include timeouts and failures in denominators. Count first-pass output only. Keep corrections separate.',
        pages: {
          unique: docs.length,
          uses: uses.length,
          shared: Object.fromEntries(
            Object.keys(images)
              .filter((f) => uses.filter((n) => n === f).length > 1)
              .map((f) => [f, groups.filter((g) => g.files.includes(f)).map((g) => g.id)]),
          ),
        },
        pairs,
        images,
        records,
        cases,
      }
      write('index.json', index)
      write('groups.json', groups)
      write('schedule.json', schedule)
      write('manifest.json', manifest)
      console.log(
        split,
        cases.length,
        'cases on',
        docs.length,
        'screens,',
        uses.length,
        'appearances',
      )
    }
  } finally {
    await browser.close()
  }
}
