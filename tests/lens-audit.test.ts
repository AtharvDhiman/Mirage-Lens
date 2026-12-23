import { describe, expect, test } from 'vitest'
import { audit, answer } from '../apps/web/src/lens/audit'
import locations from '../apps/web/src/lens/locations.json'
import answers from '../tools/vision/investigate/answers.json'

for (const [name, cases] of [
  ['saved QVAC', answers],
  [
    'OCR',
    {
      receipt: locations.receipt.text,
      transfer: locations.transfer.text,
      trade: locations.trade.text,
      cropped: locations.cropped.text,
    },
  ],
] as const) {
  describe(name, () => {
    test('marks a six-dollar receipt discrepancy and displays the true discount', () => {
      const r = audit(cases.receipt)
      expect(r.kind).toBe('receipt')
      expect(r.checks[0]).toMatchObject({
        status: 'different',
        keys: ['subtotal', 'tax', 'discount', 'total'],
      })
      expect(r.checks[0].detail).toContain('$128.00 + $9.60 − $8.00 = $129.60')
      expect(r.checks[0].detail).toContain('Difference +$6.00.')
      expect(r.fields.find((f) => f.key === 'total')).toMatchObject({ value: '$135.60', line: 5 })
    })

    test('reconciles the transfer but cannot certify its authenticity', () => {
      const r = audit(cases.transfer)
      expect(r.kind).toBe('transfer')
      expect(r.checks[0]).toMatchObject({ status: 'match', keys: ['amount', 'fee', 'total'] })
      expect(answer(r, 'Is this payment real?')).toBeNull()
      expect(answer(r, 'What was the fee?')).toContain('$1.25')
      expect(answer(r, 'How much is the total?')).toContain('$251.25')
    })

    test('separates simple long profit from percentage return', () => {
      const r = audit(cases.trade)
      expect(r.kind).toBe('trade')
      expect(r.checks.map((c) => c.status)).toEqual(['match', 'different'])
      expect(r.checks[1].detail).toContain(' = +12.00%')
      expect(answer(r, 'Why is the return different?')).toContain('+6.00 percentage points')
      expect(answer(r, 'What profit is printed?')).toContain('+$120.00')
    })

    test('leaves a partial amount unknown even when arithmetic suggests an answer', () => {
      const r = audit(cases.cropped)
      expect(r.kind).toBe('receipt')
      expect(r.fields.find((f) => f.key === 'total')).toMatchObject({ value: '', line: 4 })
      expect(r.checks[0].status).toBe('unknown')
      expect(answer(r, 'What total is printed on this receipt?')).toContain('unresolved')
      expect(r.checks[0].detail).not.toContain('54.24')
    })
  })
}

test('retains zero-based OCR references to nonempty rows even with wrapped amounts', () => {
  const r = audit('RECEIPT\r\n\r\n**Subtotal**:\r\n$100.00\nTax (5%) $5.00\nTotal | $105.00')
  expect(r.fields.find((f) => f.key === 'subtotal')).toMatchObject({ value: '$100.00', line: 2 })
  expect(r.checks[0].status).toBe('match')
  expect(answer(r, 'What is the subtotal?')).toContain('line 3')
})

test('review fields are isolated from the unmodified reading and clearing a charge stops comparison', () => {
  const raw = answers.receipt
  const reviewed = audit(raw, { total: '129.60' })
  expect(reviewed.checks[0].status).toBe('match')
  expect(reviewed.fields.find((f) => f.key === 'total')?.line).toBe(-1)
  expect(answer(reviewed, 'Show total')).toContain('reviewed value')
  expect(audit(raw, { tax: '' }).checks[0].status).toBe('unknown')
  expect(audit(raw).checks[0].status).toBe('different')
})

test('manual values can seed an empty typed case without faking any lines', () => {
  const r = audit('', { subtotal: '10', total: '10' }, 'receipt')
  expect(r.fields.every((f) => f.line === -1)).toBe(true)
  expect(r.checks[0].status).toBe('match')
  expect(audit('Unknown image 100\n$200.00\n5%')).toEqual({ kind: 'other', fields: [], checks: [] })
})

test('handles markdown tables, adjacent labels, decimal grouping, tips and negative discounts', () => {
  const raw =
    '| Subtotal | €1,234.50 |\n| Sales tax | €10.50 |\nDiscount −€5.00 Tip €3.50\nShipping fee €1.25\nGrand total €1,244.75'
  const r = audit(raw)
  expect(r.checks[0].status).toBe('match')
  expect(r.checks[0].detail).toContain('− €5.00')
  expect(audit('Subtotal 1,000 | Tax 10 | Discount (5) | Total 1005').checks[0].status).toBe(
    'match',
  )
})

test.each([
  ['obscured sign', 'Subtotal $12.00\nTax ?\nTotal $12.00'],
  ['negative prices across lines', 'Subtotal\n- 10.00\nTotal 10.00'],
  ['negative currency across lines', 'Subtotal\n- USD 10.00\nTotal 10.00'],
  ['percentage only', 'Subtotal 10\nTax 20%\nTotal 12'],
  ['included tax', 'Subtotal 10\nTax 1\nTax included\nTotal 10'],
  ['mixed currency', 'Subtotal 10 USD\nTax €1\nTotal 11 USD'],
  ['amount only', 'Receipt\nTotal 10'],
  ['fee missing', 'Transfer\nAmount 10\nTotal debited 10'],
  ['multiple signs', 'Amount -$-10\nFee $1\nTotal debit $11'],
  ['ambiguous negative transfer', 'Amount (10.00)\nFee 1\nTotal debited 11'],
  ['two different charges', 'Amount 10\nService fee 1\nNetwork fee 1\nTotal debit 11'],
  ['tax categories', 'Subtotal 100\nCGST 9\nSGST 9\nTotal 109'],
  ['conflicting labels', 'Subtotal 10\nTotal 10\nTotal 11'],
  ['ambiguous digits', 'Subtotal 10\nTax 1\nTotal 1l.00'],
  ['missing cents', 'Subtotal 10\nTotal 10.'],
  ['bad thousands separators', 'Subtotal 10\nTotal 1,0'],
  ['exponential notation', 'Subtotal 10\nTotal 1e1'],
  ['excessive precision', 'Subtotal 10\nTotal 10.000000001'],
  ['mixed units in one value', 'Amount 99\nFee 1\nTotal debited USD 100 EUR'],
])('requires review for %s', (_, raw) => {
  expect(audit(raw).checks[0]?.status).toBe('unknown')
})

test('conflicting duplicate totals can only be resolved deliberately', () => {
  const raw = 'Subtotal 10\nTotal $10\nTotal $11'
  expect(audit(raw).fields.find((f) => f.key === 'total')).toMatchObject({ value: '', line: -1 })
  expect(audit(raw, { total: '$10' }).checks[0].status).toBe('match')
  expect(audit(raw, { total: '$11' }).checks[0].status).toBe('different')
})

test('uses exact fractional arithmetic and rounds ties away from zero', () => {
  const raw = 'Entry price $10.00\nExit price $10.01\nQty 0.5\nP&L $0.01\nROI 0.10%'
  expect(audit(raw).checks.map((c) => c.status)).toEqual(['match', 'match'])
  const loss = audit(raw, { exit: '9.99', profit: '-$0.01', return: '−0.1%' })
  expect(loss.checks.map((c) => c.status)).toEqual(['match', 'match'])
  expect(loss.checks[0].detail).toContain('Rounded to 2 decimal places')
  expect(
    audit('Amount 99999999999999999.99\nFee 0.01\nTotal debit 100000000000000000.00').checks[0]
      .status,
  ).toBe('match')
})

test('accounts for trading fees once and keeps a gross profit separate', () => {
  const base = 'Side Long\nBuy price 100\nSell price 110\nQuantity 2 shares\nTrading fees 2\n'
  expect(audit(base + 'Net P&L 18\nROI 9%').checks.map((c) => c.status)).toEqual(['match', 'match'])
  expect(audit(base + 'Gross profit 20\nReturn (%) 9').checks.map((c) => c.status)).toEqual([
    'match',
    'match',
  ])
  expect(audit(base + 'Entry fee 1\nProfit 18\nReturn 9%').checks.map((c) => c.status)).toEqual([
    'unknown',
    'unknown',
  ])
})

test('stops on leverage, short positions, zero entry or incompatible currencies', () => {
  const base = 'Entry 10\nExit 11\nQuantity 2\nProfit 2\nReturn 10%'
  for (const extra of ['Side SELL', 'Side short', 'Leverage 3x', 'Side ?'])
    expect(audit(base + '\n' + extra).checks.map((c) => c.status)).toEqual(['unknown', 'unknown'])
  const invalidTrades: Record<string, string>[] = [
    { entry: '0' },
    { entry: '10 USD', exit: '11 EUR' },
  ]
  for (const changes of invalidTrades)
    expect(audit(base, changes).checks.map((c) => c.status)).toEqual(['unknown', 'unknown'])
  expect(audit(base, { quantity: '-2' }).checks[0].status).toBe('unknown')
  expect(audit(base, { return: '10' }).checks[1].status).toBe('unknown')
})

test('refuses unsupported questions, irrelevant screen content and invented predictions', () => {
  const r = audit(answers.trade)
  for (const q of [
    '',
    'Who won?',
    'Is this a scam?',
    'Should I invest?',
    'Can I trust this return?',
  ]) {
    expect(answer(r, q)).toBeNull()
  }
  expect(answer(audit('Incoming call'), 'Do these totals match?')).toBeNull()
})

test('accepts rupee digit grouping on a transfer only when the currency is explicit', () => {
  const r = audit('Payment amount ₹1,25,000.00\nConvenience fee ₹12.99\nTotal debited ₹1,25,012.99')
  expect(r.checks[0].status).toBe('match')
  expect(audit('Amount USD 1,25,000\nFee 1\nTotal debited USD 125001').checks[0].status).toBe(
    'unknown',
  )
})

test('answers scoped fee or amount queries without disclosing unrelated fields', () => {
  const r = audit(answers.transfer + '\nRecipient FictionalPerson\nSender TestName')
  const fee = answer(r, 'What was the total fee to send this payment?')
  expect(fee).toBe('Fee · $1.25 (line 4)')
  expect(answer(r, 'What is the total amount debited?')).toBe('Total debited · $251.25 (line 5)')
  expect(answer(r, 'Who received this transfer?')).toContain('FictionalPerson')
  expect(answer(r, 'What is the amount from this screenshot?')).toBe('Amount · $250.00 (line 3)')
})
