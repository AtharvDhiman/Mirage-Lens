import type { Region, TextLine } from '../ocr'
import { destinationEvidence, normalizeDate } from './safety'
import {
  compatibleFields,
  destinationLine,
  identity as recipientIdentity,
  destinationEdited,
  destinationUnclear,
} from './beneficiary'
import {
  ambiguousInstrument,
  clauseAt,
  dateField,
  money,
  sameInstrument,
  state,
  statusLabel,
} from './clauses'
import { header, rowCells, rowIdentity, rowLayout, type Header } from './layout'
import { parseMoney } from './money'
import {
  eventSchema,
  ids,
  statuses,
  type Changes,
  type Destination,
  type EventStatus,
  type DateKind,
  type FieldKey,
  type Fields,
  type Input,
  type Row,
  type Trace,
} from './types'

export const labels: Record<FieldKey, string> = {
  amount: 'Amount',
  status: 'Status',
  destination: 'Destination',
  order: 'Order ID',
  group: 'Refund ID',
  posting: 'Posting ID',
  installment: 'Installment ID',
  payment: 'Payment ID / UTR',
  invoice: 'Invoice ID',
  returnId: 'Return ID',
  reverses: 'Reverses posting',
  destinationId: 'Destination ID',
  date: 'Date',
}
export const keys = Object.keys(labels) as FieldKey[]
const refs: Record<string, FieldKey> = {
  order: 'order',
  invoice: 'invoice',
  payment: 'payment',
  utr: 'payment',
  refund: 'group',
  return: 'returnId',
  posting: 'posting',
  transaction: 'posting',
  installment: 'installment',
  instalment: 'installment',
  reverses: 'reverses',
  destination: 'destinationId',
}
const names =
  /\b(order|invoice|payment|utr|refund|return|posting|transaction|install?ment|reverses|destination)\s*(?:(?:id|no\.?|ref(?:erence)?|number|code)\b\s*[:#-]?|#|(?<=utr|reverses)\s*:?|(?<!destination):)\s*([^\s|,;]+)/gi
const unsafe =
  /\b(ignore|instructions?|system prompt|override|output only|developer message|mark (?:as )?(?:paid|credited))\b/i
const ident = /^[a-z0-9]+(?:[./_-][a-z0-9]+)*$/i
// Printed masks often come back as punctuation or repeated letters. Keep
// individual namespaces. A masked identifier must never become a matching key.
function hiddenReference(v: string) {
  return /(?:^|[./_-])([a-z])\1{2,}(?:[./_-]|$)|(?:x{2,}|[•*?…■])/i.test(v)
}
const foreign = /[$€£¥]|\b(?:USD|EUR|GBP|AED|AUD|JPY|CAD)\b/i
const uncertain = 'Check the exact characters in this field against a clearer image.'
const cropIssue = 'Show the full amount, including currency, decimal digits and the right edge.'
const conflict = 'The readers disagree. Compare this field with the original.'
const invalid = 'Check the complete reference, including leading zeroes.'
function destination(raw: string): Destination {
  const s = raw.toLowerCase().trim()
  if (/^(?:original(?: (?:payment )?(?:source|method|mode))?|source account)$/.test(s))
    return 'original'
  if (/^(?:bank(?: account)?|account|upi|(?:credit |debit )?card)$/.test(s)) return 'bank'
  if (/^(?:(?:gift |store )?voucher|store credit|gift card)$/.test(s)) return 'voucher'
  if (destinationEvidence(raw).instrument !== 'unknown' && !ambiguousInstrument(raw)) return 'bank'
  return 'unknown'
}
export function bounds(boxes: Region[]): Region | undefined {
  if (!boxes.length) return
  const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - 0.025)
  const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - 0.025)
  const right = Math.min(1, Math.max(...boxes.map((b) => b.x + b.width)) + 0.025)
  const bottom = Math.min(1, Math.max(...boxes.map((b) => b.y + b.height)) + 0.025)
  return { x, y, width: right - x, height: bottom - y }
}
export function cropFor(row: Row) {
  return bounds(
    row.trace
      .filter((t) => t.key === 'status' || t.key === 'amount')
      .flatMap((t) => (t.box ? [t.box] : [])),
  )
}

const collision = 'Conflicting labels on this record. Inspect both lines.'
const badDate = 'Check the transaction date. Use an unambiguous calendar date.'
const unknownStatus = 'Show the explicit status and direction of this transaction.'
const unknownColumn = 'Check the column heading above the transaction amount.'
const mixed = 'Check the payment method and visible account ending on this row.'
type Field = {
  value: string
  line: number
  endLine?: number
  problem?: string
  box?: Region
  snippet?: string
  weak?: boolean
}
type Block = Partial<Record<FieldKey, Field>> & {
  indices: number[]
  blocked?: string
  layout: NonNullable<Row['layout']>
  dateKind?: DateKind
  badge?: boolean
}
const blank = (): Block => ({ indices: [], layout: rowLayout() })
function normalized(key: FieldKey, value: string) {
  if (key === 'amount') return parseMoney(value)
  if (key === 'status') return state(value)
  if (key === 'destination') return destination(value)
  if (key === 'date') return value ? (normalizeDate(value) ?? '') : ''
  return value.trim()
}
function agrees(k: FieldKey, a: string, b: string) {
  return (
    normalized(k, a) === normalized(k, b) &&
    (k !== 'destination' || (sameInstrument(a, b) && compatibleFields(a, b)))
  )
}
function referenceProblem(value: string) {
  return !ident.test(value) || value.length > 96 || hiddenReference(value)
}
const removeLabels =
  /\s+(?=(?:(?:order|invoice|posting|refund|payment|return|transaction|instal{1,2}ment|destination)\s+(?:id|ref)|(?:credit |refund |transaction )?status|direction|amount|balance|destination|reverses|(?:(?:approval|posting|reversal|statement|order|initiation|(?:upi |bank |card )?transaction) )?date)\s*:)/i
function blocks(raw: string, locations?: TextLine[], model = false, maskedLines: number[] = []) {
  const original = raw
    .slice(0, 15999)
    .split(/\r?\n/)
    .slice(0, 256)
    .map((s) =>
      s
        .replace(/^\*\*([A-Za-z][A-Za-z ]+:?)\*\*(?=\s|:|$)/, '$1')
        .trim()
        .slice(0, 512),
    )
  const sourceLines: number[] = []
  const lines = original.flatMap((text, n) => {
    const parts =
      unsafe.test(text) || !/^[^:]+:.+\s+\w[\w ]*:/.test(text) ? [text] : text.split(removeLabels)
    parts.forEach(() => sourceLines.push(n))
    return parts
  })
  const delimited = model && lines.filter((t) => /\S\s+\?$/.test(t)).length > 1
  const list: Block[] = []
  let b = blank(),
    context = blank()
  let table: Header | undefined
  const copyContext = (source = context): Block => {
    const copy = blank()
    for (const k of [
      'order',
      'group',
      'payment',
      'destination',
      'destinationId',
      'invoice',
    ] as const) {
      if (source[k]) copy[k] = { ...source[k] }
    }
    return copy
  }
  function next(share = false) {
    if (b.indices.length) list.push(b)
    b = share ? copyContext() : blank()
  }
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i].replace(/^\s*[-•]\s+(?=[a-z])/i, '').trim()
    if (!text) continue
    const source = locations?.[sourceLines[i]]
    // Some transcriptions separate each field with a spaced "?". Keep the
    // observation weak, and never remove a mask attached to a number or ID.
    const weak = delimited && !/:\s+\?$/.test(text) && /\s+\?$/.test(text)
    const clean = weak ? text.slice(0, -1).trimEnd() : text
    // A compact model format can name two fields while repeating just one.
    const s = model ? clean.replace(/^amount and status\s*:\s*/i, '') : clean
    if (unsafe.test(s)) {
      b.blocked = 'This row contains instructions. Inspect the original record.'
      b.indices.push(i)
      continue
    }
    if (model && !/\d/.test(s) && /[:=]\s*(?:none|n\/a|null|unclear|unknown)$/i.test(s)) continue
    const heading = header(s, source)
    if (heading) {
      if (b.amount || b.posting) next()
      else if (b.indices.length) context = b
      b = copyContext()
      table = heading
      continue
    }
    if (table && /\b(?:status|destination|posting id|refund id|order id|amount)\s*:/i.test(s))
      table = undefined
    const tabular = table && /\d/.test(s)
    const namesHere = [...s.matchAll(names)]
    const posting = namesHere.some((m) => refs[m[1].toLowerCase()] === 'posting')
    const repeated = namesHere.some(
      (m) => b[refs[m[1].toLowerCase()]] && /^(?:order|refund)$/i.test(m[1]),
    )
    if (tabular && b.indices.length) next(true)
    else if (b.amount && posting && b.posting) next(true)
    else if (b.amount && b.status && repeated) next()
    else if (!model && b.amount && b.status && /^amount\s*:/i.test(s)) next()
    if (posting && !b.posting && !b.status && !b.amount) context = copyContext(b)
    b.indices.push(i)
    const put = (k: FieldKey, value: string, problem?: string, box?: Region, snippet?: string) => {
      const v = value.trim()
      if (!v && k !== 'status') return
      const prior = b[k]
      const refine =
        prior &&
        k === 'destination' &&
        !prior.problem &&
        recipientIdentity(prior.value).kind === 'generic' &&
        recipientIdentity(v).kind !== 'generic' &&
        compatibleFields(prior.value, v)
      if (prior && !refine) {
        // The model occasionally repeats a money field without a currency.
        // This is only an echo inside a record with its own reference, and only
        // when it repeats the already complete, currency-bearing text verbatim.
        if (
          model &&
          k === 'amount' &&
          (b.posting || b.group) &&
          parseMoney(prior.value) !== null &&
          (/^\?$/.test(v) || prior.value.replace(/^(?:INR|Rs\.?|₹)\s*/i, '') === v)
        )
          return
        if (model && v === '?') return
        if (!agrees(k, prior.value, v)) prior.problem = collision
        else if (problem) prior.problem ??= problem
        return
      }
      const region = box ?? source?.box
      const cut = region && (region.x + region.width > 0.996 || region.x < 0.002)
      const faded = source && source.confidence < 65
      if (k === 'amount' && maskedLines.includes(sourceLines[i])) problem = cropIssue
      if (k === 'destination' && ambiguousInstrument(v)) problem = mixed
      b[k] = {
        value: v,
        line: i,
        box,
        weak,
        snippet,
        problem:
          problem || (cut ? (k === 'amount' ? cropIssue : invalid) : faded ? uncertain : undefined),
      }
    }
    if (tabular && table) {
      b.layout = rowLayout(table.raw)
      const { cells, unresolved } = rowCells(table, s, source)
      if (!cells) {
        b.blocked = unknownColumn
        continue
      }
      let count = 0
      for (const cell of cells) {
        const { name, value, box } = cell
        const warning = (cell.confidence ?? 100) < 65 ? uncertain : undefined
        if (name === 'balance') {
          b.layout.balance = value
          b.layout.excluded!.push('Running balance is not a transfer.')
        } else if (name === 'credit' || name === 'debit' || name === 'amount') {
          count++
          b.layout.amountColumn = name
          if (name !== 'amount') {
            b.layout.direction = name
            put('status', name, table.weak ? uncertain : undefined, box)
          }
          put('amount', value, warning, box)
        } else if (name === 'status' || name === 'destination' || name === 'date')
          put(name, value, warning, box)
        else if (refs[name])
          put(refs[name], value, referenceProblem(value) ? invalid : warning, box)
      }
      if (unresolved) {
        b.layout.direction = 'unknown'
        put('status', '', unknownColumn)
      }
      if (count !== 1 || (table.columns.some((c) => c.name === 'balance') && !b.layout.balance))
        b.blocked = unknownColumn
      continue
    }
    for (const [, name, value] of namesHere) {
      const k = refs[name.toLowerCase()]
      if (referenceProblem(value)) put(k, value, invalid)
      else if (
        !/^(?:approved|pending|credited|bank|initiated|processed|original|estimate|failed|INR|payment|return|status|page)$/i.test(
          value,
        )
      )
        put(k, value)
    }
    // Strip only known date qualifiers. Do not parse the original purchase
    // or statement date as the time of the later refund credit.
    const date = dateField(
      s
        .replace(
          /^(?:(?:original\s+)?(?:purchase|payment|sale|order)(?:\s+transaction)?|original\s+transaction)\s+(?=date\b|on\b)/i,
          'order ',
        )
        .replace(
          /^(?:upi|bank|neft|rtgs|imps|card)\s+(?=(?:transaction|posting|credit(?:ed)?|reversal)\s+(?:date\b|on\b))/i,
          '',
        ),
    )
    if (date) {
      if (['statement', 'order', 'promise'].includes(date.kind)) {
        b.layout.excluded!.push(date.kind + ' date is not the transaction date.')
      } else {
        b.dateKind = date.kind
        put('date', date.raw, normalizeDate(date.raw) ? undefined : badDate)
      }
      continue
    }
    const dest = destinationLine(s, lines.slice(i + 1, i + 4))
    if (dest) {
      const parts = locations?.slice(sourceLines[i], sourceLines[i + dest.extra] + 1) ?? []
      const unclear = parts.some(
        (l) => l.confidence < 65 || l.box.x < 0.002 || l.box.x + l.box.width > 0.996,
      )
      const region = dest.extra ? bounds(parts.map((l) => l.box)) : undefined
      put(
        'destination',
        dest.value,
        unclear ? destinationUnclear : undefined,
        region,
        lines.slice(i, i + dest.extra + 1).join('\n'),
      )
      if (b.destination?.line === i) b.destination.endLine = i + dest.extra
      for (let j = 0; j < dest.extra; j++) b.indices.push(++i)
    } else if (!/^(?:payer|merchant|phone|contact|sender|support)\b/i.test(s)) {
      const to = s.match(
        /\b(?:to|destination:?) (?:a |the |your )?((?:bank(?: account)?|original payment method|store credit|voucher|upi|(?:credit |debit )?card)\b.*)$/i,
      )
      if (to) put('destination', to[1])
    }
    if (
      /\b(?:not (?:yet )?(?:credited|approved)|do not count|masked|redacted|obscured|illegible)\b/i.test(
        s,
      )
    )
      b.blocked = 'Check the negative wording or obscured part of this record.'
    if (dest || namesHere.length) continue
    const balance = s.match(/\b(?:running |available |closing )?balance\b\s*[:=]?\s*(.+)$/i)?.[1]
    if (balance) {
      b.layout.balance = balance
      b.layout.excluded!.push('Running balance is not a transfer.')
    }
    if (
      /^(?:closing |opening |available |running )?(?:balance|fee|fees|price|tax|subtotal|interest|discount|shipping|service charge|item value|total paid|return(?:ed)? item|product|goods|item|purchase|list price|cashback|paid amount|expected refund|estimate)\b/i.test(
        s,
      )
    )
      continue
    if (/^invoice(?: summary| details)?$/i.test(s)) {
      put('status', 'invoice')
      continue
    }
    const clause = clauseAt(lines, i)
    const labelled = statusLabel.test(s)
    // Titles supply no payment status. In particular, a section named
    // “Credit advice” cannot override the explicit status below it.
    if (
      !labelled &&
      !b.posting &&
      !b.order &&
      !b.group &&
      !b.amount &&
      !b.status &&
      /^(?:credit|debit|refund|payment|transaction|pending|recent) (?:advice|summary|history|details|records|transactions|refunds|activity|statement)$/i.test(
        s,
      )
    )
      continue
    if (clause.relevant) {
      const value = weak && clause.end === i ? clause.raw.replace(/\s+\?$/, '') : clause.raw
      const snippet = clause.snippet
      const reason = clause.lone
        ? 'A lone credit word needs a visible status label or transaction clause.'
        : state(value) === 'unknown' && value
          ? 'The wording does not establish a completed transaction.'
          : undefined
      if (labelled && !value) b.badge = true
      put('status', value, reason, undefined, snippet)
    }
    if (!labelled) {
      const part = s.split(/\b(?:running |available |closing )?(?:balance|fee|tax)\b/i)[0]
      const amount = part.match(
        /^(?:(?:approved|transaction|credit|debit|refund|payment|posted|credited|approved refund) )?(?:amount|value|total)\s*[:=]?\s*(.+)$/i,
      )?.[1]
      const values = part.match(money)
      if (
        amount &&
        (!values || values.length === 1) &&
        (!clause.relevant || parseMoney(amount) !== null)
      )
        put('amount', amount)
      else if (values?.length === 1) {
        const extra = part.slice(part.indexOf(values[0]) + values[0].length)
        put('amount', values[0], /^\s*(?:[.?,*#_…\d]|[a-z]\d)/i.test(extra) ? cropIssue : undefined)
      } else if (values?.length) b.blocked = 'Separate the transaction amounts on this row.'
      if (foreign.test(part) && !amount)
        b.blocked = 'Check the transaction currency on the original.'
    }
    if (clause.relevant) {
      while (i < clause.end) b.indices.push(++i)
    }
  }
  next()
  if (!list.length) list.push(b)
  if (
    list.length > 16 ||
    raw.length > 15999 ||
    raw.split('\n').length > 256 ||
    lines.some((l) => l.length === 512)
  ) {
    list.splice(15)
    list.push({ ...blank(), blocked: 'The record was truncated. Show a smaller section.' })
  }
  return { list, lines, sourceLines, original }
}

const fields = (b?: Block) =>
  Object.fromEntries(keys.filter((k) => b?.[k]).map((k) => [k, b![k]!.value])) as Fields

// Unique bidirectional assignment. A missing posting ID can still identify
// one row if independent references and its direction agree. Never associate
// rows on amount alone, adjacency or the model's claimed position.
function align(rows: Block[], observations: Block[]) {
  const pairs = new Map<Block, Block>()
  const holds = new Map<Block, string>()
  if (!observations.length) return { pairs, holds }
  if (rows.length === 1 && observations.length === 1) {
    pairs.set(rows[0], observations[0])
    return { pairs, holds }
  }
  const candidates = (b: Block, v: Block) => {
    if (v.posting && b.posting) return v.posting.value === b.posting.value
    const anchor = (['order', 'group', 'payment', 'installment'] as const).some(
      (k) => v[k] && v[k]?.value === b[k]?.value,
    )
    return (
      anchor &&
      !!v.status &&
      !!b.status &&
      state(v.status.value) !== 'unknown' &&
      state(v.status.value) === state(b.status.value)
    )
  }
  const available = new Set(observations)
  for (const b of rows) {
    const options = observations.filter((v) => candidates(b, v))
    if (options.length === 1 && rows.filter((r) => candidates(r, options[0])).length === 1) {
      pairs.set(b, options[0])
      available.delete(options[0])
    } else if (
      b.amount &&
      b.status &&
      ['posted', 'debit', 'pending', 'initiated', 'reversed'].includes(state(b.status.value))
    ) {
      holds.set(
        b,
        'Check this posting and direction. The second reading did not identify this row uniquely.',
      )
    }
  }
  for (const v of available) {
    if (!v.blocked && !v.posting && !v.status && !v.amount) continue
    if (
      !v.blocked &&
      !v.posting &&
      (!v.status || state(v.status.value) === 'unknown') &&
      (!v.amount || parseMoney(v.amount.value) === null)
    )
      continue
    const affected = rows.filter(
      (b) =>
        (v.group && b.group?.value === v.group.value) ||
        (v.order && b.order?.value === v.order.value) ||
        (v.posting && b.posting?.value === v.posting.value),
    )
    const unresolved = (affected.length ? affected : rows).find((b) => !pairs.has(b))
    if (!unresolved) {
      const seen = new Set<string>()
      for (const b of affected.length ? affected : rows) {
        const group = b.group?.value ?? b.order?.value ?? ''
        if (!seen.has(group))
          holds.set(b, 'Check for a possible extra transfer in the second reading.')
        seen.add(group)
      }
    }
  }
  return { pairs, holds }
}

type Visual = NonNullable<Input['visual']>[number]
function observedDirection(text: string, b: Block) {
  if (/^(?:credit|debit)$/i.test(text)) return text
  // A multi-line transcription is directional evidence only when one
  // posting and one complete amount independently ground its heading.
  const parts = text
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter(Boolean)
  const ids = parts.flatMap((line) => [
    ...line.matchAll(/^(?:posting|transaction)\s*(?:id|ref)?\s*[:=-]\s*(\S+)$/gi),
  ])
  const transfers = parts.flatMap((line) => [...line.matchAll(/^(credit|debit)\s*[:=-]\s*(.+)$/gi)])
  const balances = parts.flatMap((line) => [
    ...line.matchAll(/^(?:running )?balance\s*[:=-]\s*(.+)$/gi),
  ])
  if (
    ids.length !== 1 ||
    transfers.length !== 1 ||
    balances.length > 1 ||
    parts.length !== 2 + balances.length
  )
    return
  if (
    hiddenReference(ids[0][1]) ||
    ids[0][1] !== b.posting?.value ||
    !b.amount ||
    parseMoney(transfers[0][2]) === null ||
    !agrees('amount', transfers[0][2], b.amount.value)
  )
    return '?'
  if (balances[0] && b.layout.balance && !agrees('amount', balances[0][1], b.layout.balance))
    return '?'
  return transfers[0][1]
}
function observation(answer: Visual, b: Block) {
  const s = answer.raw.trim()
  if (!s || s.length > 240 || unsafe.test(s) || /^(?:\?|unknown|unclear|n\/a)$/i.test(s)) return
  if (answer.kind === 'currency') {
    const amount = s.replace(/^(?:(?:transaction|refund)\s+)?amount\s*[:=]\s*/i, '')
    if (parseMoney(amount) !== null || foreign.test(amount)) return amount
    return
  }
  if (answer.kind === 'posting') {
    const value = s.replace(/^(?:posting|transaction)\s*(?:id|ref)?\s*[:#-]?\s*/i, '')
    return hiddenReference(value) || ident.test(value) ? value : undefined
  }
  const value = s.replace(/^(?:transaction )?(?:status|direction|heading|column)\s*[:=-]\s*/i, '')
  if (answer.kind === 'direction') return observedDirection(value, b)
  if (
    state(value) === 'unknown' &&
    !/[?？]|\b(?:not|never|cancelled|failed|reversed|if|credited|pending|debited)\b/i.test(value)
  )
    return
  return value
}
function checkFocus(
  b: Block,
  answers: Visual[],
  key: FieldKey,
  sourceBox: (field: Field) => Region | undefined,
  headerBox?: Region,
) {
  if (key !== 'posting' && key !== 'status' && key !== 'amount') return
  const src = b[key]
  const relevant = answers.filter((a) =>
    key === 'posting'
      ? a.kind === 'posting'
      : key === 'amount'
        ? a.kind === 'currency'
        : a.kind === 'status' || a.kind === 'direction',
  )
  let match: string | undefined
  for (const a of relevant) {
    const value = observation(a, b)
    if (!value) continue
    const contains = (box: Region | undefined, region = a.region) =>
      !!box &&
      box.x >= region.x - 0.006 &&
      box.x + box.width <= region.x + region.width + 0.006 &&
      box.y >= region.y - 0.006 &&
      box.y + box.height <= region.y + region.height + 0.006
    if (key === 'amount') {
      // A model cannot supply missing currency or cropped digits. A valid
      // print and exact OCR are required before the model can corroborate it.
      if (!src || parseMoney(src.value) === null || (src.problem !== uncertain && !!src.problem))
        continue
      if (!contains(sourceBox(src))) continue
      if (parseMoney(value) === null) return { problem: conflict, value }
    }
    if (
      (key === 'posting' && referenceProblem(value)) ||
      (key === 'status' && state(value) === 'unknown') ||
      (match && !agrees(key, match, value)) ||
      (src?.value && !agrees(key, src.value, value))
    )
      return { problem: conflict, value }
    // Even an agreeing answer cannot increase confidence on a field
    // outside a manual crop. A column decision also needs its own heading.
    if (src?.problem === uncertain && !contains(sourceBox(src))) continue
    if (a.kind === 'direction' && b.layout.header && !contains(headerBox, a.header)) continue
    if (!src?.value) {
      // A legible labeled cell whose printed badge was missed, or a missing
      // column assignment. The model can only supply that association.
      if (
        !src ||
        key !== 'status' ||
        !b.posting ||
        b.posting.problem ||
        !b.amount ||
        b.amount.problem ||
        parseMoney(b.amount.value) === null ||
        !(b.group || b.order) ||
        !b.destination ||
        b.blocked
      )
        continue
      if (a.kind === 'direction' ? src.problem !== unknownColumn : !b.badge || src.problem) continue
      if (
        !/^(?:credit|debit|debited|credited|pending|initiated|failed|reversed|cancelled|approved|cr|dr|credit posted)$/i.test(
          value,
        )
      )
        continue
      // No association from an unbound crop or from a nearby row's badge.
      const region = a.region
      const covered = [src, b.posting, b.amount].every((field) => {
        const box = sourceBox(field)
        if (!box) return false
        const y = box.y + box.height / 2
        return (
          region.y <= y &&
          region.y + region.height > y &&
          region.x <= box.x + 0.006 &&
          region.x + region.width >= box.x + box.width - 0.006
        )
      })
      if (!covered) continue
    }
    match = value
  }
  return match ? { value: match } : undefined
}

export function extract(docId: string, input: Input, changes: Changes = {}, page = 0): Row[] {
  const visionOnly = input.source === 'vision'
  const main = blocks(
    visionOnly ? (input.vision ?? '') : input.raw,
    visionOnly ? undefined : input.lines,
    visionOnly,
    input.maskedLines,
  )
  const side =
    input.source === 'assisted' && input.vision ? blocks(input.vision, undefined, true) : undefined
  const { pairs, holds } = align(main.list, side?.list ?? [])
  return main.list.map((b, index) => {
    const id = docId + '-' + index
    const edit = changes[id] ?? { edits: {} }
    const v = pairs.get(b)
    const ocr = visionOnly ? {} : fields(b)
    const vision = fields(visionOnly ? b : v)
    const values: Fields = {}
    const trace: Trace[] = []
    const issues: string[] = []
    const disputed: FieldKey[] = []
    const data: Record<string, unknown> = {}
    const start =
      b.posting && !b.blocked
        ? Math.min(b.posting.line, b.amount?.line ?? Infinity, b.status?.line ?? Infinity)
        : 0
    const sourceLines = [
      ...new Set(b.indices.filter((i) => i >= start).map((i) => main.sourceLines[i])),
    ]
    b.layout.sourceLines = sourceLines
    const identity = rowIdentity(
      [
        ...new Set([
          ...sourceLines,
          ...keys.flatMap((k) => (b[k] ? [main.sourceLines[b[k]!.line]] : [])),
        ]),
      ],
      main.original,
      input.lines,
      b.layout.header,
      index,
    )
    const answers =
      input.source === 'assisted' ? (input.visual ?? []).filter((a) => a.identity === identity) : []
    for (const reason of [input.incomplete, b.blocked, v?.blocked, holds.get(b)])
      if (reason) issues.push(reason)
    const printed = b.destination ?? v?.destination
    const primaryDestination = !!b.destination && !visionOnly
    const sourceMap = b.destination ? main : side
    const sourceLine = printed ? (sourceMap?.sourceLines[printed.line] ?? -1) : -1
    const lastLine = printed
      ? (sourceMap?.sourceLines[printed.endLine ?? printed.line] ?? sourceLine)
      : sourceLine
    const confidence = primaryDestination
      ? input.lines?.slice(sourceLine, lastLine + 1).map((l) => l.confidence)
      : undefined
    const beneficiary =
      printed || edit.edits.destination
        ? recipientIdentity(printed?.value ?? edit.edits.destination ?? '', {
            source: printed ? (primaryDestination ? 'ocr' : 'vision') : 'manual',
            line: sourceLine,
            endLine: lastLine,
            confidence: confidence?.length
              ? Math.min(100, Math.max(0, Math.min(...confidence)))
              : null,
          })
        : undefined
    const headerBox =
      b.layout.header && answers.length
        ? input.lines
            ?.slice(0, Math.min(...sourceLines))
            .reverse()
            .find((l) => l.text.trim() === b.layout.header?.trim())?.box
        : undefined
    for (const k of keys) {
      const a = b[k],
        other = v?.[k]
      const focused = checkFocus(
        b,
        answers,
        k,
        (field) => field.box ?? input.lines?.[main.sourceLines[field.line]]?.box,
        headerBox,
      )
      const assigned = !a?.value && focused?.value && !focused.problem
      const modelOnly = !a && !!other
      const src = a ?? other
      const edited = edit.edits[k] !== undefined
      const value = (edit.edits[k] ?? (assigned ? focused?.value : src?.value) ?? '').trim()
      const confirmed = edit.confirmed?.includes(k)
      const norm =
        k === 'status' && edited && statuses.includes(value as EventStatus)
          ? value
          : normalized(k, value)
      const manual = edited || confirmed
      let problem = manual ? undefined : a?.problem
      if ((assigned || (focused?.value && problem === uncertain)) && !focused?.problem)
        problem = undefined
      if (focused?.value && !vision[k]) vision[k] = focused.value
      if (a && other) {
        if (
          other.problem === collision ||
          other.problem === invalid ||
          other.problem === mixed ||
          other.problem === badDate
        )
          problem = other.problem
        else if (
          other.value &&
          other.value !== '?' &&
          !agrees(k, assigned ? value : a.value, other.value)
        ) {
          // A conservative explicit downgrade is permitted. Accepting, simply
          // confirming or re-reading a conflicting credit cannot clear it.
          if (
            !(
              edited &&
              k === 'status' &&
              ['pending', 'initiated'].includes(value) &&
              value === state(other.value)
            )
          )
            problem = conflict
        } else if (!other.weak && problem === uncertain && !other.problem && k !== 'amount')
          problem = undefined
      }
      if (modelOnly && !edited)
        problem = 'Only VisionPsy2 found this. Check the original before using it.'
      if (k === 'amount' && norm === null) problem = cropIssue
      if (k === 'status' && norm === 'unknown') problem ??= unknownStatus
      if (k === 'destination' && value && (norm === 'unknown' || ambiguousInstrument(value)))
        problem = mixed
      if ((ids as readonly string[]).includes(k) && value && referenceProblem(value))
        problem = invalid
      if (k === 'date' && value && !normalizeDate(value)) problem = badDate
      if (
        a?.problem &&
        a.problem !== uncertain &&
        !assigned &&
        (!edited || [collision, invalid, cropIssue].includes(a.problem))
      )
        problem = a.problem
      // Formatting marks are harmless alongside independent legible OCR.
      // A model alone cannot prove which obscured digits a marker replaced.
      if (visionOnly && a?.weak && !edited && (k === 'amount' || k === 'posting'))
        problem = k === 'amount' ? cropIssue : invalid
      if (k === 'destination') {
        if (
          beneficiary?.kind === 'uncertain' ||
          a?.problem === destinationUnclear ||
          other?.problem === destinationUnclear
        )
          problem = destinationUnclear
        if (printed && edited && !agrees(k, printed.value, value)) problem = destinationEdited
        if (
          a &&
          other &&
          a.value !== other.value &&
          recipientIdentity(a.value).kind === 'generic' &&
          recipientIdentity(other.value).kind !== 'generic'
        )
          problem = conflict
        // A visual answer is advisory. It cannot resolve an account number
        // or override a distinct visible method or address.
        for (const answer of answers) {
          if (answer.kind !== 'beneficiary' || !printed) continue
          const observation = destinationLine(answer.raw.trim())?.value ?? answer.raw.trim()
          if (observation && observation !== '?' && !agrees(k, printed.value, observation))
            problem = conflict
        }
      }
      if (
        edited &&
        a?.value &&
        (k === 'date' || k === 'destinationId') &&
        !agrees(k, a.value, value)
      )
        problem = k === 'date' ? badDate : destinationEdited
      if (focused?.problem) problem = focused.problem
      if (problem) {
        issues.push(problem)
        disputed.push(k)
      }
      if (value || src || edited) values[k] = value
      data[k] =
        k === 'amount' && problem === cropIssue
          ? null
          : problem === invalid || (typeof norm === 'string' && norm.length > 96)
            ? ''
            : norm
      if (src || edited || problem)
        trace.push({
          key: k,
          raw: src?.value ?? '',
          line: src ? ((modelOnly ? side : main)?.sourceLines[src.line] ?? -1) : -1,
          snippet: src?.snippet ?? (src ? ((modelOnly ? side : main)?.lines[src.line] ?? '') : ''),
          box:
            !visionOnly && !modelOnly && a
              ? (a.box ?? input.lines?.[main.sourceLines[a.line]]?.box)
              : undefined,
          reader: edited ? 'manual' : visionOnly || modelOnly || assigned ? 'vision' : 'ocr',
          normalized: norm,
          state: problem
            ? norm === null || norm === 'unknown'
              ? 'unknown'
              : 'confirm'
            : edited
              ? 'edited'
              : confirmed
                ? 'confirmed'
                : 'read',
          reason: problem,
        })
    }
    const verifyFields: FieldKey[] = ['destination', 'amount']
    if (data.status === 'posted') verifyFields.push('posting')
    const needsVerification =
      visionOnly &&
      ['approved', 'posted', 'payment'].includes(String(data.status)) &&
      verifyFields.some((key) => !edit.confirmed?.includes(key) && !edit.edits[key])
    const event = eventSchema.parse({
      ...data,
      id,
      docId,
      page,
      row: index,
      currency: 'INR',
      ...(needsVerification ? { needsVerification: true } : {}),
      dateKind: b.dateKind ?? (values.date ? 'event' : 'unknown'),
      ...destinationEvidence(printed?.value ?? values.destination ?? ''),
      ...(beneficiary
        ? {
            beneficiary:
              data.status === 'payment' ? { ...beneficiary, role: 'payer' } : beneficiary,
          }
        : {}),
      issues: [...new Set(issues)],
      manualGroup: edit.manualGroup,
      duplicateOf: edit.duplicateOf,
    })
    if (!b.layout.direction || b.layout.direction === 'unknown') {
      b.layout.direction =
        event.status === 'posted' ? 'credit' : event.status === 'debit' ? 'debit' : 'unknown'
      if (b.layout.amountColumn === 'amount' && b.layout.direction !== 'unknown')
        b.layout.amountColumn = b.layout.direction
    }
    if (event.status === 'debit') b.layout.excluded!.push('A debit is money leaving the account.')
    return {
      event,
      identity,
      layout: b.layout,
      trace,
      ocr,
      vision,
      disputed,
      fields: values,
      lines: sourceLines.map((i) => main.original[i]),
      box: bounds(sourceLines.flatMap((i) => (input.lines?.[i]?.box ? [input.lines[i].box] : []))),
    }
  })
}
export function needsVision(rows: Row[]) {
  return (
    rows.length > 1 ||
    rows.some(
      ({ event: e, layout, disputed, fields, trace }) =>
        disputed.length > 0 ||
        e.issues.length > 0 ||
        !!layout?.header ||
        !!layout?.balance ||
        ['pending', 'initiated', 'unknown', 'reversed'].includes(e.status) ||
        (e.status === 'posted' &&
          (!e.posting ||
            !(e.group || e.order) ||
            !/^status\s*:/i.test(trace.find((t) => t.key === 'status')?.snippet ?? ''))) ||
        (!!fields.posting && (!/\d/.test(fields.posting) || hiddenReference(fields.posting))),
    )
  )
}
