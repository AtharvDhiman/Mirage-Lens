import { extractReading } from './currency'
import { reconcile } from './reconcile'
import { caseSchema, type FieldKey, type Changes } from './types'
import { report, type ReportReading } from './report'
import type { Evidence } from './session'

// The app and the offline evidence verifier use one ledger and one report.
export function evaluate(
  docs: Pick<Evidence, 'id' | 'read' | 'saved' | 'fullCached' | 'ocrCached'>[],
  changes: Changes = {},
) {
  const rows = docs.flatMap((d, p) => extractReading(d.id, d.read, changes, p))
  const events = caseSchema.parse({
    schema: 'mirage-refund-v1',
    events: rows.map((r) => r.event),
  }).events
  const result = reconcile(events)
  const readings: Record<string, ReportReading> = {}
  for (const [i, d] of docs.entries()) {
    for (const r of extractReading(d.id, d.read, {}, i)) {
      const c = changes[r.event.id]
      readings[r.event.id] = {
        version: d.read.version,
        reader: d.read.source,
        targeted: d.read.visual?.some((v) => v.identity === r.identity),
        cached:
          d.read.visual?.some((v) => v.identity === r.identity && v.cached) ||
          d.fullCached ||
          d.ocrCached,
        interrupted: !!d.read.incomplete,
        saved: d.saved,
        currencyChecked: r.trace.some(
          (t) => t.key === 'amount' && d.read.rupeeLines?.some((c) => c.line === t.line),
        ),
        changed: Object.keys(c?.edits ?? {}) as FieldKey[],
        confirmed: c?.confirmed,
        previous: c
          ? { amount: r.event.amount, status: r.event.status, destination: r.event.destination }
          : undefined,
      }
    }
  }
  return { rows, result, summary: report(events, result, Object.keys(changes), readings) }
}
