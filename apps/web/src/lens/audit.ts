export type Kind = 'receipt' | 'transfer' | 'trade' | 'other'
export type Field = { key: string; label: string; value: string; line: number }
export type Check = {
  title: string
  status: 'match' | 'different' | 'unknown'
  detail: string
  keys: string[]
}
export type Audit = { kind: Kind; fields: Field[]; checks: Check[]; unassignedAmount?: true }

// The order matters. Longer labels such as "Total debited" precede "Total".
// Only labels, never a number's position or magnitude, establish its meaning.
const definitions = {
  subtotal: ['Subtotal', /sub[\s-]?total|items? total|merchandise total/],
  serviceTax: ['Service tax', /service tax(?: amount)?/],
  cgst: ['CGST', /cgst(?: amount)?/],
  sgst: ['SGST', /sgst(?: amount)?/],
  igst: ['IGST', /igst(?: amount)?/],
  tax: [
    'Tax',
    /(?:sales tax|total tax(?:es)?|tax(?:es)?|vat|gst)(?: amount| on (?:the )?(?:fees?|charges?))?/,
  ],
  discount: ['Discount', /total discounts?|discounts?|coupon|promo discount/],
  tip: ['Tip', /(?:additional )?(?:tip|gratuity)/],
  shipping: ['Shipping', /(?:shipping|delivery)(?: costs?| fees?| charges?)?/],
  postage: ['Postage', /postage(?: costs?| fees?| charges?)?/],
  packaging: ['Packaging', /(?:packaging|packing)(?: costs?| fees?| charges?)?/],
  handling: ['Handling', /handling(?: costs?| fees?| charges?)?/],
  surcharge: ['Surcharge', /surcharges?/],
  rounding: ['Rounding', /round[\s-]?off|rounding(?: adjustment)?/],
  entryFee: ['Entry fee', /entry fees?|opening fees?/],
  exitFee: ['Exit fee', /exit fees?|closing fees?/],
  fee: [
    'Fee',
    /(?:total|transaction|service|transfer|processing|network|trading|convenience|platform|card|bank) (?:fees?|charges?)|fees?|commission/,
  ],
  total: [
    'Total',
    /total (?:amount )?debited|total debit|total charged|grand total|bill total|total paid|amount due|total due|total amount|total/,
  ],
  amount: [
    'Amount',
    /(?:transfer|transaction|payment) amount|amount (?:sent|transferred)|sent amount|amount|you sent|principal/,
  ],
  entry: [
    'Entry price',
    /(?:average |avg\.? )?entry(?: price)?|open price|buy price|purchase price/,
  ],
  exit: ['Exit price', /(?:average |avg\.? )?exit(?: price)?|close price|sell price|sale price/],
  quantity: ['Quantity', /quantity|qty\.?|units|shares|position size/],
  return: [
    'Return',
    /(?:net )?(?:return(?: on investment)?|roi)|(?:profit|gain|p\s*&?\s*l|pnl)\s*(?:%|\(%\))/,
  ],
  profit: [
    'Profit',
    /(?:net |gross |realized |realised )?(?:profit(?:[ /]+(?:and )?loss)?|p\s*&?\s*l|pnl)/,
  ],
  side: ['Side', /side|direction|position side|position(?=\s+(?:long|short)\b)/],
  symbol: ['Symbol', /symbol|ticker|instrument|asset|pair/],
  merchant: ['Merchant', /merchant|store(?!\s+receipt)|vendor/],
  sender: ['Sender', /sender|from/],
  recipient: ['Recipient', /recipient|beneficiary|payee|sent to|to/],
  reference: [
    'Reference',
    /(?:transaction|transfer|receipt|order) (?:id|no\.?|number|#)|reference(?: id| no\.?| number)?|ref\.?|utr/,
  ],
  status: ['Status', /(?:payment |transaction )?status/],
  date: ['Date', /(?:transaction |order |trade )?date/],
} as const
type Key = keyof typeof definitions
const all = Object.keys(definitions) as Key[]
const labels = all.map((key) => ({
  key,
  pattern: new RegExp('^(?:' + definitions[key][1].source + ')(?=$|[\\s:=|$€£₹¥(])', 'i'),
}))
const splitLabels = new RegExp(
  '(?:[|;\\t]\\s*|(?<=[\\d%])\\s+)(?!(?:shares?|units?)$)(?=(?:' +
    all.map((key) => definitions[key][1].source).join('|') +
    ')(?=$|[\\s:=|$€£₹¥(]))',
  'i',
)
const defaults: Record<Kind, Key[]> = {
  receipt: ['subtotal', 'tax', 'discount', 'total'],
  transfer: ['amount', 'fee', 'total'],
  trade: ['entry', 'exit', 'quantity', 'fee', 'profit', 'return'],
  other: [],
}
const taxKeys: Key[] = ['tax', 'serviceTax', 'cgst', 'sgst', 'igst']
const receiptItems: Key[] = [
  ...taxKeys,
  'discount',
  'tip',
  'shipping',
  'postage',
  'packaging',
  'handling',
  'fee',
  'surcharge',
  'rounding',
]
const transferItems: Key[] = ['fee', ...taxKeys, 'handling', 'surcharge', 'rounding']
const adjustments = new Set<Key>([...receiptItems, 'entryFee', 'exitFee'])
const moneyFields = new Set<Key>([
  'subtotal',
  ...receiptItems,
  'entryFee',
  'exitFee',
  'amount',
  'total',
  'entry',
  'exit',
  'profit',
])
const numeric = (key: Key) => moneyFields.has(key) || key === 'return' || key === 'quantity'

export function isMoneyField(key: string): boolean {
  return moneyFields.has(key as Key)
}

export function labelKey(segment: string): Key | undefined {
  return labels.find(({ pattern }) => pattern.test(segment))?.key
}

// Preserve markers even if the amount parser cannot recover a usable value.
// In particular, a masked charge may have no visible digits or currency.
export const incompleteFigure =
  /(?:\d[.,](?!\d)(?=\s*(?:%|$|[|;]))|\.{2,}|[?…*█▉■□]|(?:\b|(?<=\d))x+(?=\d|\b)|\b(?:hidden|obscured|masked|cropped|clipped|blurred|redacted|unreadable|placeholder|unknown|illegible|covered|cut off|missing)\b)/i

// Eight decimal places cover fractional quantities and prices. Do not round
// operands before multiplication, or convert source values through Number.
const scale = 100000000n
const currencies: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '₹': 'INR',
  '¥': 'JPY',
}
const unit = 'USD|EUR|GBP|INR|JPY|AUD|CAD|CHF|NZD|HKD|SGD|BTC|ETH|SOL|USDT|USDC|[$€£₹¥]'
const amountPattern = new RegExp(
  '^([+-]?)\\s*(' +
    unit +
    ')?\\s*([+-]?)\\s*(\\d{1,18}|\\d{1,3}(?:,\\d{3}){1,5}|\\d{1,2}(?:,\\d{2}){1,6},\\d{3})(?:\\.(\\d{1,8}))?\\s*(' +
    unit +
    '|%)?$',
  'i',
)
type Decimal = { n: bigint; currency: string; places: number }
function decimal(value: string, key: Key): Decimal | null {
  if (value.length > 70) return null
  const negative = /^\(.*\)$/.test(value)
  const token = (negative ? value.slice(1, -1).trim() : value).replaceAll('−', '-')
  const match = amountPattern.exec(token)
  if (!match) return null
  const [, before, prefix = '', after, integer, fraction = '', suffix = ''] = match
  if (Number(negative) + Number(!!before) + Number(!!after) > 1) return null
  const code = (s: string) => currencies[s] ?? s.toUpperCase()
  if (prefix && suffix && code(prefix) !== code(suffix)) return null
  const currency = code(prefix || suffix)
  // Only accept lakh/crore digit grouping when the amount explicitly indicates INR.
  if (/,\d{2},/.test(integer) && currency !== 'INR') return null
  if (key === 'return' ? currency !== '%' : currency === '%' || (key === 'quantity' && currency))
    return null
  const magnitude = BigInt(integer.replaceAll(',', '') + fraction.padEnd(8, '0'))
  return {
    n: negative || before === '-' || after === '-' ? -magnitude : magnitude,
    currency,
    places: fraction.length,
  }
}

// Compare the two readings using the same units, grouping and exact decimals
// as the arithmetic. Never let matching OCR mistakes certify an invalid amount.
export function compareFieldValues(
  key: string,
  left: string,
  right: string,
): 'Same' | 'Check' | 'Unresolved' {
  const a = left.trim()
  const b = right.trim()
  if ([a, b].some((v) => /^(?:|unknown|unreadable|cropped|hidden|null|n\/a|[?…—]+)$/i.test(v)))
    return 'Unresolved'
  if (!numeric(key as Key)) return a === b ? 'Same' : 'Check'
  const first = decimal(a, key as Key)
  const second = decimal(b, key as Key)
  if (!first || !second) return 'Unresolved'
  if (first.n !== second.n) return 'Check'
  if (first.currency === second.currency) return 'Same'
  return first.currency && second.currency ? 'Check' : 'Unresolved'
}

type Source = { value: string; line: number; label: string }
function readLines(text: string) {
  const found = new Map<Key, Source>()
  const conflicts = new Set<Key>()
  let unsupported = false
  let wrapped = -1
  const lines = text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const clean = (s: string) =>
    s
      .normalize('NFKC')
      .replace(/\*\*|__/g, '')
      .replace(/^(?:[•*] |\|\s*)|[|]\s*$/gi, '')
      .trim()
  function identify(s: string) {
    // Only strip a bullet while matching labels. A value on the next
    // line can itself start with "- USD 1.00".
    s = s.replace(/^-\s+/, '')
    for (const { key, pattern } of labels) {
      const match = pattern.exec(s)
      if (match)
        return {
          key,
          label: match[0],
          value: s
            .slice(match[0].length)
            .replace(/^[\s:|=]+|^\.{2,}\s*/, '')
            .trim(),
        }
    }
  }
  for (const [index, line] of lines.entries()) {
    if (index === wrapped) continue
    // Separate adjacent key/value pairs, but keep a table's "Label | value" together.
    for (const segment of clean(line).split(splitLabels)) {
      const item = identify(segment)
      if (!item) {
        // A summary can start with its total. A later monetary row is still
        // evidence, even when the listed subtotal already matches that total.
        const inSummary = found.has('subtotal') || found.has('amount') || found.has('total')
        const chargeLabel =
          /\b(?:fees?|charges?|tax(?:es)?|[ics]?gst|vat|duty|levy|surcharges?|adjustments?|rebate|discounts?|credits?|gift card|voucher|rounding|delivery|shipping|handling|postage|packaging|packing|gratuity|tips?|cashback|refunds?|other|extras?|costs?|misc(?:ellaneous)?)\b/i.test(
            segment,
          )
        const next = clean(lines[index + 1] ?? '')
        const amount =
          /[$€£₹¥]|\d[.,]\d|(?:^|\s)[-+−]?\d+(?:\s*[A-Z]{3})?$/.test(segment) ||
          decimal(next, 'amount') ||
          incompleteFigure.test(segment)
        if (
          (inSummary && (amount || (!found.has('total') && /\d/.test(segment)))) ||
          (chargeLabel && (amount || /\d/.test(segment) || incompleteFigure.test(next)))
        )
          unsupported = true
        continue
      }
      const { key, label } = item
      let value = item.value
      let at = index
      if (!value && lines[index + 1]) {
        const next = clean(lines[index + 1])
        if (!identify(next) && (!numeric(key) || decimal(next, key))) {
          value = next
          wrapped = ++at
        }
      }
      if (key === 'return' && (label.includes('%') || /^(?:\(%\)|%)/.test(value))) {
        value = value.replace(/^(?:\(%\)|%)\s*:?\s*/, '')
        if (value && !value.endsWith('%')) value += '%'
      }
      if (key === 'quantity') value = value.replace(/\s+(?:shares?|units?)$/i, '')
      if (taxKeys.includes(key)) {
        // An explicit rate is context. Only a separate amount may be added.
        value = value.replace(/^(?:\(\d+(?:\.\d+)?%\)|@?\s*\d+(?:\.\d+)?%)[\s:|]+(?=.)/, '')
      }
      if (/^(?:null|n\/a|unknown|unreadable|hidden|cropped|[+−-]?[$€£₹¥]?[?!]*|—)$/i.test(value))
        value = ''
      if (numeric(key) && /[?…]|\.{2,}/.test(value)) value = ''
      const previous = found.get(key)
      if (previous) {
        // A fee and a commission (or two types of tax) can be separate
        // charges even if they display the exact same amount.
        if (
          adjustments.has(key) ||
          (key === 'profit' && previous.label.toLowerCase() !== label.toLowerCase())
        ) {
          conflicts.add(key)
          continue
        }
        if (previous.value === value) continue
        const a = decimal(previous.value, key),
          b = decimal(value, key)
        if (numeric(key) && a && b && a.n === b.n && a.currency === b.currency) continue
        conflicts.add(key)
      } else found.set(key, { value, line: at, label })
    }
  }
  return { found, conflicts, unsupported }
}
function classify(text: string, source: Map<Key, Source>): Kind {
  const has = (...keys: Key[]) => keys.some((k) => source.has(k))
  const trade =
    has('entry', 'exit') ||
    (has('profit', 'return') && has('quantity', 'symbol', 'side')) ||
    /\btrade (?:summary|confirmation|receipt)\b/i.test(text)
  const receipt =
    has('subtotal') ||
    (has(...taxKeys, 'discount', 'tip', 'shipping', 'handling', 'postage', 'packaging') && has('total')) ||
    /\b(?:receipt|invoice)\b/i.test(text)
  const transfer =
    /\b(?:total (?:amount )?debit(?:ed)?|transfer|remittance|payment sent)\b/i.test(text) ||
    (has('amount') && has('recipient', 'fee', 'sender'))
  if (trade) return has('subtotal') ? 'other' : 'trade'
  if (transfer && !has('subtotal')) return 'transfer'
  if (receipt) return 'receipt'
  return 'other'
}

const abs = (n: bigint) => (n < 0n ? -n : n)
// Nearest displayed unit, with exact half ties rounded away from zero.
function rounded(numerator: bigint, denominator: bigint, places: number) {
  const magnitude = abs(numerator) * 10n ** BigInt(places)
  const result = (2n * magnitude + denominator) / (2n * denominator)
  return numerator < 0n ? -result : result
}
function format(n: bigint, places: number, currency: string, plus = false) {
  const digits = abs(n)
    .toString()
    .padStart(places + 1, '0')
  const figure = places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits
  const sign = n < 0n ? '−' : plus && n > 0n ? '+' : ''
  const symbol = Object.keys(currencies).find((symbol) => currencies[symbol] === currency)
  if (currency === '%') return sign + figure + '%'
  return sign + (symbol || (currency ? currency + ' ' : '')) + figure
}

// Subtract only amounts that have the same unit, using the calculator's
// fixed-point representation. No exchange rates or inferred currency.
export function difference(key: string, left: string, right: string) {
  if (!numeric(key as Key)) return
  const a = decimal(left.trim(), key as Key),
    b = decimal(right.trim(), key as Key)
  if (!a || !b || a.currency !== b.currency || a.n === b.n) return
  const places = Math.max(a.places, b.places, key === 'quantity' ? 0 : 2)
  const units = (b.n - a.n) / 10n ** BigInt(8 - places)
  return format(units, places, a.currency, true)
}

/** Check the transcription as supplied. Never replace an obscured figure with
 * the result of a calculation, even when only one term is missing. */
export function audit(text: string, overrides: Record<string, string> = {}, kind?: Kind): Audit {
  const { found, conflicts, unsupported } = readLines(text)
  const mode = kind ?? classify(text, found)
  const present = (key: Key) => found.has(key) || !!overrides[key]?.trim()
  const label = (key: Key) =>
    key === 'total' && mode === 'transfer'
      ? 'Total debited'
      : key === 'fee' && mode === 'trade'
        ? 'Fees'
        : definitions[key][0]
  const fields = all
    .filter((key) => defaults[mode].includes(key) || present(key))
    .map((key) => {
      const original = found.get(key)
      const changed = Object.hasOwn(overrides, key)
      const value = changed
        ? overrides[key].trim()
        : conflicts.has(key)
          ? ''
          : (original?.value ?? '')
      if (changed && value) conflicts.delete(key)
      const line = original && !changed && !conflicts.has(key) ? original.line : -1
      return { key, label: label(key), value, line }
    })
  const checks: Check[] = []
  const result: Audit = { kind: mode, fields, checks }
  if (unsupported) result.unassignedAmount = true
  if (mode === 'other') return result
  const value = (key: Key) => fields.find((f) => f.key === key)?.value ?? ''
  const parsed = new Map<Key, Decimal>()
  for (const f of fields) {
    if (!numeric(f.key)) continue
    const d = decimal(f.value, f.key)
    if (d) parsed.set(f.key, d)
  }

  function check(
    title: string,
    keys: Key[],
    target: Key,
    calculate: () => { formula: string; numerator: bigint; denominator: bigint },
  ) {
    const fail = (detail: string) => checks.push({ title, status: 'unknown', detail, keys })
    const repeated = keys.filter((k) => conflicts.has(k))
    if (repeated.length)
      return fail(
        'Conflicting readings for ' +
          repeated.map(label).join(', ') +
          '. Check the source before entering a value.',
      )
    const missing = keys.filter((k) => !value(k))
    if (missing.length)
      return fail(
        'Missing or obscured ' +
          missing.map(label).join(', ') +
          '. Check a complete image to continue.',
      )
    const invalid = keys.filter((k) => numeric(k) && !parsed.has(k))
    if (invalid.length)
      return fail(
        'Check ' +
          invalid.map(label).join(', ') +
          (invalid.includes('return')
            ? '. Use a complete percentage including %.'
            : '. Use a complete amount with a decimal point where needed.'),
      )
    const units = new Set(
      keys
        .filter((k) => moneyFields.has(k))
        .map((k) => parsed.get(k)?.currency)
        .filter(Boolean),
    )
    if (units.size > 1)
      return fail('Mixed currencies. A conversion rate cannot be inferred from the amounts.')
    const allowed = mode === 'trade' ? ['fee', 'entryFee', 'exitFee'] : keys
    if (unsupported || [...adjustments].some((k) => present(k) && !allowed.includes(k)))
      return fail(
        'An extra amount or charge is unclear. Check the full breakdown before comparing.',
      )
    if (/\b(?:incl(?:udes?|uded|uding|usive)?|excl(?:udes?|uded|uding|usive)?)\b/i.test(text))
      return fail('Check which charges are already included in the listed amounts.')
    if (
      /^total /i.test(found.get('fee')?.label ?? '') &&
      (present('handling') || present('surcharge') || present('shipping') || present('postage') || present('packaging'))
    )
      return fail('The total fee and individual charges may overlap. Check the breakdown.')
    const split = present('cgst') || present('sgst')
    if (
      (split && (!present('cgst') || !present('sgst') || present('igst'))) ||
      (present('tax') && (split || present('igst') || present('serviceTax')))
    )
      return fail('Tax components may overlap or be incomplete. Check the tax breakdown.')
    if (
      split &&
      (['cgst', 'sgst'] as const).some((k) => !parsed.get(k)?.currency && !parsed.get(k)?.places)
    )
      return fail('Confirm each split tax amount with a currency or decimal point.')
    if (present('rounding') && abs(n('rounding')) >= scale)
      return fail(
        'Check the rounding adjustment. Only amounts below one currency unit are supported.',
      )
    if (keys.some((k) => ['quantity', 'entry'].includes(k) && n(k) <= 0n))
      return fail('Entry price and quantity must be positive.')
    if (keys.some((k) => !['profit', 'return', 'discount', 'rounding'].includes(k) && n(k) < 0n))
      return fail(
        'A negative charge, price or debit needs review. Check the sign convention on the original.',
      )
    if (mode === 'trade') {
      if (
        (present('side') && !/^(?:long|buy)$/i.test(value('side'))) ||
        /\b(?:short|leveraged|leverage)\b/i.test(text)
      )
        return fail('This check covers a simple unleveraged long position only.')
      if (keys.includes('fee') && (keys.includes('entryFee') || keys.includes('exitFee')))
        return fail('The fee and its components may overlap. Check the total fee before comparing.')
    }
    const shown = parsed.get(target)!
    const currency = target === 'return' ? '%' : shown.currency || [...units][0] || ''
    const places = Math.max(shown.places, currency === '%' || currency === 'JPY' ? 0 : 2)
    const { formula, numerator, denominator } = calculate()
    const expected = rounded(numerator, denominator, places)
    const actual = rounded(shown.n, scale, places)
    const difference = actual - expected
    const signed = mode === 'trade'
    const delta =
      currency === '%'
        ? format(difference, places, '', true) + ' percentage points'
        : format(difference, places, currency, true)
    const detail =
      formula +
      ' = ' +
      format(expected, places, currency, signed) +
      '. ' +
      label(target) +
      ' shown ' +
      format(actual, places, shown.currency, signed) +
      '.' +
      (difference ? ' Difference ' + delta + '.' : '') +
      ((numerator * 10n ** BigInt(places)) % denominator !== 0n
        ? ' Rounded to ' + places + ' decimal places.'
        : '')
    checks.push({ title, status: difference ? 'different' : 'match', detail, keys })
  }
  function n(key: Key) {
    return parsed.get(key)?.n ?? 0n
  }
  if (mode === 'receipt' || mode === 'transfer') {
    const receipt = mode === 'receipt'
    const base = receipt ? 'subtotal' : 'amount'
    // Transfer fees must be explicit, even if zero. Other adjustments are
    // counted only when listed. Clearing a listed item leaves it unresolved.
    const items = receipt
      ? receiptItems.filter(present)
      : transferItems.filter((k) => k === 'fee' || present(k))
    check(receipt ? 'Receipt total' : 'Total debited', [base, ...items, 'total'], 'total', () => {
      let numerator = n(base)
      let formula =
        (!receipt && items.length === 1 ? 'Amount plus fee. ' : 'Listed amounts only. ') +
        value(base)
      for (const key of items) {
        const subtract = key === 'discount' || n(key) < 0n
        numerator += subtract ? -abs(n(key)) : n(key)
        const item = parsed.get(key)!
        formula += subtract
          ? ' − ' + format(rounded(abs(item.n), scale, item.places), item.places, item.currency)
          : ' + ' + value(key).replace(/^\+\s*/, '')
      }
      return { formula, numerator, denominator: scale }
    })
  } else {
    const feeKeys: Key[] = ['fee', 'entryFee', 'exitFee']
    for (const target of ['profit', 'return'] as const) {
      const gross = found.get(target)?.label.toLowerCase().startsWith('gross')
      const fees = gross ? [] : feeKeys.filter(present)
      const quantity = target === 'profit' || fees.length > 0
      const keys: Key[] = ['entry', 'exit']
      if (quantity) keys.push('quantity')
      if (present('side')) keys.push('side')
      keys.push(...fees, target)
      check(target === 'profit' ? 'Long profit' : 'Long return', keys, target, () => {
        const qty = quantity ? n('quantity') : scale
        const cost = fees.reduce((sum, key) => sum + n(key), 0n)
        const gain = (n('exit') - n('entry')) * qty - cost * scale
        const explanation = gross
          ? 'gross before fees'
          : fees.length
            ? 'less listed fees'
            : 'no fees shown'
        const prefix = 'Simple long, ' + explanation + '. '
        let formula = '(' + value('exit') + ' − ' + value('entry') + ')'
        if (quantity) formula += ' × ' + value('quantity')
        for (const k of fees) formula += ' − ' + value(k)
        if (target === 'profit')
          return { formula: prefix + formula, numerator: gain, denominator: scale * scale }
        const basis = quantity
          ? '(' + value('entry') + ' × ' + value('quantity') + ')'
          : value('entry')
        formula = prefix + (quantity ? '[' + formula + ']' : formula) + ' ÷ ' + basis + ' × 100'
        return { formula, numerator: gain * 100n, denominator: n('entry') * qty }
      })
    }
  }
  return result
}

// A local answer can quote a field or the deterministic arithmetic, never
// infer intent, identity or authenticity from a few words on a screenshot.
export function answer(result: Audit, question: string): string | null {
  const q = question.toLowerCase().trim()
  if (
    !q ||
    /\b(authentic|scam|fraud|fake|real|trust|safe|advice|recommend|predict|invest)\b/.test(q)
  )
    return null
  if (
    /\b(check|agree|correct|wrong|match|consistent|difference|different|discrepancy|mismatch|off|expected|calculate|recalculate|add up|should|why|math|errors?)\b/.test(
      q,
    )
  ) {
    const chosen = result.checks.filter(
      (c) =>
        result.kind !== 'trade' ||
        (/\b(?:return|roi|percent)\b/.test(q)
          ? c.keys.includes('return')
          : /\b(?:profit|pnl|p&l)\b/.test(q)
            ? c.keys.includes('profit')
            : true),
    )
    return chosen.map((c) => c.title + ' (' + c.status + '). ' + c.detail).join(' ') || null
  }
  const targets = result.fields.filter((f) => {
    // A preposition in an unrelated question should never reveal a name.
    if (f.key === 'recipient')
      return /\b(?:recipient|beneficiary|payee|to whom|who received|who .* to)\b/.test(q)
    if (f.key === 'sender') return /\b(?:sender|from whom|who sent|who .* from)\b/.test(q)
    if (f.key === 'total') {
      const rest = q.replace(/\btotal (?:fees?|discounts?|tax)\b/g, '')
      return /\b(?:total|amount due|how much (?:was paid|did i pay))\b/.test(rest)
    }
    if (f.key === 'amount')
      return /\b(?:amount|principal|you sent|how much (?:was transferred|did i send))\b/.test(
        q.replace(/\b(?:total amount|amount due|(?:tax|[ics]?gst|vat) amount)\b/g, ''),
      )
    // A specific charge such as "handling fee" does not also request
    // the separate "fee" field. Keep the rest of a multi-field question.
    const query =
      f.key === 'fee'
        ? q.replace(/\b(?:handling|shipping|delivery|postage|packaging|packing|entry|exit|opening|closing) fees?\b/g, '')
        : f.key === 'tax'
          ? q.replace(/\bservice tax\b/g, '')
          : q
    const pattern = definitions[f.key as Key]?.[1]
    return pattern && new RegExp('\\b(?:' + pattern.source + ')\\b', 'i').test(query)
  })
  if (!targets.length) return null
  return targets
    .map((f) => {
      if (!f.value || (numeric(f.key as Key) && !decimal(f.value, f.key as Key)))
        return f.label + ' is unresolved.'
      return (
        f.label +
        ' · ' +
        f.value +
        (f.line < 0 ? ' (reviewed value)' : ' (line ' + (f.line + 1) + ')')
      )
    })
    .join(' · ')
}

// Commas inside numbers stay with the amount. A space can end a value
// after a digit, a closing parenthesis or an explicit currency suffix.
const inlineBreak = new RegExp(
  '(?:[,;]\\s*|(?<=[\\d)]|' + unit + ')\\s+)(?!(?:' + unit + ')\\b)(?=[a-z])',
  'i',
)
const inlineFooter =
  /(?:^|[,;]\s*|\s+)((?:activity details|status|note)(?:\s*:\s*|\s+)(?:demo only|example only|completed|success))$/i

function neutralTitle(word: string) {
  return (
    /^[A-Z][a-z]{2,30}$/.test(word) &&
    !labelKey(word) &&
    !/^(?:previous|prior|old|new|estimated|pending|opening|closing|adjusted|partial|refund|refunded|refunds|reversed|cashback|balance|gross|net|unpaid|paid|original|hidden|missing|unknown|cropped|short|obscured|unreadable|void|cancelled|canceled|masked|redacted)$/i.test(
      word,
    )
  )
}

function unitlessDiscount(key: string, value: string, amount: Decimal) {
  return key === 'discount' && !amount.currency && amount.places === 2 && /^[-−]/.test(value)
}

// Require the entire breakdown, including any title and status caption,
// to be accounted for. A summary can precede or follow the itemized rows.
function inlineLayout(lines: string[]) {
  if (lines.length > 18 || lines.some((s) => s.length > 800)) return
  const rows: string[] = []
  const source: number[] = []
  const append = (s: string, i: number) => {
    rows.push(s)
    source.push(i)
  }
  const seen = new Set<Key>()
  let currency = ''
  let needsUnit: 'discount' | undefined
  let separated = false
  let heading: Kind | undefined
  for (const [i, line] of lines.entries()) {
    let body = line
    if (!i && !labelKey(body)) {
      const title = /^(receipt|invoice|transfer)(?:\s*:\s*|\s+|$)/i.exec(body)
      if (!title) return
      heading = title[1].toLowerCase() === 'transfer' ? 'transfer' : 'receipt'
      body = body.slice(title[0].length)
      // A named merchant may follow "Receipt:". Never skip a financial
      // label or a qualifier to find a more convenient starting point.
      if (title[0].includes(':')) {
        for (let n = 0; n < 4 && body && !labelKey(body); n++) {
          const word = /^\S+/.exec(body)![0]
          if (!neutralTitle(word)) return
          body = body.slice(word.length).trimStart()
        }
      }
      append(line.slice(0, line.length - body.length).trim(), i)
      if (!body) continue
      separated = true
    }
    const footer = i === lines.length - 1 && inlineFooter.exec(body)
    if (footer) {
      body = body.slice(0, footer.index).trimEnd()
      separated ||= !!body
    }
    const parts = body ? body.split(inlineBreak) : []
    separated ||= parts.length > 1
    for (const part of parts) {
      const label = labels.find(({ pattern }) => pattern.test(part))
      if (!label || seen.has(label.key) || !moneyFields.has(label.key)) return
      const value = part.replace(label.pattern, '').replace(/^\s*:?\s*/, '')
      const amount = decimal(value, label.key)
      if (!amount || amount.places !== 2) return
      if (!amount.currency) {
        // Preserve an explicitly negative discount exactly as seen. Its
        // unit must be entered by the reviewer before the result can clear.
        if (!unitlessDiscount(label.key, value, amount)) return
        needsUnit = 'discount'
      } else if (currency && amount.currency !== currency) return
      else currency = amount.currency
      seen.add(label.key)
      append(part, i)
    }
    if (footer) append(footer[1], i)
  }
  if (!separated || seen.size < 3 || seen.size > 16 || !seen.has('total')) return
  const kind = seen.has('subtotal') ? 'receipt' : 'transfer'
  if (heading && heading !== kind) return
  if (kind === 'transfer' && (!seen.has('amount') || !seen.has('fee'))) return
  const base = kind === 'receipt' ? 'subtotal' : 'amount'
  const allowed = kind === 'receipt' ? receiptItems : transferItems
  for (const key of seen) {
    if (key !== base && key !== 'total' && !allowed.includes(key)) return
  }
  return {
    inline: true,
    needsUnit,
    text: rows.join('\n'),
    source,
    reason: 'Separated labeled amounts on one line. Verify each figure against the image.',
  }
}

// Reconstruct only complete, unambiguous text layouts for visual review.
// audit() remains the plain-text calculator used by archived benchmarks.
// Keep line indices anchored to the original OCR value row, even when two
// columns become two fields. Never choose a layout based on the sums.
export function reviewLayout(text: string) {
  if (!text || text.length > 4096 || /[?…]|\.{2,}/.test(text)) return
  const lines = text
    .split(/\r\n?|\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const inline = inlineLayout(lines)
  if (inline) return inline
  if (lines.length < 3 || lines.length > 80) return
  const first = lines.findIndex((s) => /[\d$€£₹¥]/.test(s))
  if (first < 0) return
  const headings = lines.slice(0, first)
  const source = lines.map((_, i) => i)

  // Only the exact title above a separately labelled shipping amount is
  // exempt. Keep ambiguous headings and every repeated charge for review.
  const title = headings.findIndex((s) => /^delivery (?:bill|invoice|receipt)$/i.test(s))
  if (
    title >= 0 &&
    lines.slice(first).some((s) => /^sub[\s-]?total\b/i.test(s)) &&
    lines.slice(first).some((s) => /^shipping\b/i.test(s))
  ) {
    lines[title] = 'Document heading'
    return {
      text: lines.join('\n'),
      source,
      reason: 'Treated the delivery heading as a title. Verify the separate shipping charge.',
    }
  }

  function exactLabel(s: string) {
    const value = s.trim().replace(/:$/, '').trim()
    const key = labels.find((l) => l.pattern.exec(value)?.[0].length === value.length)?.key
    return key && (numeric(key) || key === 'side') ? key : undefined
  }
  // A title or watermark may share its row with a complete labelled
  // figure. Strip only a standalone prefix before a verified label and
  // value. Never drop a charge, infer a label, or alter a valid row.
  let separated = false
  const split = lines.map((line) => {
    const match = /^(?:transfer|receipt|invoice|sample|demo|fictional|example|test)\s+(.+)$/i.exec(
      line,
    )
    if (!match || line.length > 160) return line
    const rest = match[1]
    for (const { key, pattern } of labels) {
      const name = pattern.exec(rest)?.[0]
      if (!name || !numeric(key) || !decimal(rest.slice(name.length).replace(/^[:\s]+/, ''), key))
        continue
      // "Transfer fee" and "Transfer amount" are already legitimate labels.
      const current = pattern.exec(line)?.[0]
      if (current && decimal(line.slice(current.length).replace(/^[:\s]+/, ''), key)) return line
      separated = true
      return rest
    }
    return line
  })
  if (separated) {
    const keys = split.map(labelKey).filter((key) => key && numeric(key))
    if (new Set(keys).size !== keys.length) return
    return {
      text: split.join('\n'),
      source,
      reason: 'A heading shared a line with an amount. Verify the label and amount on each row.',
    }
  }
  function labelRow(line: string, count: number) {
    if (count === 1) return exactLabel(line) ? [line] : undefined
    if (count !== 2 || line.length > 96) return
    const words = line.split(/\s+/)
    let pair: string[] | undefined
    for (let i = 1; i < words.length; ++i) {
      const cells = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
      if (!cells.every(exactLabel)) continue
      if (pair) return // Two valid splits are ambiguous.
      pair = cells
    }
    return pair
  }

  // Some OCR engines serialize a left-hand summary alongside the first
  // two itemized rows. Read the first label's value directly below it,
  // only if the remaining row pairs form a complete, typed breakdown.
  const lead = lines[first].split(/\s+/)
  const next = lines[first + 1]?.split(/\s+/)
  const open = (k: Key | undefined) => k === 'amount' || k === 'subtotal' || k === 'entry'
  const follows = (k: Key, other: Key | undefined) =>
    k === 'entry'
      ? other === 'exit'
      : k === 'amount'
        ? other === 'fee'
        : !!other && receiptItems.includes(other)
  const clearPrefix = headings.every(
    (s) => !exactLabel(s) && !/\b(?:unknown|hidden|missing|cropped)\b/i.test(s),
  )
  if (clearPrefix && lead.length >= 3 && next?.length >= 3) {
    const names = labelRow(lead.slice(0, -1).join(' '), 2)
    if (names) {
      const left = exactLabel(names[0])!
      const base = exactLabel(names[1])!
      const right = next.slice(1, -1).join(' ')
      const adjacent = exactLabel(right)
      const amount = lead.at(-1)!
      const charge = next.at(-1)!
      if (
        open(base) &&
        left === (base === 'entry' ? 'return' : 'total') &&
        adjacent &&
        follows(base, adjacent) &&
        decimal(amount, base)?.currency &&
        decimal(next[0], left)?.currency &&
        decimal(charge, adjacent)?.currency
      ) {
        const rows = [...lines]
        rows.splice(
          first,
          2,
          names[0] + ' ' + next[0],
          names[1] + ' ' + amount,
          right + ' ' + charge,
        )
        source.splice(first, 2, first + 1, first, first + 1)
        return {
          text: rows.join('\n'),
          source,
          reason:
            'A summary sits beside itemized amounts. Check the summary and the first two rows.',
        }
      }
    }
  }

  // A split title can share the first row with a financial label.
  // Keep the two title words, require a compatible next item and keep
  // numeric, private, or charge-like prefixes out of this rule.
  if (clearPrefix && first > 0 && lead.length >= 3 && next?.length === 1 && lines[first + 2]) {
    const name = lead.slice(1, -1).join(' ')
    const base = exactLabel(name)
    const after = lines[first + 2].split(/\s+/)
    const adjacent = exactLabel(after.slice(0, -1).join(' '))
    if (
      neutralTitle(lead[0]) &&
      neutralTitle(next[0]) &&
      base &&
      open(base) &&
      adjacent &&
      follows(base, adjacent) &&
      decimal(lead.at(-1)!, base)?.currency &&
      decimal(after.at(-1)!, adjacent)?.currency
    ) {
      const rows = [...lines]
      rows[first] = lead[0] + ' ' + next[0]
      rows[first + 1] = lead.slice(1).join(' ')
      source[first + 1] = first
      return {
        text: rows.join('\n'),
        source,
        reason: 'A title shared the first row with a figure. Verify the opening amount and label.',
      }
    }
  }

  // Reversed rows have a value first and a label last. A grid begins
  // with two labels and has one matching pair of values directly below.
  const last = lines.at(-1)!
  // Keep one trailing text caption in the transcript, outside the grid.
  const footer =
    /^[A-Za-z ]+$/.test(last) &&
    !labels.some((l) => l.pattern.test(last)) &&
    !/\b(?:tax|fees?|charge|discount|shipping|refund|missing|total|hidden|cropped)\b/i.test(last)
  const end = lines.length - Number(footer)
  const reverse = decimal(lines[first], 'amount') !== null && (end - first) % 2 === 0
  const start = reverse ? first : first - 1
  if (start < 0 || (end - start) % 2 || end - start < 4) return
  const prefix = lines.slice(0, start)
  if (prefix.some((s) => exactLabel(s) || /\b(?:unknown|hidden|missing|cropped)\b/i.test(s))) return
  const seen = new Set<Key>()
  const result = [...prefix]
  const rowMap = source.slice(0, start)
  let grid = false
  for (let i = start; i < end; i += 2) {
    const valueLine = reverse ? i : i + 1
    const values = reverse ? [lines[i]] : lines[i + 1].split(/\s+/)
    const names = labelRow(lines[reverse ? i + 1 : i], values.length)
    if (!names) return
    grid ||= values.length === 2
    for (const [j, name] of names.entries()) {
      const key = exactLabel(name)!
      const value = values[j]
      if (seen.has(key) || !(key === 'side' ? /^(?:long|buy)$/i.test(value) : decimal(value, key)))
        return
      seen.add(key)
      result.push(name + ' ' + value)
      rowMap.push(valueLine)
    }
  }
  if (reverse) {
    if (!seen.has('amount') || !seen.has('fee') || !seen.has('total')) return
  } else if (!grid) return
  if (footer) {
    result.push(last)
    rowMap.push(end)
  }
  return {
    text: result.join('\n'),
    source: rowMap,
    reason: reverse
      ? 'Paired each amount with the label below it. Check the order against the image.'
      : 'Paired two columns from left to right. Verify each amount under its label.',
  }
}

// A single short decimal among cent-precision amounts may be a clipped
// digit. Never pad or infer the missing place. Exclude percentages, share
// quantities, identifiers and rates. Deliberate mixed precision is possible.
export function shortDecimal(result: Audit) {
  const amounts = result.fields.filter((f) => moneyFields.has(f.key as Key) && f.value)
  if (amounts.length < 3) return
  const places = amounts.map((f) => decimal(f.value, f.key as Key)?.places)
  const at = places.indexOf(1)
  if (at >= 0 && places.every((n, i) => i === at || n === 2)) return amounts[at]
}

// A conflicting prefix or an apparently padded zero needs field re-entry.
// Only a longer reading that visibly adds a distinct last digit can be
// offered for direct visual inspection. Never choose based on the total.
export function checkPrecision(key: string, selected: string, peer: string) {
  if (!isMoneyField(key)) return
  const a = decimal(selected, key as Key)
  const b = decimal(peer, key as Key)
  if (!a || !b) return
  if (a.places === 1 && b.places === 2) return 'retype'
  if (a.places !== 2 || b.places !== 1) return
  const tenth = scale / 10n
  return a.currency && a.currency === b.currency && a.n !== b.n && a.n / tenth === b.n / tenth
    ? 'inspect'
    : 'retype'
}

// A bare OCR digit among currency-labelled amounts may be clipped.
// Only the provisional discount can lack a unit. The final edited
// result must pass this check without an exception.
export function completeLayoutUnits(result: Audit, needsUnit?: 'discount') {
  const units = new Set<string>()
  for (const { key, value } of result.fields) {
    if (!isMoneyField(key) || !value) continue
    const amount = decimal(value, key as Key)
    if (!amount) return false
    if (key === needsUnit && unitlessDiscount(key, value, amount)) continue
    units.add(amount.currency)
  }
  return units.size === 1 && (!needsUnit || !units.has(''))
}
