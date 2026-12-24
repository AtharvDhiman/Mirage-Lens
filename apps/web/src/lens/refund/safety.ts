import type { Instrument } from './types'

const months = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
]

/** Keep dates as calendar days. Date.parse can silently roll 31 November into December. */
function calendar(year: number, month: number, day: number): string | null {
  if (year < 1 || month < 1 || month > 12) return null
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (day < 1 || day > days[month - 1]) return null
  return [
    String(year).padStart(4, '0'),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ].join('-')
}

export function normalizeDate(raw: string): string | null {
  const value = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  const iso = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})$/.exec(value)
  if (iso) return calendar(+iso[1], +iso[3], +iso[4])

  const numeric = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4})$/.exec(value)
  if (numeric) {
    const [, first, , second, year] = numeric
    // A screenshot alone cannot tell us whether 03/04 is March 4 or April 3.
    if (+first <= 12 && +second <= 12 && +first !== +second) return null
    return +first > 12 ? calendar(+year, +second, +first) : calendar(+year, +first, +second)
  }

  const dmy = /^(\d{1,2})[ -]([a-z]{3,9})\.?,?[ -](\d{4})$/.exec(value)
  const mdy = /^([a-z]{3,9})\.?[ -](\d{1,2}),?[ -](\d{4})$/.exec(value)
  if (!dmy && !mdy) return null
  const name = dmy ? dmy[2] : mdy![1]
  const month =
    months.findIndex(
      (m) => m === name || m.slice(0, 3) === name || (name === 'sept' && m === 'september'),
    ) + 1
  return dmy ? calendar(+dmy[3], month, +dmy[1]) : calendar(+mdy![3], month, +mdy![2])
}

// A completed transfer cannot be dated after today. Use a common India
// calendar boundary for these INR documents, irrespective of client zone.
export function futureDate(iso: string) {
  return iso > new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)
}

/** Partial digits can disprove a match, but can never serve as a reference. */
export function destinationEvidence(raw: string): {
  instrument: Instrument
  instrumentHint: string
} {
  const value = raw
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, ' ')
  const instrument: Instrument = /\bcredit ?card\b/.test(value)
    ? 'credit-card'
    : /\bdebit ?card\b/.test(value)
      ? 'debit-card'
      : /\b(?:upi|vpa)\b/.test(value) || value.includes('@')
        ? 'upi'
        : /\b(?:card|visa|mastercard|rupay)\b/.test(value)
          ? 'card'
          : /\b(?:bank|account|acct|a\/?c|imps|neft|rtgs)\b/.test(value) &&
              value !== 'source account'
            ? 'bank'
            : 'unknown'
  const hint =
    /(?:[x*•●·]{2,}|(?:ending(?: in| with)?|last (?:four|4)(?: digits)?)\b[: ]*)\s*(\d{1,4})\b/.exec(
      value,
    )
  return { instrument, instrumentHint: hint?.[1] ?? '' }
}
