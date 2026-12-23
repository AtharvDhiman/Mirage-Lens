import { difference, type Audit } from './audit'
import { aligned } from './safety'
import { privateKeys, verdict } from './investigation'

export function reconcile(
  a: Audit,
  b: Audit,
  confirmed: boolean,
  edits: Record<string, string> = {},
) {
  // Keep an input mounted when its last character is deleted. Blank optional
  // defaults, such as a tip that neither reader saw, need no comparison.
  const required = new Set([...a.checks, ...b.checks].flatMap((c) => c.keys))
  const rows = aligned(a, b).filter(
    (r) => r.value || r.second || required.has(r.key) || Object.hasOwn(edits, r.key),
  )
  const identity = rows.filter(
    (r) =>
      ['reference', 'recipient', 'sender', 'date', 'symbol', 'merchant'].includes(r.key) &&
      r.diff === 'Check',
  )
  const compared = rows.filter((r) => !privateKeys.has(r.key))
  const changes = compared.filter((r) => r.diff === 'Check')
  const unknown =
    compared.some((r) => r.diff === 'Unresolved') ||
    !compared.length ||
    [a, b].some((d) => !d.checks.length || d.checks.some((c) => c.status === 'unknown'))
  const incompatible = a.kind !== b.kind || a.kind === 'other'
  const title = incompatible
    ? 'Check document types'
    : identity.length
      ? 'Check transaction details'
      : !confirmed
        ? 'Confirm the same record'
        : changes.length
          ? changes.length + (changes.length === 1 ? ' figure differs' : ' figures differ')
          : unknown
            ? 'Incomplete comparison'
            : [a, b].some((d) => verdict(d).tone !== 'match')
              ? 'Same figures, arithmetic differs'
              : 'Compared figures agree'
  const reason = incompatible
    ? 'Select two receipts, two transfers or two trade summaries.'
    : identity.length
      ? 'Conflicting ' +
        identity.map((r) => r.label).join(', ') +
        '. Check for unrelated records before comparing.'
      : !confirmed
        ? 'Check the references and dates yourself. Matching numbers alone cannot link two records.'
        : unknown
          ? 'Some fields are missing or unclear. Treat differences as provisional.'
          : 'Change shows B minus A. Amounts from different currencies are never subtracted.'
  const blocked = incompatible || !!identity.length
  return {
    title,
    reason,
    blocked,
    unknown,
    rows: rows.map((r) => ({
      ...r,
      delta: confirmed && !blocked ? difference(r.key, r.value, r.second) : undefined,
    })),
  }
}

export type PairInfo = {
  source: string
  result: Audit
  edits: Record<string, string>
  example: boolean
  original: Audit
}
export function pairReport(a: PairInfo, b: PairInfo, confirmed: boolean) {
  const review = reconcile(a.result, b.result, confirmed, b.edits)
  const showChanges = confirmed && !review.blocked
  // Whitelist redacted values. No free-form OCR, annotations or identifiers.
  function value(input?: string) {
    if (!input) return 'Unknown'
    const tokens = input.trim().toUpperCase()
    return /^(?:LONG|SHORT|BUY|SELL|(?:[+−-]?\s*(?:USD|INR|EUR|GBP|CAD|AUD|JPY|[$€£¥₹])?\s*[+−-]?\s*[0-9][0-9., ]*%?))$/.test(
      tokens,
    )
      ? tokens
      : 'Withheld'
  }
  const describe = (item: PairInfo) =>
    [
      item.example ? 'Fictional example' : 'Local image',
      item.source,
      item.result.kind,
      verdict(item.result).title,
    ].join(' / ')
  const before = (item: PairInfo, key: string) =>
    Object.hasOwn(item.edits, key)
      ? showChanges
        ? ' (edited from ' + value(item.original.fields.find((f) => f.key === key)?.value) + ')'
        : ' (edited)'
      : ''
  return [
    'MIRAGE LENS     /     TWO SCREENSHOTS',
    review.title,
    review.reason,
    'A   ' + describe(a),
    'B   ' + describe(b),
    'Same record confirmed by reviewer: ' + (showChanges ? 'Yes' : 'No'),
    '',
    'Field   /   A   /   B   /   Change (B minus A)',
    ...review.rows
      .filter((r) => !privateKeys.has(r.key))
      .map((r) =>
        [
          r.label,
          value(r.value) + before(a, r.key),
          value(r.second) + before(b, r.key),
          showChanges ? (r.delta ?? r.diff) : 'Unconfirmed',
        ].join('   /   '),
      ),
    '',
    'Names, dates, IDs, images and original text omitted. Arithmetic does not establish authenticity or confirm a payment.',
  ].join('\n')
}
