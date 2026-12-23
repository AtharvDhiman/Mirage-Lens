import type { Region, TextLine } from '../ocr'
import { parseMoney } from './money'
import {
  eventSchema,
  ids,
  statuses,
  type Changes,
  type Destination,
  type EventStatus,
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
const money = /[+−(-]?\s*(?:₹|INR\b|Rs\.?(?=\s*\d)|rupees?\b)\s*[+−-]?\s*[\d,.?*#…OIlx_]+(?:\))?/gi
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
function state(raw: string): EventStatus {
  const s = raw.toLowerCase().trim().replace(/[.!]$/, '')
  if (statuses.includes(s as EventStatus) && s !== 'posted') return s as EventStatus
  if (
    /^(?:posted credit|credit posted|credited|credit|cr|refund credited|amount credited|received credit)$/.test(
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
  if (/^(?:reversal|credit reversed|reversed credit)$/.test(s)) return 'reversed'
  if (/^(?:estimated|estimated refund)$/.test(s)) return 'estimate'
  return 'unknown'
}
function destination(raw: string): Destination {
  const s = raw.toLowerCase().trim()
  if (/^(?:original(?: (?:payment )?(?:source|method|mode))?|source account)$/.test(s))
    return 'original'
  if (/^(?:bank(?: account)?|account|upi|(?:credit |debit )?card)$/.test(s)) return 'bank'
  if (/^(?:(?:gift |store )?voucher|store credit|gift card)$/.test(s)) return 'voucher'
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
type Field = { value: string; line: number; problem?: string }
type Block = Partial<Record<FieldKey, Field>> & { indices: number[]; blocked?: boolean }
const normalized = (key: FieldKey, value: string) =>
  key === 'amount'
    ? parseMoney(value)
    : key === 'status'
      ? state(value)
      : key === 'destination'
        ? destination(value)
        : value.trim()
const statusPattern =
  /\b(credited|debited|initiated|pending|approved|reversed|cancelled|failed|processed|success|cashback|estimated|paid|ordered)\b/gi
function blocks(raw: string, locations?: TextLine[]) {
  const original = raw
    .slice(0, 15999)
    .split(/\r?\n/)
    .slice(0, 256)
    .map((s) =>
      s
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .trim()
        .slice(0, 512),
    )
  // A single OCR line can contain several independent label/value columns.
  // Preserve the index of the original line, including when highlighting it.
  const sourceLines: number[] = []
  const lines = original.flatMap((text, n) => {
    const parts = unsafe.test(text) || !/^[^:]+:.+\s+\w[\w ]*:/.test(text)
      ? [text]
      : text.split(
          /\s+(?=(?:(?:order|invoice|posting|refund|payment|return|transaction|instal{1,2}ment|destination)\s+(?:id|ref)|status|amount|balance|destination|reverses|date)\s*:)/i,
        )
    parts.forEach(() => sourceLines.push(n))
    return parts
  })
  const list: Block[] = []
  let b: Block = { indices: [] }
  let context: Block = { indices: [] }
  let columns: string[] = []
  function next() {
    if (b.indices.length) list.push(b)
    b = { ...context, indices: [] }
  }
  for (const [i, src] of lines.entries()) {
    const s = src.replace(/^\s*[-•]\s+(?=[a-z])/i, '').trim()
    if (!s) continue
    if (unsafe.test(s)) {
      b.blocked = true
      b.indices.push(i)
      continue
    }
    const header = s
      .toLowerCase()
      .match(
        /\b(?:credit|debit|balance|amount|status|posting|transaction|refund|order|destination)\b/g,
      )
    if (header && header.length >= 3 && header.includes('balance') && !/\d/.test(s)) {
      columns = header
      if (!b.amount && !b.status) context = { ...b }
      continue
    }
    const table = columns.length && /\d/.test(s) && /(?:₹|INR|Rs\.)/i.test(s)
    const namesHere = [...s.matchAll(names)]
    const posting = namesHere.find((m) => refs[m[1].toLowerCase()] === 'posting')?.[2]
    if (
      (table && b.amount) ||
      (b.amount &&
        b.status &&
        ((posting && b.posting) ||
          namesHere.some(
            (m) => b[refs[m[1].toLowerCase()]] && /^(?:order|refund)$/i.test(m[1]),
          ))) ||
      (b.amount && b.status && /^amount\s*:/i.test(s))
    )
      next()
    b.indices.push(i)
    const source = locations?.[sourceLines[i]]
    const put = (k: FieldKey, value: string, problem?: string) => {
      const v = value.trim()
      if (!v) return
      const prior = b[k]
      if (prior) {
        if (normalized(k, prior.value) !== normalized(k, v))
          prior.problem = 'Conflicting labels on this record. Inspect both lines.'
        return
      }
      const cut = source && (source.box.x + source.box.width > 0.996 || source.box.x < 0.002)
      const weak = source && source.confidence < 65
      b[k] = {
        value: v,
        line: i,
        problem:
          problem || (cut ? (k === 'amount' ? cropIssue : invalid) : weak ? uncertain : undefined),
      }
    }
    for (const [, name, value] of namesHere) {
      const k = refs[name.toLowerCase()]
      if (!ident.test(value) || value.length > 96 || hiddenReference(value)) put(k, value, invalid)
      else if (
        !/^(?:approved|pending|credited|bank|initiated|processed|original|estimate|failed|INR|payment|return|status|page)$/i.test(
          value,
        )
      )
        put(k, value)
    }
    const date = s.match(/\b\d{4}-\d\d-\d\d\b/)?.[0]
    if (date) put('date', date)
    const dest = s.match(
      /^(?:destination|refund to|payment method|method|channel)\b(?:\s*[:|-]\s*|\s+)(.+)$/i,
    )?.[1]
    if (dest && !/^id\b/i.test(dest)) put('destination', dest)
    else {
      const to = s.match(
        /\b(?:to|destination:?) (?:a |the )?(bank(?: account)?|original payment method|store credit|voucher)\b/i,
      )
      if (to) put('destination', to[1])
    }
    if (table) {
      const cells = s
        .replace(/\s*(?:\||;)\s*/g, ' ')
        .replace(/(INR|₹|Rs\.?)\s+(?=[\d,])/gi, '$1~')
        .split(/\s+/)
        .map((v) => v.replace('~', ' '))
      if (cells.length === columns.length) {
        for (const [j, c] of columns.entries()) {
          const v = cells[j]
          if (/^(?:[-—–]|n\/a)$/i.test(v)) continue
          if (c === 'balance') continue
          if (c === 'status' || c === 'destination') put(c, v)
          else if (refs[c]) put(refs[c], v)
          else if (c === 'credit' || c === 'debit' || c === 'amount') {
            if (c !== 'amount') put('status', c)
            put('amount', v)
          }
        }
      } else b.blocked = true
      continue
    }
    const status = s.match(
      /^(?:status|direction|type|refund status|transaction status)\b\s*[:=-]?\s*(.+)$/i,
    )?.[1]
    const ignoreMoney =
      /^(?:closing |opening |available |running )?(?:balance|fee|fees|price|tax|subtotal|interest|discount|shipping|service charge|item value|total paid)\b/i.test(
        s,
      )
    if (status) put('status', status)
    else if (/^invoice(?: summary| details)?$/i.test(s)) put('status', 'invoice')
    else if (!ignoreMoney && !dest && !namesHere.length) {
      const trimmed = s.replace(money, '').replace(/[|:–]/g, ' ').trim()
      if (state(trimmed) !== 'unknown' && !/^(?:payment|order|invoice)$/i.test(trimmed))
        put('status', trimmed)
      else if (
        /\b(?:not|never|non|no|uncredited)\b/i.test(s) &&
        /\b(?:credit|posted|refund)\b/i.test(s)
      )
        b.blocked = true
      else if (
        !/\b(?:not|never|non|unapproved|uncredited|no)\b/i.test(s) &&
        !/\b(?:merchant|cashback|estimated)\b/i.test(s)
      ) {
        const statuses = [...s.matchAll(statusPattern)]
        if (
          statuses.length === 1 &&
          (/(?:₹|INR|Rs\.)/i.test(s) || /^(?:refund|transfer|bank)\b/i.test(s))
        )
          put('status', statuses[0][0])
        if (statuses.length > 1) b.blocked = true
      }
    }
    if (
      /\b(?:not (?:yet )?(?:credited|approved)|do not count|masked|redacted|obscured|illegible)\b/i.test(
        s,
      )
    )
      b.blocked = true
    if (ignoreMoney || dest || status) continue
    if (
      /^(?:return(?:ed)? item|product|goods|item|purchase|list price|cashback|paid amount|expected refund|estimate)\b/i.test(
        s,
      )
    )
      continue
    const part = s.split(/\b(?:running |available |closing )?(?:balance|fee|tax)\b/i)[0]
    const amount = part.match(
      /^(?:(?:approved|transaction|credit|debit|refund|payment|posted|credited|approved refund) )?(?:amount|value|total)\s*[:=]?\s*(.+)$/i,
    )?.[1]
    const values = part.match(money)
    if (amount && (!values || values.length === 1)) put('amount', amount)
    else if (values?.length === 1 && !namesHere.length) {
      const extra = part.slice(part.indexOf(values[0]) + values[0].length)
      put('amount', values[0], /^\s*(?:[.?,*#_…\d]|[a-z]\d)/i.test(extra) ? cropIssue : undefined)
    } else if (values?.length) b.blocked = true
    if (foreign.test(part) && !ignoreMoney && !amount) b.blocked = true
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
    list.push({ indices: [], blocked: true })
  }
  return { list, lines, sourceLines, original }
}
const fields = (b?: Block) =>
  Object.fromEntries(keys.filter((k) => b?.[k]).map((k) => [k, b![k]!.value])) as Fields

// Pair only by a unique posting or, for single-record documents, by the page.
// Never use a model's asserted coordinates or the order of two tables.
export function extract(docId: string, input: Input, changes: Changes = {}, page = 0): Row[] {
  const visionOnly = input.source === 'vision'
  const main = blocks(
    visionOnly ? (input.vision ?? '') : input.raw,
    visionOnly ? undefined : input.lines,
  )
  const side = input.source === 'assisted' && input.vision ? blocks(input.vision) : undefined
  return main.list.map((b, index) => {
    const id = docId + '-' + index
    const edit = changes[id] ?? { edits: {} }
    const matches = side?.list.filter((r) => r.posting && r.posting.value === b.posting?.value)
    const v =
      side?.list.length === 1 && main.list.length === 1
        ? side.list[0]
        : matches?.length === 1
          ? matches[0]
          : undefined
    const ocr = visionOnly ? {} : fields(b)
    const vision = fields(visionOnly ? b : v)
    const values: Fields = {}
    const trace: Trace[] = []
    const issues: string[] = []
    const disputed: FieldKey[] = []
    const data: Record<string, unknown> = {}
    if (b.blocked || (side && (side.list.length !== main.list.length || !v)))
      issues.push('Separate the rows or supply an unobstructed record.')
    for (const k of keys) {
      const a = b[k],
        other = v?.[k]
      const modelOnly = !a && !!other
      const src = a ?? other
      const edited = edit.edits[k] !== undefined
      const value = (edit.edits[k] ?? src?.value ?? '').trim()
      const confirmed = edit.confirmed?.includes(k)
      const norm =
        k === 'status' && edited && statuses.includes(value as EventStatus)
          ? value
          : normalized(k, value)
      const manual = edited || confirmed
      let problem = manual ? undefined : a?.problem
      if (!manual && a && other) {
        // An explicit question mark is not corroboration. When OCR clearly read
        // the identical text before a separated uncertainty marker, retain OCR
        // alone. Never strip a digit mask or manufacture missing currency.
        const weakEcho =
          /\s+\?$/.test(other.value) && a.value === other.value.slice(0, -1).trimEnd()
        if (norm !== normalized(k, other.value) && !weakEcho) problem = conflict
        else if (!weakEcho && problem === uncertain && !other.problem) problem = undefined
      }
      if (modelOnly && !manual)
        problem = 'Only VisionPsy2 found this. Check the original before using it.'
      if (k === 'amount' && norm === null) problem = cropIssue
      if (k === 'status' && norm === 'unknown')
        problem = 'Show the explicit status and direction of the transaction.'
      if (k === 'destination' && value && norm === 'unknown')
        problem = 'Check where the money was sent.'
      if (
        (ids as readonly string[]).includes(k) &&
        value &&
        (!ident.test(value) || hiddenReference(value) || value.length > 96)
      )
        problem = invalid
      if (k === 'date' && value && !/^\d{4}-\d\d-\d\d$/.test(value))
        problem = 'Enter an unambiguous date as YYYY-MM-DD.'
      if (
        !edited &&
        (a?.problem === cropIssue ||
          a?.problem === invalid ||
          a?.problem === 'Conflicting labels on this record. Inspect both lines.')
      )
        problem = a.problem
      if (problem) {
        issues.push(problem)
        disputed.push(k)
      }
      if (value || src || edited) values[k] = value
      data[k] = problem === invalid || (typeof norm === 'string' && norm.length > 96) ? '' : norm
      if (src || edited || problem)
        trace.push({
          key: k,
          raw: src?.value ?? '',
          line: src ? ((modelOnly ? side : main)?.sourceLines[src.line] ?? -1) : -1,
          snippet: src ? ((modelOnly ? side : main)?.lines[src.line] ?? '') : '',
          box:
            !visionOnly && !modelOnly && a
              ? input.lines?.[main.sourceLines[a.line]]?.box
              : undefined,
          reader: edited ? 'manual' : visionOnly || modelOnly ? 'vision' : 'ocr',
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
    const event = eventSchema.parse({
      ...data,
      id,
      docId,
      page,
      row: index,
      currency: 'INR',
      issues: [...new Set(issues)],
      manualGroup: edit.manualGroup,
      duplicateOf: edit.duplicateOf,
    })
    return {
      event,
      trace,
      ocr,
      vision,
      disputed,
      fields: values,
      lines: b.indices.map((i) => main.lines[i]),
      box: bounds(trace.flatMap((t) => (t.box ? [t.box] : []))),
    }
  })
}
export function needsVision(rows: Row[]) {
  return rows.some(
    ({ event: e }) =>
      !['order', 'payment', 'invoice', 'cashback', 'estimate', 'unrelated'].includes(e.status) ||
      e.issues.length > 0,
  )
}
