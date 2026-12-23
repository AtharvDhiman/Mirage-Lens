export type Kind = 'receipt' | 'transfer' | 'trade' | 'other'
export type Field = { key: string; label: string; value: string; line: number }
export type Check = {
  title: string
  status: 'match' | 'different' | 'unknown'
  detail: string
  keys: string[]
}
export type Audit = { kind: Kind; fields: Field[]; checks: Check[] }

// The order matters. Longer labels such as "Total debited" precede "Total".
// Only labels, never a number's position or magnitude, establish its meaning.
const definitions = {
  subtotal: ['Subtotal', /sub[\s-]?total|items? total|merchandise total/],
  tax: ['Tax', /sales tax|total tax|tax amount|tax|vat|gst|cgst|sgst|igst/],
  discount: ['Discount', /total discounts?|discounts?|coupon|promo discount/],
  tip: ['Tip', /tip|gratuity/],
  shipping: ['Shipping', /shipping(?: cost| fee)?|delivery(?: charge| fee)?/],
  entryFee: ['Entry fee', /entry fees?|opening fees?/],
  exitFee: ['Exit fee', /exit fees?|closing fees?/],
  fee: [
    'Fee',
    /(?:total |transaction |service |transfer |processing |network |trading |convenience |platform |card |bank )?fees?|service charge|commission/,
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
const moneyFields = new Set<Key>([
  'subtotal',
  'tax',
  'discount',
  'tip',
  'shipping',
  'fee',
  'entryFee',
  'exitFee',
  'amount',
  'total',
  'entry',
  'exit',
  'profit',
])
const numeric = (key: Key) => moneyFields.has(key) || key === 'return' || key === 'quantity'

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

type Source = { value: string; line: number; label: string }
function readLines(text: string) {
  const found = new Map<Key, Source>()
  const conflicts = new Set<Key>()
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
    // Separate adjacent key/value pairs, but keep a table's "Label | value" together.
    for (const segment of clean(line).split(splitLabels)) {
      const item = identify(segment)
      if (!item) continue
      const { key, label } = item
      let value = item.value
      let at = index
      if (!value && lines[index + 1]) {
        const next = clean(lines[index + 1])
        if (!identify(next) && (!numeric(key) || decimal(next, key))) {
          value = next
          at++
        }
      }
      if (key === 'return' && (label.includes('%') || /^(?:\(%\)|%)/.test(value))) {
        value = value.replace(/^(?:\(%\)|%)\s*:?\s*/, '')
        if (value && !value.endsWith('%')) value += '%'
      }
      if (key === 'quantity') value = value.replace(/\s+(?:shares?|units?)$/i, '')
      if (key === 'tax') value = value.replace(/^\(\d+(?:\.\d+)?%\)\s+(?=.)/, '')
      if (/^(?:null|n\/a|unknown|unreadable|hidden|cropped|[+−-]?[$€£₹¥]?[?!]*|—)$/i.test(value))
        value = ''
      if (numeric(key) && /[?…]|\.{2,}/.test(value)) value = ''
      const previous = found.get(key)
      if (previous) {
        // A fee and a commission (or two types of tax) can be separate
        // charges even if they display the exact same amount.
        if (
          ['fee', 'tax', 'discount', 'profit'].includes(key) &&
          previous.label.toLowerCase() !== label.toLowerCase()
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
  return { found, conflicts }
}
function classify(text: string, source: Map<Key, Source>): Kind {
  const has = (...keys: Key[]) => keys.some((k) => source.has(k))
  const trade =
    has('entry', 'exit') ||
    (has('profit', 'return') && has('quantity', 'symbol', 'side')) ||
    /\btrade (?:summary|confirmation|receipt)\b/i.test(text)
  const receipt =
    has('subtotal') ||
    (has('tax', 'discount', 'tip', 'shipping') && has('total')) ||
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

/** Check the transcription as supplied. Never replace an obscured figure with
 * the result of a calculation, even when only one term is missing. */
export function audit(text: string, overrides: Record<string, string> = {}, kind?: Kind): Audit {
  const { found, conflicts } = readLines(text)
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
  const result = { kind: mode, fields, checks }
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
    if (
      mode === 'receipt' &&
      keys.includes('tax') &&
      /\b(?:(?:incl(?:udes?|uding)?\.?|inclusive of)\s+(?:tax|vat|gst)|(?:tax|vat|gst)\s+(?:included|inclusive))\b/i.test(
        text,
      )
    )
      return fail('Tax may be included in the listed price. Check which figures include tax.')
    if (keys.some((k) => ['quantity', 'entry'].includes(k) && n(k) <= 0n))
      return fail('Entry price and quantity must be positive.')
    if (keys.some((k) => !['profit', 'return', 'discount'].includes(k) && n(k) < 0n))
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
  if (mode === 'receipt') {
    const extras: Key[] = ['tax', 'discount', 'tip', 'shipping', 'fee']
    const items = extras.filter(present)
    check('Receipt total', ['subtotal', ...items, 'total'], 'total', () => {
      let numerator = n('subtotal')
      let formula = 'Listed amounts only. ' + value('subtotal')
      for (const key of items) {
        const discount = key === 'discount'
        numerator += discount ? -abs(n(key)) : n(key)
        const item = parsed.get(key)!
        formula += discount
          ? ' − ' + format(rounded(abs(item.n), scale, item.places), item.places, item.currency)
          : ' + ' + value(key)
      }
      return { formula, numerator, denominator: scale }
    })
  } else if (mode === 'transfer') {
    check('Total debited', ['amount', 'fee', 'total'], 'total', () => ({
      formula: 'Amount plus fee. ' + value('amount') + ' + ' + value('fee'),
      numerator: n('amount') + n('fee'),
      denominator: scale,
    }))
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
        q.replace(/\b(?:total amount|amount due)\b/g, ''),
      )
    const pattern = definitions[f.key as Key]?.[1]
    return pattern && new RegExp('\\b(?:' + pattern.source + ')\\b', 'i').test(q)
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
