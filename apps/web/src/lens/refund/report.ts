import { formatMoney } from './money'
import { rowVersion } from './routing'
import { engines, promptVersion } from './prompts'
import { orderConflict, orderUnknown, reconcile } from './reconcile'
import {
  destinationMismatch,
  destinationUnclear,
  destinationEdited,
  visualReview,
} from './beneficiary'
import {
  destinations,
  ids,
  statuses,
  type Destination,
  type EventStatus,
  type FieldKey,
  type RefundEvent,
  type RefundGroup,
  type RefundResult,
  type Source,
} from './types'

export type ReportReading = {
  reader: Source
  version: string
  saved?: boolean
  currencyChecked?: boolean
  targeted?: boolean
  cached?: boolean
  interrupted?: boolean
  changed?: FieldKey[]
  confirmed?: FieldKey[]
  previous?: { amount?: number | null; status?: EventStatus; destination?: Destination }
}

const fields: FieldKey[] = ['amount', 'status', 'destination', 'date', ...ids]
const readers: Source[] = ['ocr', 'vision', 'assisted', 'manual']
const versions = [engines.mobile, engines.desktop, 'Tesseract 7', 'manual']
const sourceLabels = {
  ocr: 'OCR',
  vision: 'VisionPsy2 only',
  assisted: 'OCR and VisionPsy2',
  manual: 'Manual entry',
  unknown: 'Reader unavailable',
}
const stateLabels = {
  gap: 'Gap',
  exact: 'Amounts match',
  excess: 'Excess to review',
  review: 'Needs review',
}
const amount = (value?: number | null) => (Number.isSafeInteger(value) ? value! : null)
const money = (value: number | null) => (value === null ? 'Unknown' : formatMoney(value))
const destination = (value: Destination) => (destinations.includes(value) ? value : 'unknown')
const status = (value: EventStatus) => (statuses.includes(value) ? value : 'unknown')
const selected = (values?: FieldKey[]) =>
  fields.filter((key) => Array.isArray(values) && values.includes(key))
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

function provenance(input?: ReportReading) {
  const reader: keyof typeof sourceLabels =
    input && readers.includes(input.reader) ? input.reader : 'unknown'
  const model = reader === 'vision' || reader === 'assisted'
  const changed = selected(input?.changed)
  const old = typeof input?.previous === 'object' ? input.previous : undefined
  const previous = {
    ...(changed.includes('amount') && old && 'amount' in old ? { amount: amount(old.amount) } : {}),
    ...(changed.includes('status') && old?.status ? { status: status(old.status) } : {}),
    ...(changed.includes('destination') && old?.destination
      ? { destination: destination(old.destination) }
      : {}),
  }
  return {
    reader,
    version: input && versions.includes(input.version) ? input.version : 'unspecified',
    saved: input?.saved === true,
    ...(input?.currencyChecked === true && (reader === 'ocr' || reader === 'assisted')
      ? { currencyChecked: true }
      : {}),
    prompt: model ? (input?.targeted === true ? rowVersion : promptVersion) : null,
    ...(input?.cached === true ? { cached: true } : {}),
    ...(input?.interrupted === true ? { interrupted: true } : {}),
    changed,
    confirmed: selected(input?.confirmed),
    previous,
  }
}

function calculation(group: RefundGroup) {
  if (group.gap === null || group.approved === null)
    return 'Comparison withheld until the evidence is clear.'
  const difference =
    group.gap < 0 ? 'excess to review' : group.gap > 0 ? 'unaccounted for' : 'remaining'
  const result = money(Math.abs(group.gap)) + ' ' + difference
  return (
    money(group.approved) +
    ' approved − ' +
    money(group.credited) +
    ' net credited = ' +
    (group.gap < 0 ? money(group.gap) + ' (' + result + ')' : result)
  )
}

function request(g: RefundGroup) {
  const approved =
    g.approved === null
      ? ''
      : 'My screenshots show a refund approval for ' + money(g.approved) + '. '
  const posted = 'I can identify ' + money(g.credited) + ' in net posted credits. '
  const pending = g.initiated
    ? 'Another ' + money(g.initiated) + ' is marked initiated or pending. '
    : ''
  if (
    g.gap === null &&
    g.questions.some((q) =>
      [destinationMismatch, destinationUnclear, destinationEdited, visualReview].includes(q),
    )
  )
    return (
      approved +
      (g.credited ? posted : '') +
      'I cannot verify a matching recipient in these screenshots. Could you provide the refund approval and a posted transaction showing the same beneficiary?'
    )
  if (g.gap === null && (g.questions.includes(orderConflict) || g.questions.includes(orderUnknown)))
    return (
      approved +
      (g.credited ? posted : '') +
      'The same refund ID appears on different orders. Could you provide an approval and a posted transaction showing the same order ID and refund ID?'
    )
  if (g.gap === null)
    return (
      approved +
      (g.credited ? posted : '') +
      'I cannot complete the comparison from these screenshots. Could you confirm the approved amount, destination and posting references, including any reversals?'
    )
  const ask =
    g.gap > 0
      ? 'Could you confirm the status and destination of the remaining ' +
        money(g.gap) +
        ' and share any posting references?'
      : g.gap < 0
        ? 'Could you check which credits belong to this refund? The credits shown exceed the approval by ' +
          money(-g.gap) +
          '.'
        : 'Could you confirm that these credits correspond to the approved refund?'
  return approved + posted + pending + ask
}

/** Recompute on export. A stale screen result, free text in questions or a
 * caller-supplied explanation must never enter either downloadable format. */
export function report(
  events: RefundEvent[],
  _result: RefundResult,
  editedIds: string[],
  context: Record<string, ReportReading> = {},
) {
  const current = events.map((e) => ({
    ...e,
    status: status(e.status),
    destination: destination(e.destination),
    amount: amount(e.amount),
  }))
  const result = reconcile(current)
  const byId = new Map(current.map((e) => [e.id, e]))
  const images = new Map(
    [...new Set(events.map((e) => e.docId))].map((id, i) => [id, 'Image ' + (i + 1)]),
  )
  const records = new Map(result.rows.map((r, i) => [r.id, 'Record ' + (i + 1)]))
  const refunds = new Map(result.groups.map((g, i) => [g.id, 'Refund ' + (i + 1)]))
  const groups = result.groups.map((g) => ({
    id: refunds.get(g.id)!,
    approvalId: records.get(g.approvalId)!,
    state: g.state,
    destination: destination(g.destination),
    approved: g.approved,
    credited: g.credited,
    initiated: g.initiated,
    gap: g.gap,
    calculation: calculation(g),
    questions: g.questions,
  }))
  const rows = result.rows.map((r) => {
    const event = byId.get(r.id)!
    const reading = provenance(Object.hasOwn(context, r.id) ? context[r.id] : undefined)
    return {
      id: records.get(r.id)!,
      image: images.get(event.docId)!,
      groupId: refunds.get(r.groupId) ?? null,
      status: status(event.status),
      destination: destination(event.destination),
      amount:
        event.currency === undefined || event.currency === 'INR' ? amount(event.amount) : null,
      disposition: r.disposition,
      reason: r.reason,
      edited: editedIds.includes(r.id) || !!reading.changed.length,
      manualAssociation: !!event.manualGroup,
      supportingRecord:
        r.disposition === 'duplicate' ? (records.get(event.duplicateOf ?? '') ?? null) : null,
      ...reading,
    }
  })
  const note = result.groups.length
    ? result.groups
        .map((g, i) => (groups.length > 1 ? groups[i].id + ' · ' : '') + request(g))
        .join('\n\n')
    : 'Could you share the refund approval showing the amount, destination and reference, together with any posting records?'
  const scope =
    'These figures describe the supplied screenshots. They cannot establish whether money settled.'
  const json = JSON.stringify(
    {
      schema: 'mirage-refund-summary-v1',
      currency: 'INR',
      unit: 'paise',
      groups,
      rows,
      questions: result.questions,
      note,
      scope,
    },
    null,
    2,
  )

  const totals = groups
    .map(
      (g) => `<section>
    <h2>${escape(g.id)} · ${stateLabels[g.state]}</h2>
    <p class="figure">${escape(g.calculation)}</p>
    <p>${escape(g.approvalId)} · ${escape(g.destination)} destination<br>
    Approved ${money(g.approved)} · Net credited ${money(g.credited)} · Initiated or pending ${money(g.initiated)}</p>
  </section>`,
    )
    .join('')
  const evidence = rows
    .map((r) => {
      const changes = r.changed.map((key) => {
        if (key === 'amount' && r.previous.amount !== undefined)
          return money(r.previous.amount) + ' → ' + money(r.amount)
        if (key === 'status' && r.previous.status) return r.previous.status + ' → ' + r.status
        if (key === 'destination' && r.previous.destination)
          return r.previous.destination + ' → ' + r.destination
        return key
      })
      const review = [
        r.edited && 'Edited' + (changes.length ? ' ' + changes.join(', ') : ''),
        r.confirmed.length && 'Confirmed ' + r.confirmed.join(', '),
        r.manualAssociation && 'Manual association',
        r.supportingRecord && 'Clearer view in ' + r.supportingRecord,
      ]
        .filter(Boolean)
        .join(' · ')
      const reader = [
        r.saved && 'Saved model response',
        sourceLabels[r.reader],
        r.version,
        r.currencyChecked && 'Currency checked against the image',
        r.prompt,
      ]
        .filter(Boolean)
        .join(' · ')
      return `<article>
      <h3>${escape([r.id, r.image, r.groupId].filter(Boolean).join(' · '))}</h3>
      <p><strong>${money(r.amount)} · ${escape(r.status)} · ${escape(r.disposition)}</strong><br>${escape(r.reason)}</p>
      <p class="meta">Destination ${escape(r.destination)} · ${escape(reader)}${review ? '<br>' + escape(review) : ''}</p>
    </article>`
    })
    .join('')
  const checks = result.questions.map((q) => '<li>' + escape(q) + '</li>').join('')
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mirage Lens · Refund summary</title>
<style>
body{margin:auto;padding:clamp(16px,4vw,42px);max-width:46rem;font:1rem/1.5 system-ui,sans-serif;color:#182234;background:white;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
h1,h2,h3{line-height:1.25;margin:1em 0 .35em;break-after:avoid}
h2{font-size:1.2rem}h3{font-size:1rem}p{margin:.4rem 0}section,article{break-inside:avoid}
section{background:#eff6f6;border-left:4px solid #17645c;padding:1rem;margin:1rem 0}section h2{margin-top:0}
article,footer{border-top:1px solid #c9d2d9;padding:.25rem 0 .85rem}
.figure{font-size:1.1rem;font-weight:bold}.meta,footer{font-size:.9rem;color:#45566a}.note{white-space:pre-wrap}
@media print{body{padding:0;font-size:10pt}section{border:1pt solid #444}h1{margin-top:0}}
</style></head><body><main>
<header>Mirage Lens<h1>Refund summary</h1><p>${escape(scope)}</p></header>
${totals}
${checks ? '<h2>Evidence to check</h2><ul>' + checks + '</ul>' : ''}
<h2>Follow-up note</h2><p class="note">${escape(note)}</p>
<h2>Evidence and corrections</h2>${evidence}
</main><footer>Record and image numbers are local to this summary. Original images, raw answers and personal references are omitted.</footer>
</body></html>`
  return { json, html, note }
}
