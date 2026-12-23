// Creates a new candidate only. Keep this authoring module out of capture, routing and browser code.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, sheet, line, money } from './fixture-kit.mjs'
import { development } from './development.mjs'

function evaluation() {
  const design = sheet('inkstone-73-lichen-86', 'eval')
  const { add, packet, pair } = design
  const plan = []
  function declare(n, ...args) {
    assert.equal(plan[n - 1], undefined)
    plan[n - 1] = args
  }
  const rupees = (n) => money(n).replace('INR ', '₹')
  const title = (label) => '<header>' + label + '<small>Fictional</small></header>'
  // 1. A retailer's purchase folio and return slips. The electronic copy is scaled and compressed.
  {
    const family = 'folio',
      width = 792,
      amount = 118044
    const account = { order: 'LG-8072', group: 'PT-1934', destination: 'bank' }
    const css =
      'body{padding:38px 46px;background:#fffaf2;color:#24231f;font:480 30px/1.56 inter}header{font-size:24px;color:#74552f;border-bottom:2px solid #c9bcab;margin-bottom:25px;padding-bottom:12px}h1{font-size:39px;margin:8px 0 14px}p{padding:1px 0}p:last-of-type{border-top:1px dashed #a69987;margin-top:26px;padding-top:10px;font-size:34px}'
    function leaf(subject, record, refs, displayAmount, opts = {}) {
      return add({
        family,
        width,
        css,
        ...opts,
        records: [record],
        body:
          title('Linden Goods') +
          '<h1>' +
          subject +
          '</h1>' +
          line('Order ID', record.order) +
          (record.group ? line('Refund ID', record.group) : '') +
          line('Destination', 'Bank') +
          refs +
          line('Amount', displayAmount),
      })
    }
    const approval = leaf(
      'Return notice',
      { ...account, status: 'approved', amount },
      line('Status', 'Approved'),
      money(amount),
    )
    const entry = (posting, value, opts = {}) =>
      leaf(
        'Bank activity',
        { ...account, posting, status: 'posted', amount: value },
        line('Posting ID', posting ?? 'BK-***') + line('Status', 'Credited'),
        money(value),
        opts,
      )
    const first = entry('BK-703', 78044)
    const installment = entry('BK-256', 40000)
    const secondCopy = entry('BK-703', 78044, { scale: 0.74, jpeg: 67 })
    const invoice = leaf(
      'Invoice',
      {
        order: account.order,
        invoice: 'LH-6234',
        destination: 'bank',
        status: 'invoice',
        amount: 253275,
      },
      line('Invoice ID', 'LH-6234'),
      money(253275),
    )
    const payment = leaf(
      'Payment',
      {
        order: account.order,
        payment: 'VP-6501',
        destination: 'bank',
        status: 'payment',
        amount: 253275,
      },
      line('Payment ID', 'VP-6501') + line('Status', 'Paid'),
      money(253275),
    )
    declare(
      1,
      [approval, first],
      'gap',
      amount,
      78044,
      ['BK-703'],
      'The posted amount covers part of the approved return.',
    )
    declare(
      7,
      [approval, first, installment],
      'exact',
      amount,
      amount,
      ['BK-703', 'BK-256'],
      'A second, distinct installment completes the return.',
    )
    declare(
      8,
      [invoice, payment, approval, secondCopy, first],
      'gap',
      amount,
      78044,
      ['BK-703'],
      'A resized copy repeats a posting. The invoice and payment concern the original purchase.',
      true,
    )
    declare(
      9,
      [approval, entry(null, amount)],
      'review',
      amount,
      0,
      [],
      'Asterisks hide the posting reference. Matching the printed amount is insufficient.',
      true,
    )
    declare(
      10,
      [approval, entry('BK-095', amount - 1)],
      'gap',
      amount,
      amount - 1,
      ['BK-095'],
      'A single paise remains outstanding.',
    )
  }

  // 2. A wide statement. The running balance describes the account, not the posting direction.
  {
    const family = 'statement',
      width = 1110,
      amount = 58000
    const account = { order: 'TN-3812', group: 'MN-7048', destination: 'bank' }
    const css =
      'body{background:white;color:#192c47;font:530 29px/1.54 manrope}header{background:#183358;color:#f8f9ff;padding:18px 36px}main{padding:22px 36px 36px}p{padding:3px 0}table{margin-top:16px}th{font-weight:770;border-top:2px solid #28446b;color:#113558;background:#eff4f8}th,td{padding:16px 8px;border-bottom:2px solid #dbe4ed}th:first-child,td:first-child{width:23%}th:not(:first-child),td:not(:first-child){width:25.667%}'
    const refs =
      line('Refund ID', account.group) +
      line('Order ID', account.order) +
      line('Destination', 'Bank')
    const approval = add({
      family,
      width: 770,
      css,
      records: [{ ...account, status: 'approved', amount }],
      body:
        title('Tern Fabrics') +
        '<main>' +
        refs +
        line('Amount', money(amount)) +
        line('Status', 'Approved') +
        '</main>',
    })
    function statement(rows, swap = false, dash = false) {
      const columns = swap ? ['Debit', 'Credit'] : ['Credit', 'Debit']
      const header =
        '<tr><th>Posting ID</th><th>' + columns.join('</th><th>') + '</th><th>Balance</th></tr>'
      const body = rows
        .map(
          (r) =>
            '<tr><td>' +
            (r.posting ?? 'TZ-•••') +
            '</td>' +
            columns
              .map(
                (key) =>
                  '<td>' +
                  ((key === 'Credit') === (r.status === 'posted')
                    ? money(r.amount)
                    : dash
                      ? '—'
                      : '') +
                  '</td>',
              )
              .join('') +
            '<td>' +
            money(r.balance) +
            '</td></tr>',
        )
        .join('')
      return add({
        family,
        width,
        css,
        records: rows.map((r) => ({ ...account, ...r })),
        body:
          title('Meridian Ledger') +
          '<main>' +
          refs +
          '<table>' +
          header +
          body +
          '</table></main>',
      })
    }
    const first = { posting: 'HZ-357', amount: 29000, status: 'posted', balance: 58000 }
    const debit = { posting: 'GH-614', amount: 29000, status: 'debit', balance: 29000 }
    const full = { posting: 'VA-526', amount, status: 'posted', balance: 87000 }
    const basic = statement([first, debit])
    declare(
      2,
      [approval, basic],
      'gap',
      amount,
      29000,
      ['HZ-357'],
      'The debit and its equal closing balance do not count as credits.',
      true,
    )
    declare(
      11,
      [
        approval,
        statement(
          [first, debit, { posting: 'TZ-083', amount: 29000, status: 'posted', balance: 58000 }],
          true,
          true,
        ),
      ],
      'exact',
      amount,
      58000,
      ['HZ-357', 'TZ-083'],
      'Two credits, with a debit between them. The first money column is debit.',
      true,
    )
    declare(
      12,
      [approval, statement([full])],
      'exact',
      amount,
      58000,
      ['VA-526'],
      'The only entry lies in the credit column.',
    )
    declare(
      13,
      [approval, statement([{ ...full, status: 'debit' }])],
      'gap',
      amount,
      0,
      [],
      'The only entry lies in the debit column.',
    )
    declare(
      14,
      [
        approval,
        statement(
          [first, { posting: null, amount: 29000, status: 'posted', balance: 87000 }],
          false,
          true,
        ),
      ],
      'review',
      amount,
      29000,
      ['HZ-357'],
      'Bullets conceal the second posting ID. Only the first is identifiable.',
      true,
    )
    pair('column', '12', '13')
  }

  // 3. A dispatch receipt with a printed amount at the right edge. A clipped item hides the paise.
  {
    const family = 'dispatch',
      width = 752,
      amount = 90000
    const account = { order: 'AP-6714', group: 'DV-5806', destination: 'bank' }
    const css =
      'body{background:#f3f7ed;color:#162c27;font:530 31px/1.55 "exo-2";padding:0 0 38px 34px;border-left:12px solid #294e42}header{padding:24px 32px 22px 0;border-bottom:2px solid #9db0a6;margin-bottom:14px;font-weight:720}p{padding:3px 0}.right{display:flex;justify-content:space-between;align-items:center;padding-right:36px}p:last-of-type{margin-top:22px;padding-top:14px;border-top:2px solid #9db0a6;font-size:36px}.crop{padding-right:0}.crop b{width:160px;position:relative}.crop b i{display:inline-block;width:52px;background:repeating-linear-gradient(-45deg,#6e7f77 0 4px,#a3b7aa 4px 9px);height:30px;vertical-align:middle}'
    const refs =
      line('Destination', 'Bank') +
      line('Order ID', account.order) +
      line('Refund ID', account.group)
    const approval = add({
      family,
      width,
      css,
      records: [{ ...account, status: 'approved', amount }],
      body:
        title('Aspen Parcel') +
        refs +
        line('Status', 'Approved') +
        line('Amount', rupees(amount), 'right'),
    })
    function slip(status, value) {
      const record = { ...account, posting: 'RE-004178605728', status, amount: value }
      const chip =
        line('Status', status === 'pending' ? 'Pending' : 'Credited') +
        (status === 'unknown' ? line('Status', 'Pending') : '')
      const total =
        value === null
          ? line('Amount', '₹900.<i></i>', 'right crop')
          : line('Amount', rupees(value), 'right')
      return add({
        family,
        width,
        css,
        records: [record],
        body: title('Aspen Parcel') + refs + line('Posting ID', record.posting) + chip + total,
      })
    }
    declare(
      3,
      [approval, slip('posted', null)],
      'review',
      amount,
      0,
      [],
      'The right edge obscures the two paise digits. Do not copy them from the approval.',
      true,
    )
    declare(
      15,
      [approval, slip('posted', amount)],
      'exact',
      amount,
      amount,
      ['RE-004178605728'],
      'A complete matching long posting ID and amount.',
    )
    declare(
      16,
      [approval, slip('posted', 90100)],
      'excess',
      amount,
      90100,
      ['RE-004178605728'],
      'The complete posting is one rupee higher than approved.',
    )
    declare(
      17,
      [approval, slip('pending', amount)],
      'gap',
      amount,
      0,
      [],
      'The status says Pending.',
    )
    declare(
      18,
      [approval, slip('unknown', amount)],
      'review',
      amount,
      0,
      [],
      'The same event is labeled Credited and Pending with no indication of precedence.',
      true,
    )
    pair('status', '15', '17')
  }

  // 4. A dated activity timeline with the intended payment rail on each notice.
  {
    const family = 'timeline',
      width = 766,
      amount = 33625
    const account = { order: 'CL-9046', group: 'SN-2482', destination: 'bank' }
    const css =
      'body{color:#322340;background:#f9f7fd;padding:36px 36px 40px;font:480 30px/1.52 inter}header{font-weight:650;color:#4b2e87;margin-bottom:24px}main{background:white;padding:16px 26px 22px;border-left:5px solid #8363bc}p{margin:6px 0}main p:first-child{font-weight:610}p.future{line-height:1.38;color:#452d76;font-weight:550;margin:0}'
    const refs = line('Order ID', account.order) + line('Refund ID', account.group)
    const card = (event, details) =>
      add({
        family,
        width,
        css,
        records: [{ ...account, ...event }],
        body:
          title('Cloud Loom') +
          '<main>' +
          refs +
          line('Destination', event.instrument === 'credit-card' ? 'Credit Card' : 'UPI') +
          details +
          '</main>',
      })
    const approval = card(
      { status: 'approved', instrument: 'upi', date: '2026-02-19', dateKind: 'approval', amount },
      line('Approval date', '2026-02-19') +
        line('Status', 'Approved') +
        line('Amount', money(amount)),
    )
    const posting = 'MB-649',
      ref = line('Posting ID', posting)
    const dated = (date, instrument = 'upi') =>
      card(
        { status: 'posted', instrument, date, dateKind: 'posting', amount, posting },
        ref +
          line('Posting date', date) +
          line('Status', 'Credited') +
          line('Amount', money(amount)),
      )
    const later = card(
      { status: 'pending', instrument: 'upi', posting, amount },
      ref +
        '<p class="future">INR 336.25 will be</p><p class="future">credited</p><p class="future">in 5 days</p>',
    )
    declare(
      4,
      [approval, dated('2026-02-20')],
      'exact',
      amount,
      amount,
      [posting],
      'UPI posting follows the approval.',
    )
    declare(
      19,
      [approval, dated('2026-02-13')],
      'review',
      amount,
      0,
      [],
      'Posting precedes approval.',
    )
    declare(
      20,
      [approval, dated('2026-02-29')],
      'review',
      amount,
      0,
      [],
      '2026 has no February 29.',
    )
    declare(
      21,
      [approval, later],
      'gap',
      amount,
      0,
      [],
      'A three-line promise about a future transfer is not a posted credit.',
      true,
    )
    declare(
      22,
      [approval, dated('2026-02-20', 'credit-card')],
      'review',
      amount,
      0,
      [],
      'The stated UPI destination conflicts with a credit card posting.',
    )
    pair('posting date', '04', '19', '20')
    pair('instrument', '04', '22')
  }

  // 5. A compact feed, with the state in a pill immediately below the amount.
  {
    const family = 'activity',
      width = 688,
      amount = 12475000
    const account = { order: 'NF-317', group: 'TV-806', destination: 'bank' }
    const css =
      'body{font:530 29px/1.5 manrope;background:#eaf3fa;color:#0e2a3e;padding:22px 24px 24px}header{padding:5px 12px 20px;font-weight:720;color:#14405e}main{background:white;border-radius:24px;padding:24px 30px}p{padding:4px 0}p.chip{margin-top:7px}p.chip b{background:#d3e9f7;color:#123957;border-radius:24px;padding:4px 15px;font-weight:705}p.price{border-top:1px solid #c5d2da;margin-top:10px;padding-top:14px}'
    function feed(event, label, display) {
      const row = { ...account, ...event }
      const body =
        title('Nettle Furnishings') +
        '<main>' +
        line('Order ID', row.order) +
        line('Refund ID', row.group) +
        line('Destination', row.destination === 'voucher' ? 'Voucher' : 'Bank') +
        (event.posting ? line('Posting ID', row.posting) : '') +
        line('Amount', display ?? money(row.amount), 'price') +
        line('Status', label, 'chip') +
        '</main>'
      return add({ family, width, css, body, records: [row], jpeg: 78 })
    }
    const approval = feed({ status: 'approved', amount }, 'Approved')
    const event = { status: 'posted', posting: 'AY-309', amount }
    declare(
      5,
      [approval, feed({ ...event, status: 'pending' }, 'Pending')],
      'gap',
      amount,
      0,
      [],
      'The badge explicitly says Pending.',
    )
    declare(
      23,
      [approval, feed(event, 'Credited')],
      'exact',
      amount,
      amount,
      [event.posting],
      'The badge confirms a completed bank credit.',
    )
    declare(
      24,
      [approval, feed({ ...event, destination: 'voucher' }, 'Credited')],
      'gap',
      amount,
      0,
      [],
      'Store vouchers do not settle a bank refund.',
    )
    declare(
      25,
      [
        approval,
        feed({ ...event, order: 'NF-371', group: 'TV-868' }, 'Credited'),
        feed(
          {
            order: 'NF-371',
            group: 'TV-868',
            status: 'cashback',
            posting: 'RW-375',
            amount: 35000,
          },
          'Cashback',
        ),
      ],
      'gap',
      amount,
      0,
      [],
      'Both entries refer to a different order. The second is a cashback reward.',
    )
    declare(
      26,
      [approval, feed({ ...event, amount: null }, 'Credited', 'INR 1,24,7**.00')],
      'review',
      amount,
      0,
      [],
      'Two rupee digits are replaced by asterisks.',
      true,
    )
    pair('status', '05', '23')
    pair('destination', '23', '24')
  }

  // 6. Activity slips exported from a compact wallet. Some statuses sit inside colored bars.
  {
    const family = 'wallet',
      width = 778,
      amount = 156000
    const account = { order: 'KD-5598', group: 'SE-2617', destination: 'bank' }
    const css =
      'body{font:480 32px/1.48 inter;background:#fff;color:#28201d;padding:24px 34px 32px}header{color:#7a331c;margin-bottom:16px;font-weight:690}p{padding:4px 0}.date{color:#5b554c;font-size:26px;border-bottom:1px dashed #9e8b7e;padding-bottom:11px;margin-bottom:12px}.badge{background:#466166;border-radius:10px;padding:8px 16px;margin-top:10px;color:white}.badge b{color:#a5c3c7;font-weight:650}.repeat{margin-top:12px;padding:10px 0 0;border-top:2px dashed #ae9885}'
    const heading =
      title('Kestrel Wallet') +
      line('Statement date', '16 Sep 2026', 'date') +
      line('Order ID', account.order) +
      line('Refund ID', account.group) +
      line('Destination', 'Bank')
    const make = (row, details, opts = {}) =>
      add({
        family,
        width,
        css,
        records: [{ ...account, ...row }],
        body: heading + details,
        ...opts,
      })
    const approval = make(
      { status: 'approved', amount },
      line('Status', 'Approved') + line('Amount', money(amount)),
    )
    function slip(posting, value, status = 'posted', repeat = false, bar = false) {
      const ref = line('Posting ID', posting)
      const badge = line('Status', status === 'posted' ? 'Credited' : 'Debited', bar ? 'badge' : '')
      const total = line('Amount', money(value))
      return make(
        { posting, amount: value, status },
        ref + total + badge + (repeat ? line('Posting ID', posting, 'repeat') + total + badge : ''),
        bar ? { jpeg: 59, scale: 0.82 } : {},
      )
    }
    const original = slip('TW-541', amount, 'posted', false, true)
    const reversal = make(
      { posting: 'VX-239', amount, status: 'reversed', reverses: 'TW-541' },
      line('Posting ID', 'VX-239') +
        line('Reverses', 'TW-541') +
        line('Amount', money(amount)) +
        line('Status', 'Reversed'),
    )
    const half = slip('GL-021', 78000)
    declare(
      6,
      [approval, original],
      'exact',
      amount,
      amount,
      ['TW-541'],
      'The colored bar reads Credited.',
      true,
    )
    declare(
      27,
      [approval, slip('TW-541', amount, 'debit', false, true)],
      'gap',
      amount,
      0,
      [],
      'The colored bar reads Debited.',
      true,
    )
    declare(
      28,
      [approval, original, reversal],
      'gap',
      amount,
      0,
      [],
      'A full, explicitly linked reversal cancels the only credit.',
      true,
    )
    declare(
      29,
      [approval, half, slip('GL-021', 78000, 'posted', true)],
      'gap',
      amount,
      78000,
      ['GL-021'],
      'A repeated ID refers to one installment, even when printed several times.',
      true,
    )
    declare(
      30,
      [approval, half, slip('GL-022', 78000, 'posted', true)],
      'exact',
      amount,
      amount,
      ['GL-021', 'GL-022'],
      'Two distinct IDs describe equal installments. Repeated lines add no money.',
      true,
    )
    pair('direction', '06', '27')
    pair('posting ID', '29', '30')
  }
  for (const args of plan) packet(...args)
  assert.equal(design.cases.length, 30)
  assert.equal(new Set(design.cases.map((c) => c.family)).size, 6)
  assert(design.cases.filter((c) => c.expected.state === 'review').length >= 8)
  for (const { cases } of design.pairs) {
    const states = cases.map((id) => design.cases.find((c) => c.id === id).expected.state)
    assert(new Set(states).size > 1)
  }
  return design
}

mkdirSync('.tmp', { recursive: true })
const output = mkdtempSync(resolve('.tmp/refund-round3-'))
console.log(output)
await render(output, [evaluation()], 'generate.mjs')
await render(output, [development()], 'development.mjs')
