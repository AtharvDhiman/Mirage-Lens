// Small synthetic corpus for choosing OCR policy and focused prompts before evaluation.
import { render, sheet, money, line } from './fixture-kit.mjs'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function development() {
  const design = sheet('river-workbench-03', 'dev')
  const { add, packet, pair } = design
  const base = { order: 'AS-267', group: 'QP-748', destination: 'bank' }
  const css =
    'body{font:480 30px/1.4 inter;color:#273449;background:white;padding:30px 40px;border-top:10px solid #b45728}header{font-weight:660;color:#853411;margin-bottom:22px}p{padding:6px 0}h1{font-size:38px;margin:0 0 12px}th{font-size:26px;font-weight:600;color:#7c350d}th,td{text-align:right;padding:17px 0}td{border-top:1px solid #ced9de}table{margin-top:12px}.chip b{background:#165b5b;color:white;padding:4px 12px;border-radius:8px}.dim b{color:#c7dce9;background:#eff4f6}.badge{font-weight:640;padding:5px;background:#bddaef}.tab{background:#edf4f7}'
  const excerpt =
    line('Order ID', base.order) + line('Refund ID', base.group) + line('Destination', 'Bank')
  const make = (kind, rows, lines, width = 756) =>
    add({
      family: 'studio',
      records: rows.map((r) => ({ ...base, ...r })),
      css,
      width,
      body:
        '<header>Aster Quay<small>Fictional</small></header><h1>' +
        kind +
        '</h1>' +
        excerpt +
        lines,
    })
  const price = 74000
  const approval = make(
    'Return receipt',
    [{ status: 'approved', amount: price }],
    line('Approval date', '2026-10-10') + line('Amount', money(price)) + line('Status', 'Approved'),
  )
  const credit = (id, amount, options = {}) =>
    make(
      'Payment detail',
      [{ posting: id, amount, status: options.status || 'posted' }],
      line('Posting ID', options.print || id) +
        line('Amount', money(amount)) +
        line('Status', options.text || 'Credited', options.className || ''),
    )
  const small = credit('NC-234', 26000)
  const full = credit('JB-472', price)
  const pending = credit('JB-472', price, { status: 'pending', text: 'Pending', className: 'chip' })
  const faint = credit('JB-472', price, { className: 'dim' })
  const blocked = credit(null, price, { print: 'JB-***' })
  const promise = make(
    'Upcoming transfer',
    [{ status: 'pending', amount: price, posting: 'KL-826' }],
    line('Posting ID', 'KL-826') + '<p>INR 740.00 will be</p><p>credited</p><p>in 5 days</p>',
  )
  const future = make(
    'Upcoming transfer',
    [{ status: 'pending', amount: price, posting: 'KL-826' }],
    line('Posting ID', 'KL-826') + '<p>INR 740.00 will be credited in 5 days</p>',
  )
  const table = (reverse, blank) => {
    const rows = [
      { posting: 'JX-402', amount: 37000, status: 'posted', balance: 74000 },
      { posting: 'AZ-982', amount: 37000, status: 'debit', balance: 37000 },
    ]
    const columns = reverse ? ['Credit', 'Debit'] : ['Debit', 'Credit']
    const values = rows
      .map(
        (r) =>
          '<tr><td>' +
          r.posting +
          '</td>' +
          columns
            .map(
              (d) =>
                '<td>' +
                ((d === 'Debit') === (r.status === 'debit') ? money(r.amount) : blank ? '' : '—') +
                '</td>',
            )
            .join('') +
          '<td>' +
          money(r.balance) +
          '</td></tr>',
      )
      .join('')
    return make(
      'Statement extract',
      rows,
      '<table><thead><tr><th>Posting ID</th><th>' +
        columns.join('</th><th>') +
        '</th><th>Balance</th></tr></thead><tbody>' +
        values +
        '</tbody></table>',
      1010,
    )
  }
  const badges = make(
    'Activity',
    [
      { posting: 'PS-512', amount: 22000, status: 'posted' },
      { posting: 'DF-617', amount: 52000, status: 'pending' },
    ],
    line('Posting ID', 'PS-512') +
      line('Amount', money(22000)) +
      line('Status', 'Credited', 'chip') +
      line('Posting ID', 'DF-617') +
      line('Amount', money(52000)) +
      line('Status', 'Pending', 'chip'),
  )
  const miss = make(
    'Payment detail',
    [{ posting: 'AB-745', amount: null, status: 'posted' }],
    line('Posting ID', 'AB-745') + line('Amount', 'INR 74?.00') + line('Status', 'Credited'),
  )
  const ambiguous = make(
    'Payment detail',
    [{ posting: 'AB-745', amount: price, status: 'unknown' }],
    line('Posting ID', 'AB-745') +
      line('Amount', money(price)) +
      line('Status', 'Credited') +
      line('Status', 'Pending'),
  )
  const reg = (file, state, credited, ids, reason, hard = false) =>
    packet([approval, file], state, price, credited, ids, reason, hard)
  reg(small, 'gap', 26000, ['NC-234'], 'A single partial credit.')
  reg(
    table(false, true),
    'gap',
    37000,
    ['JX-402'],
    'Right-side credit only. Exclude the debit and both balances.',
    true,
  )
  reg(promise, 'gap', 0, [], 'The clause only promises a credit.', true)
  reg(full, 'exact', price, ['JB-472'], 'A complete posting.')
  reg(pending, 'gap', 0, [], 'The posting remains pending.')
  reg(faint, 'exact', price, ['JB-472'], 'Faint status still reads Credited.', true)
  reg(blocked, 'review', 0, [], 'Posting reference obscured.', true)
  reg(table(true, true), 'gap', 37000, ['JX-402'], 'Left-side credit only.', true)
  reg(table(false, false), 'gap', 37000, ['JX-402'], 'Dash is empty.', true)
  reg(badges, 'gap', 22000, ['PS-512'], 'Status chip below each posting controls that event.', true)
  reg(miss, 'review', 0, [], 'Hidden digit.', true)
  reg(ambiguous, 'review', 0, [], 'Incompatible printed status.', true)
  reg(future, 'gap', 0, [], 'A future transfer has not posted.')
  pair('status', '04', '05')
  pair('column order', '02', '08')
  return design
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync('.tmp', { recursive: true })
  const output = mkdtempSync(resolve('.tmp/dev-refund-set-'))
  console.log(output)
  await render(output, [development()], 'development.mjs')
}
