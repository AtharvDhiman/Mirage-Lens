// Parse one complete field. The caller must preserve any clipped edge, second
// currency or unreadable digit as an issue, even if another reader guessed it.
const amount =
  /^([+−-]?)\s*(₹|inr|rs\.?|rupees?)?\s*([+−-]?)\s*(\d+|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d?(?:,\d{2})+,\d{3})(?:\.(\d{2}))?\s*(₹|inr|rs\.?|rupees?)?$/i

/** Signed integer paise. Bare numbers and incomplete decimals have no value. */
export function parseMoney(text: string): number | null {
  if (typeof text !== 'string' || text.length > 96 || /[\r\n\u2028\u2029]/.test(text)) return null
  const token = text.trim()
  const brackets = token.startsWith('(') && token.endsWith(')')
  const match = amount.exec(brackets ? token.slice(1, -1).trim() : token)
  if (!match) return null
  const [, before, prefix, after, whole, fraction = '00', suffix] = match
  if (!!prefix === !!suffix || [before, after, brackets].filter(Boolean).length > 1) return null
  const magnitude = BigInt(whole.replaceAll(',', '') + fraction)
  if (magnitude > BigInt(Number.MAX_SAFE_INTEGER)) return null
  return Number(brackets || /[−-]/.test(before + after) ? -magnitude : magnitude)
}

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

/** Keep the paise separate even when the total is near MAX_SAFE_INTEGER. */
export function formatMoney(paise: number): string {
  if (!Number.isSafeInteger(paise)) return 'Unknown'
  const value = BigInt(Math.abs(paise))
  const fraction = value % 100n
  const cents = fraction ? '.' + fraction.toString().padStart(2, '0') : ''
  return (paise < 0 ? '−₹' : '₹') + rupees.format(value / 100n) + cents
}
