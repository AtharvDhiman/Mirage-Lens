import { describe, test, expect, vi } from 'vitest'
import fc from 'fast-check'

import { redactedRecipient } from '../apps/web/src/lens/refund/beneficiary'
import { reconcile } from '../apps/web/src/lens/refund/reconcile'
import type { Changes } from '../apps/web/src/lens/refund/types'

vi.stubGlobal('document', { baseURI: 'http://localhost/' })
const { evaluate } = await import('../apps/web/src/lens/refund/evaluate')
vi.unstubAllGlobals()
const approved = 'Status: Approved\nAmount: INR 400.00\nDate: 2026-12-17'
const payment = 'Posting ID: CR-140\nAmount: INR 400.00\nStatus: Credited'
const credit = payment + '\nDate: 2026-12-18'
const a = 'Bank Account 100000001234'
const b = 'Bank Account 200000001234'
const review = { state: 'review', credited: 0, gap: null }
const exact = { state: 'exact', credited: 40000, gap: 0 }
function page(id: string, destination: string, fields: string, order = 'A-11', group = 'R-12') {
  const raw = [
    'Order ID: ' + order,
    'Refund ID: ' + group,
    ...(destination ? ['Destination: ' + destination] : []),
    fields,
  ].join('\n')
  const lines = raw.split('\n').map((text, i) => ({
    text,
    confidence: 97,
    box: { x: 0.05, y: 0.06 + 0.1 * i, width: 0.9, height: 0.065 },
  }))
  return { id, read: { raw, lines, source: 'ocr' as const, version: 'Tesseract 7' } }
}
function pair(left: string, right: string, body = credit, changes: Changes = {}) {
  return evaluate([page('approval', left, approved), page('credit', right, body)], changes)
}
function verify(
  result: ReturnType<typeof evaluate>,
  expected: typeof review | typeof exact,
  amount = 40000,
) {
  const {
    result: { groups },
    summary,
  } = result
  expect(groups).toHaveLength(1)
  expect(groups[0]).toMatchObject({ ...expected, approved: amount })
  const data = JSON.parse(summary.json)
  expect(data.groups[0]).toMatchObject({ ...expected, approved: amount })
  expect(data.note).toBe(summary.note)
  if (expected.state === 'review') {
    expect(summary.html).toContain('Comparison withheld')
    expect(summary.note).not.toContain('remaining ₹')
  }
}
describe('Recipient identity · seven conflicting pairs and three controls', () => {
  test.each([
    ['Bank Account 1234', 'Bank Account 5678'],
    ['Bank account number 00001234', 'Bank account number 00005678'],
    [a, b],
    ['UPI alpha@upi', 'UPI beta@upi'],
    ['UPI alpha@bankone', 'UPI alpha@banktwo'],
    ['Bank Account ending 1234', 'Bank Account ending 5678'],
    ['UPI', 'Credit Card'],
  ])('withholds disputed %s vs %s', (left, right) => {
    const result = pair(left, right)
    verify(result, review)
    expect(result.result.rows.find((r) => r.id === 'credit-0')?.reason).toContain(
      'destinations differ',
    )
    expect(result.summary.note).toContain('matching recipient')
    for (const marker of ['1234', '5678', 'alpha', 'beta@', 'bankone', 'banktwo', 'CR-140', 'R-12'])
      expect(JSON.stringify(result.summary)).not.toContain(marker)
  })
  test.each([a, 'UPI alpha@upi', 'Bank'])('preserves %s', (value) => {
    const result = pair(value, value)
    verify(result, exact)
    if (value === 'Bank') expect(result.summary.json).toContain('account number is unverified')
  })
})

describe('Destination binding and redaction', () => {
  test.each([
    ['Bank\nTo Account: 100000001234', 'Bank\nTo Account: 200000001234'],
    ['UPI\nReceiver UPI ID: alpha@upi', 'UPI\nReceiver UPI ID: beta@upi'],
    ['Bank\nTo A/C No.\n0000 1234 5678', 'Bank\nReceiver account:\n0001 1234 5678'],
    ["UPI\nReceiver's VPA:\nalpha@one", 'UPI\nTo UPI ID: alpha@two'],
  ])('a conflicting recipient on its own line overrides matching methods (%s)', (left, right) => {
    const result = pair(left, right)
    verify(result, review)
    expect(result.result.rows[1].reason).toContain('destinations differ')
    expect(result.rows[0].event.beneficiary).toMatchObject({ kind: 'full', line: 3 })
    expect(result.rows[1].event.beneficiary).toMatchObject({ kind: 'full', line: 3 })
    expect(JSON.stringify(result.summary)).not.toMatch(/1234|5678|alpha|beta@/)
    verify(
      pair(left, right, credit, {
        'credit-0': { edits: { destination: left }, confirmed: ['destination'] },
      }),
      review,
    )
  })
  test.each([
    ['Bank\nTo Account: 100000001234', a],
    ['Bank\nTo: Bank Account No.\n1000 0000 1234', a],
    ['UPI\nReceiver UPI ID:\nalpha@upi', 'UPI alpha@upi'],
    ['UPI\nReceiver UPI ID: 01.rose@\nsample', 'UPI 01.rose@sample'],
    ['UPI\nTo: receiver-alpha@upi', 'UPI receiver-alpha@upi'],
    ['UPI\nReceiver: 12345@upi', 'UPI 12345@upi'],
  ])('preserves a matching multiline recipient (%s)', (left, right) => {
    const result = pair(left, right)
    verify(result, exact)
    expect(result.rows[0].event.beneficiary).toMatchObject({
      kind: 'full',
      line: 3,
      endLine: left.split('\n').length + 1,
      value: result.rows[1].event.beneficiary?.value,
    })
  })
  test('does not silently fall back to method-only evidence or consume unrelated parties', () => {
    for (const label of ['Bank\nTo Account:', 'UPI\nReceiver UPI ID:', 'Bank\nTo A/C: XX1234']) {
      const held = pair(label, label)
      expect(held.result.groups[0]).toMatchObject(review)
      expect(JSON.parse(held.summary.json).groups[0]).toMatchObject(review)
    }
    const recipient = 'UPI\nReceiver UPI ID: alpha@upi'
    verify(pair(recipient, recipient + '\nTo UPI ID: beta@upi'), review)
    verify(
      pair(recipient, recipient + '\nSender UPI ID: beta@upi\nTo contact support: help@upi'),
      exact,
    )
    const faded = page('c', 'Bank\nTo Account:\n100000001234', credit)
    faded.read.lines[4].confidence = 40
    verify(evaluate([page('a', a, approved), faded]), review)
  })
  test('retains individual positions, source and original leading zeroes over line wraps', () => {
    const x = pair('Bank account no. 0000 1234\n5678', 'Bank account number 000012345678')
    verify(x, exact)
    const e = x.rows[0].event
    expect(e.beneficiary).toMatchObject({
      kind: 'full',
      instrument: 'bank',
      role: 'recipient',
      value: '000012345678',
      line: 2,
      endLine: 3,
      confidence: 97,
      source: 'ocr',
    })
    expect(e.beneficiary?.visible[0]).toEqual({ edge: 'start', offset: 0, char: '0' })
    expect(redactedRecipient(e)).not.toContain('000012')
    expect(JSON.stringify(x.summary)).not.toMatch(/1234|5678/)
  })
  test('different leading zeroes, suffix collisions, spacing and upload order', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 9999 }),
        fc.integer({ min: 1000, max: 9999 }),
        fc.constantFrom(' ', '\n', '-'),
        fc.boolean(),
        (left, right, separator, reorder) => {
          const account = 'Bank account number 0000' + separator + left + separator + right
          const first = page('a', account, approved)
          const others = [
            page('b', 'Bank account 1000' + left + right, credit),
            page('c', 'Bank account 1000' + left + right, credit),
          ]
          verify(evaluate(reorder ? [...others, first] : [first, ...others]), review)
          verify(pair(account, 'Bank account 0000' + left + right), exact)
          verify(pair(account, 'Bank account 000' + left + right), review)
        },
      ),
      { seed: 29114, numRuns: 64 },
    )
  })
  test.each([
    ['Bank Account ****1234', 'Bank Account ****1234'],
    ['Bank Account ending in 1234', a],
    ['Bank account 10**111**34', 'Bank account 10**111**34'],
    [a, 'Bank'],
    ['', a],
    [a, ''],
    ['Bank account 10000000123…', a],
    ['Bank Account 1000O0001234', a],
    ['Bank Account 10000000I234', a],
    ['UPI ana.p@upi', 'UPI anap@upi'],
    ['UPI idrose@bank', 'UPI rose@bank'],
    ['UPI norose@bank', 'UPI rose@bank'],
    ['UPI id.rose@bank', 'UPI idrose@bank'],
    ['UPI m-x@upi', 'UPI m.x@upi'],
    ['UPI alpha@bank1', 'UPI alpha@bankl'],
    ['UPI alpha@bank', 'UPI alpha@bаnk'],
    ['UPI alpha@bank', 'UPI alpha@bank…'],
    ['UPI alpha@bank', 'UPI alpha@bank, beta@upi'],
    [a, 'Payer bank account 100000001234'],
    [a, a + '\nRecipient account: 200000001234'],
    [a, a + '\nBank account 200000001234'],
    ['Bank\nBank account 100000001234', 'Bank\nBank account 200000001234'],
    ['UPI alpha@upi', 'UPI alpha@upi\nBeneficiary UPI: beta@upi'],
    ['UPI alpha@upi', 'UPI ID: alpha@upi\nUPI ID: beta@upi'],
    ['Bank account ****1234', 'Bank account 00**1235'],
  ])('holds masked, ambiguous, contradictory or truncated %s vs %s', (left, right) => {
    const x = pair(left, right)
    expect(x.result.groups[0]).toMatchObject(review)
  })
  test('compares masks only where visible positions actually align', () => {
    const x = pair('Bank account 10**789', 'Bank account 20**789')
    expect(x.rows[0].event.beneficiary?.visible).toEqual([
      { edge: 'start', offset: 0, char: '1' },
      { edge: 'start', offset: 1, char: '0' },
      { edge: 'end', offset: 0, char: '9' },
      { edge: 'end', offset: 1, char: '8' },
      { edge: 'end', offset: 2, char: '7' },
    ])
    expect(x.result.questions.join(' ')).toContain('destinations differ')
    expect(pair('Bank account 10**789', 'Bank account **789').result.questions.join(' ')).toContain(
      'clearer approval',
    )
  })
  test('a wrapped recipient address includes the full provider and punctuation', () => {
    verify(pair('UPI ava.rai-01@\nsample', 'UPI ID: ava.rai-01@sample'), exact)
    verify(pair('UPI ava.rai-01@\nsample', 'UPI ID: ava.rai-01@sam-pie'), review)
  })
  test('does not borrow a payer, bank reference, phone, merchant or balance as the recipient', () => {
    const unrelated = [
      'Payer UPI: a.new@sample',
      'Merchant contact: beta@bank',
      'Phone: 0000009988',
      'Bank reference: 112233',
      'Payment address: seller@market',
      'UTR: 00123',
      'Balance: INR 100.00',
    ].join('\n')
    const x = pair(a, a, credit + '\n' + unrelated)
    verify(x, exact)
    expect(x.rows[1].event.beneficiary?.value).toBe('100000001234')
    verify(pair(a, '', credit + '\n' + unrelated), review)
  })
  test('keeps only the independently supported subtotal and does not let a duplicate hide a different payee', () => {
    const yes = page('yes', a, credit.replace('400.00', '250.00'))
    const no = page('no', b, credit.replace('400.00', '150.00').replace('140', '141'))
    const start = page('start', a, approved)
    const extra = page('other', b, credit.replace('140', '152'), 'OTHER', 'R-15')
    verify(evaluate([start, yes, no, extra]), { ...review, credited: 25000 })
    verify(evaluate([start, yes, no, extra], { 'no-0': { edits: {}, duplicateOf: 'yes-0' } }), {
      ...review,
      credited: 25000,
    })
    verify(evaluate([start, yes, { ...yes, id: 'copy' }, extra]), {
      state: 'gap',
      credited: 25000,
      gap: 15000,
    })
    const conflict = page('bad', b, credit.replace('400.00', '250.00'))
    verify(
      evaluate([start, yes, conflict], { 'bad-0': { edits: {}, duplicateOf: 'yes-0' } }),
      review,
    )
  })
  test('a pending record on the same leg cannot be silently superseded by the wrong recipient', () => {
    const mismatch = page('wait', b, credit.replace('Credited', 'Pending'))
    verify(evaluate([page('a', a, approved), mismatch, page('c', a, credit)]), review)
  })
  test('requires consistent evidence from the original payment method', () => {
    const start = page('a', 'Original payment method', approved)
    const paid = page('paid', a, 'Status: Paid\nAmount: INR 410.00\nPayment ID: PY-049')
    verify(evaluate([start, paid, page('c', a, credit)]), exact)
    verify(evaluate([start, paid, page('c', b, credit)]), review)
  })
  test('confirmation, category edit, re-read and manual association cannot erase a conflicting original', () => {
    for (const destination of [a, 'bank', 'voucher', 'original', 'unknown']) {
      const changes: Changes = {
        'credit-0': {
          edits: { destination },
          confirmed: ['destination'],
          manualGroup: 'approval-0',
        },
      }
      const result = pair(a, b, credit, changes)
      verify(result, review)
      expect(result.rows[1].event.beneficiary?.value).toBe('200000001234')
      expect(result.rows[1].trace.find((t) => t.key === 'destination')?.raw).toBe(b)
      expect(JSON.stringify(result.summary)).not.toContain('1234')
      verify(pair(a, b, credit, changes), review)
    }
  })
  test('model contradiction is preserved, including after a field confirmation', () => {
    const start = page('start', a, approved)
    const c = page('c', a, credit)
    const assisted = {
      ...c,
      read: { ...c.read, source: 'assisted' as const, vision: c.read.raw.replace(a, b) },
    }
    verify(evaluate([start, assisted]), review)
    verify(
      evaluate([start, assisted], {
        'c-0': { edits: { destination: a }, confirmed: ['destination'] },
      }),
      review,
    )
  })
})

describe('A model-only extraction cannot clear an account automatically', () => {
  test('missing account detail requires an explicit check of both originals and the posting ID', () => {
    const docs = [page('a', 'Bank', approved), page('c', 'Bank', credit)].map((d) => ({
      id: d.id,
      read: { source: 'vision' as const, raw: '', vision: d.read.raw, version: 'local' },
    }))
    const recorded = JSON.stringify(docs)
    const auto = evaluate(docs)
    expect(JSON.stringify(docs)).toBe(recorded)
    expect(auto.rows[1].vision.posting).toBe('CR-140')
    expect(auto.rows[1].event.needsVerification).toBe(true)
    verify(auto, review)
    expect(auto.summary.html).toContain('VisionPsy2 alone may omit an account')
    const raw = auto.rows.map((r) => ({ ...r.event, needsVerification: undefined }))
    expect(reconcile(raw).groups[0]).toMatchObject(exact)
    const partial: Changes = {
      'a-0': { edits: {}, confirmed: ['destination', 'amount'] },
      'c-0': { edits: {}, confirmed: ['destination', 'amount'] },
    }
    verify(evaluate(docs, partial), review)
    partial['c-0'].confirmed!.push('posting')
    verify(evaluate(docs, partial), exact)
    const mismatch = [page('a', a, approved), page('c', b, credit)].map((d) => ({
      id: d.id,
      read: { source: 'vision' as const, raw: '', vision: d.read.raw, version: 'local' },
    }))
    verify(evaluate(mismatch, partial), review)
  })
})
describe('Date ownership', () => {
  test.each([
    'UPI transaction date: 2026-11-10',
    'UPI transaction date: 10 Nov 2026',
    'Bank transaction date: 16/12/2026',
    'UPI transaction date: 2026-02-29',
    'Posted on 2026-11-31',
    'Date: 10/11/2026',
    'Date: 31/12/26',
    'Posting date: 2099-01-02',
  ])('withholds the chronology for %s', (date) => {
    verify(pair('Bank', 'Bank', payment + '\n' + date), review)
    verify(
      pair('Bank', 'Bank', payment + '\n' + date, {
        'credit-0': { edits: { date: '2026-12-18' }, confirmed: ['date'] },
      }),
      review,
    )
  })
  test.each([
    'UPI transaction date: 17/12/2026',
    'UPI transaction date: 18 December 2026',
    'Original purchase date: 2026-11-10',
    'Order date: 2026-11-10',
    'Statement date: 2026-11-10',
    'ETA: 2099-01-01',
  ])('keeps date scope for %s', (date) =>
    verify(pair('Bank', 'Bank', payment + '\n' + date), exact),
  )
  test('adjacent postings have separate dates, an invalid earlier row cannot claim the next date', () => {
    const docs = [
      page('start', 'Bank', approved),
      page(
        'c',
        'Bank',
        payment.replace('400', '250') +
          '\nUPI transaction date: 2026-11-10\n' +
          credit.replace('140', '141').replace('400', '150'),
      ),
    ]
    const result = evaluate(docs)
    verify(result, { ...review, credited: 15000 })
    expect(result.rows.slice(1).map((r) => r.event.date)).toEqual(['2026-11-10', '2026-12-18'])
  })
  test('rejects a reversal dated before posting or sent to a different beneficiary', () => {
    const reversal =
      'Posting ID: RV-58\nStatus: Reversed\nAmount: INR 400.00\nReverses: CR-140\nUPI transaction date: '
    const input = [page('a', a, approved), page('c', a, credit)]
    verify(evaluate([...input, page('r', a, reversal + '2026-12-17')]), {
      ...review,
      credited: 40000,
    })
    verify(evaluate([...input, page('r', b, reversal + '2026-12-19')]), {
      ...review,
      credited: 40000,
    })
    verify(evaluate([...input, page('r', a, reversal + '2026-12-19')]), {
      state: 'gap',
      credited: 0,
      gap: 40000,
    })
  })
})
