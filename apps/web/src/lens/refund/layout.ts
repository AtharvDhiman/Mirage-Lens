import type { Region, TextLine } from '../ocr'
import type { Row } from './types'
type Layout = NonNullable<Row['layout']>
type Word = NonNullable<TextLine['words']>[number]
type Column = { name: string; box?: Region }
type Cell = Column & { value: string; confidence?: number }

function span(words: Word[]) {
  if (!words.length) return
  const x = Math.min(...words.map((w) => w.box.x)),
    y = Math.min(...words.map((w) => w.box.y))
  return {
    x,
    y,
    width: Math.max(...words.map((w) => w.box.x + w.box.width)) - x,
    height: Math.max(...words.map((w) => w.box.y + w.box.height)) - y,
  }
}
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase()
const token =
  /\b(?:running balance|balance|amount|debit|credit|status|date|destination|(?:posting|order|refund|payment|transaction|install?ment)(?: id| ref)?)\b/gi
export function header(raw: string, line?: TextLine) {
  if (/[:\d]/.test(raw)) return
  const labels = [...raw.matchAll(token)]
  if (
    labels.length < 3 ||
    !labels.some((m) => /debit|credit|amount/i.test(m[0])) ||
    !labels.some((m) => /balance|posting|transaction/i.test(m[0]))
  )
    return
  if (raw.replace(token, '').replace(/[|;,\s]/g, '')) return
  const columns: Column[] = []
  const words = line?.words ?? []
  let j = 0
  for (const [text] of labels) {
    const name = tidy(text)
      .replace(/^(?:running )/, '')
      .replace(/ (?:id|ref)$/, '')
    let box: Region | undefined
    const start = j
    while (j < words.length && /^[|;]$/.test(words[j].text)) j++
    const first = j
    let label = ''
    while (j < words.length && label.length < text.length)
      label = tidy(label + ' ' + words[j++].text)
    if (label === tidy(text)) box = span(words.slice(first, j))
    else j = start
    columns.push({ name, box })
  }
  return { raw, columns, weak: !!line && line.confidence < 65 }
}
export type Header = NonNullable<ReturnType<typeof header>>
const center = (b: Region) => b.x + b.width / 2
// An empty cell has no text position. Use the measured header positions and
// the line's actual words, never the order of two equally valued amounts.
function positioned(columns: Column[], words: Word[]): Cell[] | undefined {
  if (!words.length || !columns.every((c) => c.box)) return
  const groups: Word[][] = columns.map(() => [])
  const xs = columns.map((c) => center(c.box!))
  if (xs.some((x, i) => i > 0 && x <= xs[i - 1])) return
  for (const word of words) {
    const x = center(word.box)
    let j = 0
    while (j + 1 < xs.length && x > (xs[j] + xs[j + 1]) / 2) j++
    const spacing = Math.min(xs[j] - (xs[j - 1] ?? -Infinity), (xs[j + 1] ?? Infinity) - xs[j])
    if (Math.abs(x - xs[j]) > spacing * 0.47) return
    groups[j].push(word)
  }
  return groups.map((group, j) => ({
    name: columns[j].name,
    value: group.map((w) => w.text).join(' '),
    box: span(group),
    confidence: group.length ? Math.min(...group.map((w) => w.confidence)) : undefined,
  }))
}

export function rowCells(table: Header, raw: string, line?: TextLine) {
  const { columns } = table
  const separators = /[|;]/
  let cells = !separators.test(raw) && line?.words ? positioned(columns, line.words) : undefined
  const values = separators.test(raw)
    ? raw.split(/\s*[|;]\s*/)
    : raw
        .replace(/(INR|₹|Rs\.?)\s+(?=[\d,])/gi, '$1~')
        .split(/\s+/)
        .map((v) => v.replace('~', ' '))
  if (!cells && values.length === columns.length) {
    cells = columns.map(({ name }, i) => ({ name, value: values[i] }))
  }
  // Preserve legible amount and reference for targeted inspection, without
  // assigning a direction when whitespace has destroyed one empty column.
  let unresolved = false
  if (!cells && !separators.test(raw) && values.length + 1 === columns.length) {
    const side = columns.findIndex((c) => c.name === 'debit' || c.name === 'credit')
    if (
      side >= 0 &&
      /^(?:credit|debit)$/.test(columns[side + 1]?.name) &&
      columns[side].name !== columns[side + 1].name
    ) {
      unresolved = true
      cells = columns.flatMap(({ name }, i) =>
        i === side + 1
          ? []
          : [{ name: i === side ? 'amount' : name, value: values[i > side ? i - 1 : i] }],
      )
    }
  }
  return { cells: cells?.filter((c) => c.value && !/^(?:[-—–]|n\/a)$/i.test(c.value)), unresolved }
}
export function rowLayout(header?: string): Layout {
  return { header, sourceLines: [], excluded: [] }
}
// This local key only associates observations from the same document. A
// replacement, segmentation change, or geometry change must invalidate it.
// The session separately checks the image's digest before reusing pixels.
export function rowIdentity(
  source: number[],
  lines: string[],
  locations: TextLine[] | undefined,
  header: string | undefined,
  part: number,
) {
  const signature = JSON.stringify([
    header,
    part,
    source.map((i) => [
      i,
      lines[i],
      locations?.[i]?.box,
      locations?.[i]?.words?.map((w) => [w.text, w.box]),
    ]),
  ])
  let a = 2166136261,
    b = 5381
  for (let i = 0; i < signature.length; i++) {
    const c = signature.charCodeAt(i)
    a = Math.imul(a ^ c, 16777619)
    b = Math.imul(b, 33) ^ c
  }
  return 'r3-' + (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36)
}
