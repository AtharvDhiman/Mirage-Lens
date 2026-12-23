import { statuses, type EventStatus, type DateKind } from './types'
import { destinationEvidence } from './safety'

export const money =
  /[+−(-]?\s*(?:₹|INR\b|Rs\.?(?=\s*\d)|rupees?\b)\s*[+−-]?\s*[\d,.?*#…OIlx_]+(?:\))?/gi

// Keep tense, negation, conditions and punctuation intact until the complete
// clause is classified. A heading or an isolated word is not an event.
function phrase(raw: string) {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\bc[\s-]*r[\s-]*e[\s-]*d[\s-]*i[\s-]*t[\s-]*e[\s-]*d\b/g, 'credited')
    .replace(/\b(n[o-]*)[\s-]*o[\s-]*t\b/g, 'not')
    .replace(/\bwi[\s-]*ll\b/g, 'will')
    .replace(/\bpend[\s-]*ing\b/g, 'pending')
}
export function state(raw: string): EventStatus {
  const clause = phrase(raw)
  if (
    /[?？]|\b(?:if|unless|until|whether|never|not|no|non|uncredited|unapproved|isn['’]?t|hasn['’]?t|wasn['’]?t|won['’]?t)\b/.test(
      clause,
    )
  )
    return 'unknown'
  if (/\b(?:credit(?:ed)?|posted)\b/.test(clause)) {
    if (
      /\b(?:reversed|reversal|failed|declined|debited|cancelled|canceled|voided|cashback|estimate[ds]?)\b/.test(
        clause,
      )
    ) {
      if (/^(?:credit reversed|reversed credit|credit reversal|reversal of credit)$/.test(clause))
        return 'reversed'
      return 'unknown'
    }
    if (
      /\b(?:will|should|expected|due|to be|pending|awaiting|scheduled|upcoming|within|in \d+|by (?:\d|mon|tue|wed|thu|fri|sat|sun)|tomorrow|next week)\b/.test(
        clause,
      )
    ) {
      if (/\b(?:has been|was|already|posted|successfully credited)\b/.test(clause)) return 'unknown'
      return 'pending'
    }
    if (/\b(?:might|may|could|would|can|possibly|maybe|can['’]?t)\b/.test(clause)) return 'unknown'
  }
  const s = clause
    .replace(money, ' ')
    .replace(/[|:–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!]$/, '')
  if (statuses.includes(s as EventStatus) && s !== 'posted') return s as EventStatus
  if (
    /^(?:posted credit|credit posted|credited|credit|cr|refund credited|amount credited|received credit)$/.test(
      s,
    )
  )
    return 'posted'
  if (
    /^(?:(?:your |a |the )?(?:refund|amount|transfer|bank account|account)(?: of)? )?(?:has been |was |is now |has successfully been )?(?:successfully )?credited(?: successfully)?(?: to (?:your |the )?(?:bank(?: account)?|card|upi|original payment method))?$/.test(
      s,
    )
  )
    return 'posted'
  if (
    /^(?:initiated|pending|approved|failed|cancelled|reversed) refund$|^refund (?:initiated|pending|approved|failed|cancelled|reversed)$/.test(
      s,
    )
  )
    return s.replace('refund', '').trim() as EventStatus
  if (/^(?:debit|debited|dr)$/.test(s)) return 'debit'
  if (/^(?:paid|payment made|payment successful)$/.test(s)) return 'payment'
  if (s === 'invoiced') return 'invoice'
  if (/^(?:ordered|order placed|order summary)$/.test(s)) return 'order'
  if (/^(?:canceled|voided)$/.test(s)) return 'cancelled'
  if (s === 'reversal') return 'reversed'
  if (/^(?:estimated|estimated refund)$/.test(s)) return 'estimate'
  return 'unknown'
}
export const statusLabel =
  /^(?:status|direction|type|refund status|transaction status|credit status)\b\s*[:=-]?\s*(.*)$/i
const connector =
  /^(?:and|then|later|subsequently|since|now|however|previously|will|be|within|by|in|after|on|tomorrow|unless|if|expected|not|has|been|was|to|yet|may|could|should|would|might|is|but|reversed|failed|cancelled|pending|next|credited|credit|cred|ited)\b|^[?？]/i
const open =
  /\b(?:be|to|will|should|would|may|could|might|is|was|not|no|expected|has|been|yet|if|unless|cred|credit|credited|by|within|in|wi|n|no)[- ]*$/i
export function clauseAt(lines: string[], index: number) {
  const first = lines[index].trim()
  const explicit = statusLabel.exec(first)
  let end = index
  let last = first
  const isSentence =
    /\b(?:will|credited|pending|approved|if|not|debited|reversed|failed|credit|expected|INR|Rs|has|be|was|should|may|might|would|can|could|to|cred)\b|₹/i.test(
      first,
    )
  if (explicit || isSentence) {
    while (end - index < 8 && end + 1 < lines.length) {
      const s = lines[end + 1].trim()
      if (!s || /:/.test(s) || /\b(?:id|ref|balance|amount|invoice|status)\b/i.test(s)) break
      const wrapped = open.test(last) || (explicit && !explicit[1] && end === index)
      if (!wrapped && !connector.test(s)) break
      if (!wrapped && /^(?:credited|credit|pending|cred-?|cred[ -]ited)$/i.test(s)) break
      if (!wrapped && /(?:₹|INR|Rs\.)/i.test(s)) break
      if (
        wrapped &&
        !connector.test(s) &&
        (!/^[-a-z?？]+[.\s!?？-]*$/i.test(s) || /\bcredited[.!]?$/i.test(last))
      )
        break
      last = s
      end++
    }
  }
  // An OCR break can put the qualifier on the preceding line. Keep the
  // money extraction on its own line while carrying that qualifier into
  // status classification, without crossing a reference or another field.
  const preceding =
    lines
      .slice(Math.max(0, index - 3), index)
      .filter(Boolean)
      .at(-1)
      ?.trim() ?? ''
  const prefix =
    /^(?:only )?(?:if|unless|not|no|never|whether|until|expected|estimated|pending|may|might|would|will|could|should|to be|will be|should be|has not been|not yet)[,:-]?$/i.test(
      preceding,
    )
      ? preceding + '\n'
      : ''
  const snippet = prefix + lines.slice(index, end + 1).join('\n')
  const raw = explicit
    ? prefix + [explicit[1], ...lines.slice(index + 1, end + 1)].join('\n').trim()
    : snippet
  const normalized = state(raw)
  const eventCue =
    /(?:₹|\b(?:INR|Rs|credit(?:ed)?|approv(?:ed|al)|debited|debit|reversal|reversed|cancelled|pending|failed|initiated)\b)/i
  const loneCredit = /^(?:credit(?:ed)?|cr)[.!]?$/i.test(phrase(raw))
  const relevant =
    !!explicit ||
    /\bcredited\b/.test(phrase(raw)) ||
    (normalized !== 'unknown' && !/^(?:payment|order|invoice)$/i.test(raw)) ||
    (eventCue.test(raw) &&
      /\b(?:credit(?:ed)?|not|never|posted|uncredited|processed|success|pending)\b/i.test(raw) &&
      !/^(?:pending|upcoming|expected|recent) (?:refunds|transactions|payments|credits)\b/i.test(
        raw,
      ))
  return { raw, snippet, end, relevant, lone: !explicit && loneCredit }
}

export function dateField(text: string) {
  const labelled =
    /^(?:(statement(?: issue)?|issued?|order(?:ed)?|eta|expected(?: credit)?|estimated|promise[d]?|due|approv(?:al|ed)|posted|posting|credit(?:ed)?|transaction|initiated|initiation|reversal|reversed)\s*)?(?:date\b|on\b|at\b|:)\s*:?\s*(.+)$/i.exec(
      text,
    )
  const bare = /^(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})$/.exec(text)
  if (!labelled && !bare) return
  const label = labelled?.[1]?.toLowerCase() ?? ''
  const kind: DateKind = /statement|issue/.test(label)
    ? 'statement'
    : /order/.test(label)
      ? 'order'
      : /eta|estimate|promise|due|expected/.test(label)
        ? 'promise'
        : /approv/.test(label)
          ? 'approval'
          : /post|credit/.test(label)
            ? 'posting'
            : /initiat/.test(label)
              ? 'initiation'
              : /revers/.test(label)
                ? 'reversal'
                : 'event'
  const raw = labelled?.[2] ?? bare![1]
  return { kind, raw }
}

export function ambiguousInstrument(raw: string) {
  const text = raw.replace(/-/g, ' ')
  return (
    (/\bupi\b/i.test(text) && /\b(?:card|visa|mastercard|rupay)\b/i.test(text)) ||
    (/\bdebit\b/i.test(text) && /\bcredit\b/i.test(text)) ||
    (/\bvoucher\b/i.test(text) && destinationEvidence(raw).instrument !== 'unknown')
  )
}
export function sameInstrument(one: string, other: string) {
  const a = destinationEvidence(one),
    b = destinationEvidence(other)
  return (
    a.instrument === b.instrument &&
    (!a.instrumentHint || !b.instrumentHint || a.instrumentHint === b.instrumentHint)
  )
}
