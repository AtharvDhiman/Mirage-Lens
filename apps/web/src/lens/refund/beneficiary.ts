import type { Beneficiary, RefundEvent } from './types'
import { destinationEvidence } from './safety'

type Provenance = Pick<Beneficiary, 'source' | 'line' | 'endLine' | 'confidence'>

const method =
  /^(?:bank(?:\s+(?:account|acct|a\/?c))?|account|acct|a\/?c|(?:credit\s+|debit\s+)?card|visa|mastercard|rupay|imps|neft|rtgs|upi|vpa)\b/i
const account = /^(?:bank\s+)?(?:account|acct|a\/?c)(?:\s+(?:number|no\.?|id))?\b/i
const receiver = /^(?:beneficiary|recipient|payee)(?:['’]s)?(?:\s*[:=-]\s*|\s+|$)/i
const otherRole =
  /^(?:payer|sender|merchant|support|contact|from|customer service|helpline|payment address)\b/i
// Do not strip "id" from idrose@bank, or "no" from no-dot@bank.
const identifier = /^(?:(?:id|number|no\.?|address|handle)(?=\s|[:=#])\s*)?(?:[:=#]\s*)?/i
const stars = /(?:[xX*•●·#?_…■]+|\.{2,})/g
const suffix = /^(?:ending(?:\s+(?:in|with))?|last\s+(?:four|4)(?:\s+digits)?)\b\s*:?\s*/i
const vpa = /^[A-Za-z0-9]+(?:[._+-][A-Za-z0-9]+)*@[A-Za-z][A-Za-z0-9]*(?:[.-][A-Za-z0-9]+)*$/

// A separate "To Account" or "Receiver UPI ID" field refines a method-only
// destination. Keep its own source line. Ignore unrelated "To"/"Receiver"
// prose, and never strip a role-like prefix from a literal UPI address.
function recipientLabel(text: string) {
  if (vpa.test(text)) return
  const named = receiver.exec(text)
  if (named) return named
  const directed = /^(?:to|receiver(?:['’]s)?)(?:\s*[:=-]\s*|\s+)/i.exec(text)
  if (!directed) return
  const body = text.slice(directed[0].length)
  if (account.test(body) || /^(?:upi|vpa)\b/i.test(body) || vpa.test(body)) return directed
}

// Accept only a labelled method or a beneficiary line. A UTR, an order,
// sender, merchant contact and amount are never a destination number.
export function destinationLine(s: string, next: string[] = []) {
  if (otherRole.test(s) || /^destination\s+id\b/i.test(s)) return
  const explicit =
    /^(?:destination|refund destination|refund to|refund account|payment method|method|channel)\b\s*(?:[:=|-]\s*|\s+|$)/i.exec(
      s,
    )
  const field = s.slice(explicit?.[0].length ?? 0).trim()
  const name = recipientLabel(field)
  const body = field.slice(name?.[0].length ?? 0).trim()
  if (
    !explicit &&
    !name &&
    !/^(?:(?:bank\s+)?(?:account|acct|a\/?c)(?:\s+(?:number|no\.?))?|upi\s+(?:id|address|handle)|vpa)(?:\s*[:=#]\s*|\s+(?=[\dx*•]|ending\b)|\s+(?=[A-Za-z0-9_.+-]+@))/i.test(
      body,
    )
  )
    return
  if (otherRole.test(body) && !explicit) return
  const prefix =
    (explicit && /^refund account/i.test(explicit[0])) ||
    (name && !body.includes('@') && /^[0-9*•x]/i.test(body))
      ? 'Bank account '
      : ''
  let value = prefix + body
  let extra = 0
  // Only join a short run of adjacent, unlabelled fragments. No arbitrary
  // line following a beneficiary can donate digits to the account number.
  for (const part of next.slice(0, 3)) {
    const fragment = part.trim()
    if (!fragment) break
    if (!value && (method.test(fragment) || vpa.test(fragment))) value = fragment
    else if (
      (account.test(value) || /^(?:bank|(?:credit |debit )?card)\b/i.test(value)) &&
      /^(?:\d|[•●*x#])(?:[\d•●*x# ?-]{0,34})$/i.test(fragment) &&
      !/^\d{4}-\d\d-\d\d$/.test(fragment)
    )
      value += ' ' + fragment
    else if (
      /^(?:upi|vpa)\b/i.test(value) &&
      (vpa.test(fragment) ||
        (/[@._+-]$/.test(value) && /^[a-z0-9._+-]+$/i.test(fragment)) ||
        /^@[a-z][a-z0-9.-]+$/i.test(fragment))
    )
      value += (/[@._+-]$/.test(value) || fragment.startsWith('@') ? '' : ' ') + fragment
    else break
    extra++
  }
  if (!value) return { value: '?', extra }
  return { value, extra }
}

export function identity(raw: string, origin: Partial<Provenance> = {}): Beneficiary {
  let text = raw.trim().replace(/\s+/g, ' ')
  const role = otherRole.test(text) ? 'ambiguous' : 'recipient'
  text = text.slice(recipientLabel(text)?.[0].length ?? 0)
  const { instrument } = destinationEvidence(text)
  const initial: Beneficiary = {
    kind: 'uncertain',
    role,
    instrument,
    source: origin.source ?? 'ocr',
    line: origin.line ?? -1,
    endLine: origin.endLine ?? origin.line ?? -1,
    confidence: origin.confidence ?? null,
    value: '',
    visible: [],
  }
  if (
    role === 'ambiguous' ||
    text.length > 160 ||
    /\b(?:or|and|phone|mobile|support|contact)\b/i.test(text)
  )
    return initial
  if (instrument === 'unknown') {
    if (
      /^(?:original(?: (?:payment )?(?:source|method|mode))?|source account|(?:gift |store )?voucher|store credit|gift card)$/i.test(
        text,
      )
    )
      return { ...initial, kind: 'generic' }
    return initial
  }
  const rest = vpa.test(text) ? text : text.replace(method, '').trim()
  if (!rest && !text.includes('@')) return { ...initial, kind: 'generic' }
  const payload = rest.replace(identifier, '').trim()
  if (!payload || payload.length > 128) return initial
  if (instrument === 'upi') {
    if (!vpa.test(payload) || /x{3}/i.test(payload)) return initial
    return {
      ...initial,
      kind: 'full',
      value: payload,
      visible: [...payload].map((char, offset) => ({ edge: 'start', offset, char })),
    }
  }
  const partial = suffix.test(payload)
  const digits = payload.replace(suffix, '').trim()
  if (!digits || /^-|-$|--/.test(digits)) return initial
  const value = digits.replace(/[ -]/g, '').replace(stars, '*')
  if (!/^[\d*]{1,34}$/.test(value) || !/\d/.test(value)) return initial
  if (!partial && !value.includes('*') && value.length > 4)
    return {
      ...initial,
      kind: 'full',
      value,
      visible: [...value].map((char, offset) => ({ edge: 'start', offset, char })),
    }
  // A star run can hide any number of digits. Align only the visible
  // prefix and suffix. Never compare the interior with a guessed offset.
  const prefix = partial || !value.includes('*') ? '' : value.split('*')[0]
  const end = value.split('*').at(-1)!
  const visible: Beneficiary['visible'] = []
  for (let i = 0; i < prefix.length; i++)
    visible.push({ edge: 'start', offset: i, char: prefix[i] })
  for (let i = 0; i < end.length; i++)
    visible.push({ edge: 'end', offset: i, char: end[end.length - 1 - i] })
  return { ...initial, kind: 'masked', value, visible }
}

export const visualReview =
  'VisionPsy2 alone may omit an account. Check both recipients and amounts against the originals. Confirm those fields and the posting ID on every credit.'
export const destinationMismatch =
  'The refund destinations differ. Show the approval and a posting to the same recipient.'
export const destinationUnclear =
  'Show a clearer approval and posting with the full recipient account or UPI address on each.'
export const destinationEdited =
  'The destination differs from the source. Replace the page with a clearer original to resolve it.'

function comparePositions(a: Beneficiary, b: Beneficiary) {
  return a.visible.some(({ edge, offset, char }) => {
    const other =
      b.kind === 'full'
        ? b.value.at(edge === 'start' ? offset : -1 - offset)
        : b.visible.find((p) => p.edge === edge && p.offset === offset)?.char
    return other !== undefined && other !== char
  })
}

export function compatibleFields(a: string, b: string) {
  const left = identity(a),
    right = identity(b)
  if (left.instrument !== right.instrument) return false
  if (left.kind === 'generic' || right.kind === 'generic') return true
  return left.kind === right.kind && left.value === right.value && left.kind !== 'uncertain'
}

export function recipientIssue(a: RefundEvent, b: RefundEvent): string {
  const left = a.beneficiary,
    right = b.beneficiary
  if (
    a.instrument &&
    b.instrument &&
    a.instrument !== 'unknown' &&
    b.instrument !== 'unknown' &&
    a.instrument !== b.instrument
  )
    return destinationMismatch
  if (a.destinationId && b.destinationId && a.destinationId !== b.destinationId)
    return destinationMismatch
  if (!!a.destinationId !== !!b.destinationId) return destinationUnclear
  if ((left && left.kind === 'uncertain') || (right && right.kind === 'uncertain'))
    return destinationUnclear
  if ((!left || left.kind === 'generic') && (!right || right.kind === 'generic')) return ''
  if (!left || !right || left.kind === 'generic' || right.kind === 'generic')
    return destinationUnclear
  if (
    left.instrument !== right.instrument ||
    comparePositions(left, right) ||
    comparePositions(right, left)
  )
    return destinationMismatch
  if (left.kind !== 'full' || right.kind !== 'full') return destinationUnclear
  return left.value === right.value ? '' : destinationMismatch
}

// Only for local display. No original or partial value goes into a report.
export function redactedRecipient(e: RefundEvent) {
  const item = e.beneficiary
  const name =
    item && item.instrument !== 'unknown'
      ? item.instrument === 'upi'
        ? 'UPI'
        : item.instrument.replace('-', ' ')
      : e.destination
  if (!item || item.kind === 'generic') return name + ' · method only'
  if (item.kind === 'uncertain') return name + ' · unclear recipient'
  if (item.instrument === 'upi')
    return (
      'UPI · ' +
      item.value
        .split('@')
        .map((part) => (part.length > 2 ? part[0] + '•••' : '•••'))
        .join('@')
    )
  const tail = item.value.split('*').at(-1) ?? ''
  return name + ' · ••••' + (tail.length > 2 ? tail.slice(-2) : '')
}
