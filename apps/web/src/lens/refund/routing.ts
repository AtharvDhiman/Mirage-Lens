import type { Input, Row } from './types'
import type { Region } from '../ocr'

export const rowVersion = 'refund-row-4'
export const callLimit = 4
export type Kind = NonNullable<Input['visual']>[number]['kind']
export const questions: Record<Kind, string> = {
  status:
    'What is the transaction status? Return the exact words around credited, including any future wording. Use ? if unreadable.',
  posting: 'Copy the posting ID exactly including any * or ? marks. If unclear, answer ?.',
  direction:
    'Transcribe this transaction including the column heading, posting ID and amount. Use ? for hidden text.',
  currency:
    'Copy the printed transaction amount with currency and decimal places. Use ? for missing characters.',
  beneficiary:
    'Copy the labelled refund destination exactly. Keep masked characters. Return ? if unclear.',
}
export type Route = {
  identity: string
  kind: Kind
  region?: Region
  header?: Region
  reason: string
  priority: number
}
export type Stats = {
  calls: number
  hits: number
  ocrMs: number
  modelMs: number
  routes: (Route & { state: 'skipped' | 'fresh' | 'cached' | 'failed' | 'queued' })[]
}
export function emptyStats(): Stats {
  return { calls: 0, hits: 0, ocrMs: 0, modelMs: 0, routes: [] }
}
export function inside(box: Region, area: Region) {
  const mid = box.y + box.height / 2
  return (
    mid >= area.y &&
    mid < area.y + area.height &&
    box.x >= area.x - 0.006 &&
    box.x + box.width <= area.x + area.width + 0.006
  )
}
export function anchor(row: Row) {
  return (
    row.trace.find((t) => t.key === 'posting' && t.box)?.box ??
    row.trace.find((t) => t.key === 'amount' && t.box)?.box ??
    row.box
  )
}
export function bound(row: Row, rows: Row[], region: Region) {
  const own = anchor(row)
  if (!own || !inside(own, region)) return false
  // No credit from a user crop that also contains a second candidate row.
  return rows.every((other) => other === row || !anchor(other) || !inside(anchor(other)!, region))
}

// The caller can request an extra independent check of a legible transfer.
// Without that request a settled field never starts a worker.
export function plan(rows: Row[], read: Input, verifyFirst = false): Route[] {
  return rows.map((row) => {
    const { event: e, layout, disputed } = row
    const identity = row.identity ?? ''
    const table = !!layout?.header
    const needPosting = disputed.includes('posting') || (e.status === 'posted' && !e.posting)
    const needStatus = disputed.includes('status') || e.status === 'unknown'
    const needCurrency = disputed.includes('amount')
    const needRecipient = e.beneficiary?.kind === 'uncertain'
    const kind: Kind = needPosting
      ? 'posting'
      : needStatus
        ? table
          ? 'direction'
          : 'status'
        : needCurrency
          ? 'currency'
          : needRecipient
            ? 'beneficiary'
            : table
              ? 'direction'
              : 'status'
    const skip = (reason: string): Route => ({ identity, kind, priority: 0, reason })
    const lines = read.lines
    if (!identity || !lines?.length)
      return skip('No reliable row location. Select the printed row manually.')
    const source = layout?.sourceLines.length ? layout.sourceLines : row.trace.map((t) => t.line)
    const relevant = source.filter(
      (n) =>
        n >= 0 &&
        lines[n] &&
        !/^\s*(?:order|refund|destination|invoice|customer|merchant)\b/i.test(lines[n].text),
    )
    const boxes = (relevant.length ? relevant : source).flatMap((i) =>
      lines[i]?.box ? [lines[i].box] : [],
    )
    if (!boxes.length) return skip('Cannot locate this row. Choose a region manually.')
    const others = rows
      .filter((r) => r !== row)
      .map(anchor)
      .filter((b): b is Region => !!b)
    const first = Math.min(...source)
    // The nearest preceding printed header is a separate crop. Its original
    // y coordinate belongs to the screenshot, never the composite bitmap.
    const head = table
      ? lines
          .slice(0, Math.max(0, first))
          .reverse()
          .find((l) => l.text.trim() === layout!.header!.trim())?.box
      : undefined
    const at = (b: Region) => b.y + b.height
    const pad = Math.min(0.11, Math.max(0.02, ...boxes.map((b) => b.height * 1.4)))
    const top = Math.min(...boxes.map((b) => b.y)),
      end = Math.max(...boxes.map(at))
    const header = head
      ? {
          x: 0,
          y: Math.max(0, head.y - head.height * 0.6),
          width: 1,
          height:
            Math.min(top, at(head) + head.height * 0.6) - Math.max(0, head.y - head.height * 0.6),
        }
      : undefined
    const y = Math.max(
      0,
      top - pad,
      header ? at(header) : 0,
      ...others.filter((b) => at(b) < top).map(at),
    )
    const bottom = Math.min(1, end + pad, ...others.filter((b) => b.y > end).map((b) => b.y))
    const region = { x: 0, y, width: 1, height: bottom - y }
    if (
      !bound(row, rows, region) ||
      (header &&
        (header.height <= 0 || [anchor(row), ...others].some((b) => b && inside(b, header))))
    )
      return skip('Multiple or uncertain row anchors. Select a single row to check.')
    const local = { identity, kind, region, header }
    const settled = (reason: string): Route => ({ ...local, priority: 0, reason })
    if (
      read.maskedLines?.some((n) => source.includes(n)) ||
      /[*•?…]|xx/i.test(row.ocr.posting ?? '')
    )
      return settled('Masked digits need an unobscured document.')
    if (needPosting) {
      if (!e.posting)
        return settled('A complete posting reference is required before checking other fields.')
      return { ...local, priority: 8, reason: 'Confirm the weak reference on its own row.' }
    }
    if (needStatus && row.trace.some((t) => t.key === 'status') && (!table || header)) {
      if (row.trace.some((t) => t.key === 'status' && t.reason?.startsWith('Conflicting')))
        return settled('Conflicting printed statuses require review.')
      return {
        ...local,
        priority: 9,
        reason: table
          ? 'Inspect the direction using its column header.'
          : 'Read the unclear status beside this posting.',
      }
    }
    if (needCurrency) {
      const amount = row.trace.find((t) => t.key === 'amount')
      if (amount?.box && amount.raw && /\d/.test(amount.raw)) {
        if (/[?*…]|\.$/.test(amount.raw) || amount.box.x + amount.box.width > 0.996)
          return settled('Show the complete right edge before checking this amount.')
        const b = amount.box
        const margin = Math.min(0.04, b.height * 0.6)
        const top = Math.max(y, b.y - margin)
        if (top <= b.y && bottom >= at(b))
          return {
            identity,
            kind: 'currency',
            priority: 6,
            region: {
              x: Math.max(0, b.x - margin),
              y: top,
              width: Math.min(1, b.x + b.width + margin) - Math.max(0, b.x - margin),
              height: Math.min(bottom, at(b) + margin) - top,
            },
            reason: 'Inspect the currency and digits. Hidden characters require a new image.',
          }
      }
    }
    if (needRecipient) {
      const recipient = e.beneficiary!
      const parts = lines.slice(recipient.line, recipient.endLine + 1)
      if (recipient.line >= 0 && parts.length && parts.length <= 4) {
        const top = Math.max(0, parts[0].box.y - 0.01)
        const area = {
          x: 0,
          y: top,
          width: 1,
          height: Math.min(1, at(parts.at(-1)!.box) + 0.01) - top,
        }
        if (!others.some((b) => inside(b, area)))
          return {
            identity,
            kind: 'beneficiary',
            priority: 5,
            region: area,
            reason: 'Inspect the unclear recipient. A visual answer cannot release the hold.',
          }
      }
    }
    if (verifyFirst && !e.issues.length && ['posted', 'pending', 'initiated'].includes(e.status))
      return {
        ...local,
        priority: 1,
        reason: 'You requested a second reading of the first eligible transfer.',
      }
    return settled(
      e.issues.length
        ? 'A clearer document is needed. A model cannot resolve this issue.'
        : 'No unresolved visual field.',
    )
  })
}
