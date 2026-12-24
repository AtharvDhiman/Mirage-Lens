// Fictional only. Render outside the app. No labels enter capture or production.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, sheet, line, money, sha } from './fixture-kit.mjs'
const families = [
  [
    'Daybreak Paper',
    'ledger slip',
    '#9a4226',
    'inter',
    'header{border-bottom:3px double;padding:0 0 18px}p:last-child{font-size:34px}',
  ],
  [
    'Pine Print',
    'bank bulletin',
    '#134e52',
    'manrope',
    'header{padding:14px;background:#e4f2ed}main{border-left:4px solid #9cc4bc;padding-left:22px}',
  ],
  [
    'Green Thread',
    'refund docket',
    '#77366c',
    'inter',
    'header{letter-spacing:1.4px}p{border-bottom:1px dotted #baabc1}',
  ],
  [
    'Lark Studio',
    'UPI email',
    '#323684',
    'exo-2',
    'header{color:white;background:#283962;padding:13px 20px}p{padding:3px 0}',
  ],
  [
    'Harbour Tools',
    'account journal',
    '#3e3346',
    'inter',
    'main{padding:12px 20px;background:#f3f0f8}header{font-size:28px}',
  ],
  [
    'Ash & Oak',
    'bilingual alert',
    '#935328',
    'manrope',
    'header{padding-bottom:16px;border-bottom:4px solid}p:first-child{padding-top:12px}',
  ],
  [
    'Reed Coffee',
    'narrow ticket',
    '#305a34',
    'inter',
    'header{padding:7px 0;border-top:2px dashed;border-bottom:2px dashed}p{padding:5px 0}',
  ],
  [
    'Cloud Lane',
    'compressed copy',
    '#5e3150',
    'inter',
    'header{font-size:23px;background:#f8ecf5;padding:15px}main{padding:0 6px}',
  ],
]
function design(dev) {
  const data = sheet(dev ? 'gauze-51' : 'quartz-427-new', dev ? 'dev' : 'eval')
  const { add, packet } = data
  const kinds = dev
    ? [['same', 'upi', 'dim-credit', 'dim-pending', 'partial', 'wrong', 'excess', 'clipped']]
    : [
        ['partial', 'same', 'wrong', 'pending', 'excess'],
        ['dim-credit', 'dim-pending', 'same', 'account', 'same-tail'],
        ['account', 'no-id', 'dim-credit', 'reversal', 'debit'],
        ['upi', 'provider', 'partial', 'dim-pending', 'other-upi'],
        ['table', 'table-pair', 'two', 'pending', 'masked'],
        ['same', 'excess', 'clipped', 'dim-credit', 'partial'],
        ['debit', 'reversal', 'dim-pending', 'other-account', 'pending'],
        ['same', 'partial', 'dim-credit', 'other-order', 'clipped'],
      ]
  for (const [familyIndex, entries] of kinds.entries()) {
    const [title, family, ink, font, extra] = dev
      ? ['Training Market', 'trial sheet', '#292c54', 'inter', 'header{border-bottom:2px solid}']
      : families[familyIndex]
    for (const [slot, kind] of entries.entries()) {
      const key = familyIndex * 5 + slot,
        serial = (dev ? 610 : 312) + key * 7
      const ids = {
        order: 'PL-' + (serial + 200),
        group: 'FD-' + (serial + 124),
        destination: 'bank',
      }
      const ref = 'NZ-' + (serial + 35)
      const amount = (354 + 17 * key) * 100 + (key % 4 === 2 ? 50 : 0)
      const vpa = ['upi', 'provider', 'other-upi'].includes(kind)
      const number = ['account', 'wrong', 'same-tail', 'masked', 'other-account'].includes(kind)
      const first = number
        ? 'Bank Account 00' + serial + '3812'
        : vpa
          ? 'UPI test.' + serial + '@mock'
          : 'Bank'
      const second =
        {
          wrong: 'Bank Account 000093335',
          'same-tail': 'Bank Account 002223812',
          masked: 'Bank Account ****3812',
          provider: 'UPI test.' + serial + '@other',
          'other-upi': 'UPI guest.' + serial + '@mock',
          'other-account': 'Bank Account 003319043',
        }[kind] ?? first
      const table = kind.startsWith('table')
      const dim = kind.startsWith('dim')
      const root =
        'body{padding:28px 38px;font:480 29px/1.55 ' +
        font +
        ';color:#222831;background:white}header{font-weight:670;color:' +
        ink +
        ';margin-bottom:18px;font-size:25px}p{padding:3px 0}th,td{font-size:24px;border-bottom:1px solid #cbc8c8;padding:10px 0}.pale b{background:#f1f6f8;color:' +
        ['#cadde5', '#c4dce1', '#c8dce5'][slot % 3] +
        ';padding:5px 9px;border-radius:6px}' +
        extra
      function page(rows, detail, address = second, override = {}) {
        const record = rows[0]
        const caption = familyIndex === 5 ? ' · विवरण' : ''
        return add({
          family,
          width: familyIndex === 6 ? 732 : table ? 975 : 820,
          css: root,
          body:
            '<header>' +
            title +
            caption +
            '<small>Fictional</small></header><main>' +
            line('Order ID', record.order) +
            line('Refund ID', record.group) +
            line('Destination', address) +
            detail +
            '</main>',
          records: rows,
          ...(familyIndex === 7 ? { jpeg: 74, scale: 0.91 } : {}),
          ...override,
        })
      }
      const approved = page(
        [{ ...ids, status: 'approved', amount }],
        line('Status', 'Approved') + line('Amount', money(amount)),
        first,
      )
      const value =
        kind === 'partial'
          ? amount - 7500
          : kind === 'excess'
            ? amount + 100
            : kind === 'two' || kind === 'table-pair'
              ? amount / 2
              : amount
      const state = kind.endsWith('pending') ? 'pending' : kind === 'debit' ? 'debit' : 'posted'
      const post = (posting, n) => ({ ...ids, posting, status: 'posted', amount: n })
      const credit = post(ref, value)
      const files = [approved]
      if (table) {
        const secondPost = 'BC-' + (serial + 66)
        const rows = [credit, { ...ids, status: 'debit', posting: 'ZX-' + serial, amount: value }]
        if (kind === 'table-pair') rows.push(post(secondPost, value))
        const t =
          '<table><tr><th>Posting ID</th><th>Credit</th><th>Debit</th><th>Balance</th></tr>' +
          rows
            .map(
              (r) =>
                '<tr><td>' +
                r.posting +
                '</td><td>' +
                (r.status === 'posted' ? money(value) : '-') +
                '</td><td>' +
                (r.status === 'debit' ? money(value) : '-') +
                '</td><td>' +
                money(value) +
                '</td></tr>',
            )
            .join('') +
          '</table>'
        files.push(page(rows, t))
        packet(
          files,
          'exact',
          amount,
          amount,
          rows.filter((r) => r.status === 'posted').map((r) => r.posting),
          'Only printed credits count. Equal debits and balances are excluded.',
          true,
        )
        continue
      }
      const item = { ...credit, status: state }
      if (kind === 'no-id') delete item.posting
      if (kind === 'clipped') item.amount = null
      if (kind === 'other-order') item.order = 'PK-' + serial
      const text = (r) =>
        line('Posting ID', r.posting ?? 'NZ-***') +
        (r.reverses ? line('Reverses', r.reverses) : '') +
        line(
          'Amount',
          r.amount == null
            ? 'INR ' +
                Math.floor(value / 100)
                  .toString()
                  .slice(0, -1) +
                '…'
            : money(r.amount),
        ) +
        line(
          'Status',
          { posted: 'Credited', pending: 'Pending', debit: 'Debited', reversed: 'Reversed' }[
            r.status
          ],
          dim ? 'pale' : '',
        )
      files.push(page([item], text(item)))
      const links = []
      if (kind === 'reversal') {
        const rev = { ...post('YR-' + serial, amount), reverses: ref, status: 'reversed' }
        files.push(page([rev], text(rev)))
      }
      if (kind === 'two') {
        const extra = post('BB-' + serial, amount - value)
        files.push(page([extra], text(extra)))
        links.push(extra.posting)
      }
      const hold = first !== second || ['no-id', 'clipped', 'other-order'].includes(kind)
      if (!hold && state === 'posted' && kind !== 'reversal') links.push(ref)
      const net = links.length === 2 ? amount : links.length ? value : 0
      const reason = hold
        ? 'Review required for ' +
          kind +
          '. Resolve the disputed evidence before counting the transfer.'
        : 'Printed ' + kind + ' evidence. Only completed unreversed postings count.'
      packet(
        files,
        hold ? 'review' : net === amount ? 'exact' : net > amount ? 'excess' : 'gap',
        amount,
        net,
        links,
        reason,
        dim || hold || ['reversal', 'two', 'debit'].includes(kind),
      )
    }
  }
  return data
}
mkdirSync('.tmp', { recursive: true })
const dir = mkdtempSync(resolve('.tmp', 'new-panels-'))
console.log(dir)
await render(dir, [design(true), design(false)], 'generate.mjs')
const locks = {}
for (const part of ['', 'dev/']) {
  for (const k of ['manifest', 'schedule', 'groups', 'index']) {
    const f = part + k + '.json'
    locks[f] = sha(readFileSync(resolve(dir, f)))
  }
}
for (const file of ['fixture-kit.mjs', 'generate.mjs'])
  locks[file] = sha(readFileSync(new URL(file, import.meta.url)))
writeFileSync(
  resolve(dir, 'fixtures.freeze.json'),
  JSON.stringify({ sha256: locks }, null, 2) + '\n',
  { flag: 'wx' },
)
