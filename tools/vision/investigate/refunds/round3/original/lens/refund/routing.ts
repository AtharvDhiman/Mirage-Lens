import type { Input, Row } from './types'
import type { Region } from '../ocr'

export const rowVersion = 'refund-row-3'
export const callLimit = 4
export type Kind = NonNullable<Input['visual']>[number]['kind']
export const questions: Record<Kind, string> = {
  status:
    'What is the transaction status? Return the exact words around credited, including any future wording.',
  posting: 'Copy the posting ID exactly including any * or ? marks.',
  direction:
    'Transcribe the first transaction including the column heading, posting ID and amount.',
}
export type Route = {
  identity: string
  kind: Kind
  region?: Region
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
export function plan(rows: Row[], read: Input): Route[] {
  return rows.map((row) => {
    const { event: e, layout } = row
    const text = row.lines.join(' ')
    const masked =
      /[?*•…]|[Xx]{2,}/.test(text) || read.maskedLines?.some((n) => layout?.sourceLines.includes(n))
    const table = !!(layout?.balance || layout?.header || /\bbalance\b/i.test(text))
    const kind: Kind =
      masked || (e.status === 'posted' && !/\d/.test(e.posting))
        ? 'posting'
        : table
          ? 'direction'
          : 'status'
    const identity = row.identity ?? ''
    const skip = (reason: string): Route => ({ identity, kind, priority: 0, reason })
    if (!identity || !read.lines?.length)
      return skip('No reliable row location. Select the printed row manually.')
    const context = ['order', 'invoice', 'payment', 'unrelated', 'cashback', 'estimate'].includes(
      e.status,
    )
    const weak =
      e.issues.length ||
      row.disputed.length ||
      e.status === 'unknown' ||
      (e.status === 'posted' && (!(e.order || e.group) || !e.posting || !/[0-9]/.test(e.posting)))
    const candidate = masked
      ? [5, 'Possible hidden characters']
      : weak
        ? [4, 'Missing or disputed field']
        : table
          ? [3, 'Check transaction column against balance']
          : !context &&
              /\b(will|should|could|would|expected|pending|by friday|was not|not yet|if)\b/i.test(
                text,
              )
            ? [2, 'Check completion wording']
            : e.status === 'posted'
              ? [1, 'First posted row spot check']
              : undefined
    if (!candidate) return skip('Clear approval or context. No visual check needed.')
    const source = layout?.sourceLines.length ? layout.sourceLines : row.trace.map((t) => t.line)
    const relevant = source.filter(
      (n) =>
        n >= 0 &&
        read.lines?.[n] &&
        !/^\s*(?:order|refund|destination|invoice|customer|merchant)\b/i.test(read.lines[n].text),
    )
    const boxes = (relevant.length ? relevant : source).flatMap((i) =>
      read.lines?.[i]?.box ? [read.lines[i].box] : [],
    )
    if (!boxes.length) return skip('Cannot localize this row. Choose a region manually.')
    const header = layout?.header && read.lines.find((l) => l.text.trim() === layout.header?.trim())
    if (table && header) boxes.push(header.box)
    // Full width retains a faint badge even when OCR only saw its label.
    const pad = Math.min(0.11, Math.max(0.02, ...boxes.map((b) => b.height * 1.4)))
    const top = Math.min(...boxes.map((b) => b.y)),
      end = Math.max(...boxes.map((b) => b.y + b.height))
    const other = rows
      .filter((r) => r !== row)
      .map(anchor)
      .filter((b): b is Region => !!b)
    const y = Math.max(
      0,
      top - pad,
      ...other.filter((b) => b.y + b.height < top).map((b) => b.y + b.height),
    )
    const bottom = Math.min(1, end + pad, ...other.filter((b) => b.y > end).map((b) => b.y))
    const region = { x: 0, y, width: 1, height: bottom - y }
    if (!bound(row, rows, region))
      return skip('Multiple or uncertain row anchors. Select a single row to check.')
    return { identity, kind, region, priority: Number(candidate[0]), reason: String(candidate[1]) }
  })
}
