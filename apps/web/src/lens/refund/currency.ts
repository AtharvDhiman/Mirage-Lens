import { scanText, type TextLine } from '../ocr'
import { parseMoney } from './money'
import { header, rowCells, type Header } from './layout'
import { extract } from './parse'
import type { Changes, Input } from './types'

// This evidence belongs to a particular decoded image and OCR pass. Keep the
// original transcript and the historical, text-only parser unchanged.
type Recheck = Pick<TextLine, 'text' | 'confidence'>
type Check = { line: number; repeat?: Recheck; omitted?: string }
type CellCheck = {
  line: number
  word: number
  count: number
  box: TextLine['box']
  repeat: Recheck
  rowRepeat?: Recheck
}
export type Reading = Input & { rupeeLines?: Check[]; cells?: CellCheck[] }

const candidate =
  /^(?:(?:(?:approved refund|approved|refund|transaction|posted|credit|payment|debit) )?(?:amount|value|total)\s*[:=]?\s*)?([¥￥]?)\s*(\d[\d,.]*)$/i
const otherCurrency = /\b(?:JPY|CNY|CNH|RMB|USD|EUR|GBP|AUD|CAD|AED|yen|yuan|renminbi)\b|[$£€]/i

type Ink = (x: number, y: number) => boolean
type Span = { left: number; right: number; top: number; bottom: number }

// A yen glyph has a fork at the top and a vertical stem at the bottom.
// Require both long upper strokes of ₹ and the diagonal, rightward leg.
function rupee(ink: Ink, { left, right, top, bottom }: Span) {
  const w = right - left
  const h = bottom - top
  if (w < 8 || h < 14 || w / h < 0.4 || w / h > 1.13) return false
  let bars = 0,
    inBar = false,
    first = 0,
    head = 1,
    tail = 0
  for (let y = 0; y < h; y++) {
    let start = w,
      end = 0,
      run = 0,
      longest = 0
    for (let x = 0; x < w; x++) {
      if (!ink(x + left, y + top)) {
        run = 0
        continue
      }
      start = Math.min(start, x)
      end = x + 1
      longest = Math.max(longest, ++run)
    }
    if (!longest || (y > 0.72 * h && end - start > 0.66 * w) || (y > 0.92 * h && start < 0.32 * w))
      return false
    if (y < 0.45 * h) {
      const bar = longest >= 0.7 * w
      if (bar && !inBar) {
        if (!bars) {
          if (y > 0.13 * h || start > 0.21 * w || end < 0.89 * w) return false
          first = y
        } else if (y - first < 0.13 * h || y - first > 0.38 * h) return false
        bars++
      }
      inBar = bar
    }
    const center = (start + end) / (2 * w)
    if (y >= 0.49 * h && y < 0.68 * h) head = Math.min(head, center)
    if (y >= Math.floor(0.87 * h)) tail = Math.max(tail, center)
  }
  return bars === 2 && head < 0.49 && tail > 0.55 && tail - head > 0.23
}

// Align the OCR suffix with separate runs of ink, from right to left. Do
// not guess where a symbol falls by dividing the line into equal widths.
function runs(ink: Ink, w: number, h: number) {
  const spans: Span[] = []
  for (let x = 0; x < w; x++) {
    let top = h,
      bottom = 0
    for (let y = 0; y < h; y++) {
      if (ink(x, y)) {
        top = Math.min(top, y)
        bottom = y + 1
      }
    }
    if (!bottom) continue
    const prev = spans.at(-1)
    if (prev && prev.right === x) {
      prev.right++
      prev.top = Math.min(prev.top, top)
      prev.bottom = Math.max(prev.bottom, bottom)
    } else spans.push({ left: x, right: x + 1, top, bottom })
  }
  return spans
}

// A decimal point can sit directly under the end of a slanted digit. The
// horizontal projection then looks continuous despite two isolated shapes.
// Only split a short, lower-right punctuation mark at a clear ink boundary.
// Never split a centered dot (e.g. '?' mistaken for '7') from a digit.
function splitPoint(ink: Ink, span: Span): Span[] {
  const { left, right, top, bottom } = span
  const height = bottom - top
  if (height < 12 || right - left > height * 1.6) return [span]
  for (let x = right - 1; x > left && right - x <= height * 0.4; x--) {
    let first = bottom,
      last = top
    for (let y = top; y < bottom; y++) {
      if (!ink(x, y)) continue
      first = Math.min(first, y)
      last = y + 1
    }
    if (first < top + height * 0.68) {
      if (x === right - 1 || first > top + height * 0.25 || last > top + height * 0.6) break
      const at = x + 1
      let low = bottom,
        high = top
      for (let j = at; j < right; j++)
        for (let y = top; y < bottom; y++)
          if (ink(j, y)) {
            low = Math.min(low, y)
            high = Math.max(high, y + 1)
          }
      if (low - last < 2 || high - low > height * 0.35 || right - at < 2) break
      return [
        { ...span, right: at },
        { left: at, right, top: low, bottom: high },
      ]
    }
  }
  return [span]
}

function matches(
  ink: Ink,
  w: number,
  h: number,
  digits: string,
  labelled: boolean,
  digitsArea?: Span[],
) {
  const spans = runs(ink, w, h)
  if (digits.includes('.')) {
    const rightDigits = digits.length - 1 - digits.lastIndexOf('.')
    const position = spans.length - rightDigits - 1
    if (position >= 0) spans.splice(position, 1, ...splitPoint(ink, spans[position]))
  }
  const at = spans.length - digits.length - 1
  if (at < 0 || labelled !== at > 0) return false
  const symbol = spans[at]
  if (!rupee(ink, symbol)) return false
  const last = spans.at(-1)!
  if (symbol.left === 0 || last.right === w || symbol.top === 0 || symbol.bottom === h) return false
  const first = spans[at + 1]
  if (!first || first.left - symbol.right > symbol.bottom - symbol.top) return false
  if (digitsArea)
    digitsArea.push({
      left: first.left,
      right: last.right,
      top: Math.min(...spans.slice(at + 1).map((s) => s.top)),
      bottom: Math.max(...spans.slice(at + 1).map((s) => s.bottom)),
    })
  const height = symbol.bottom - symbol.top
  // Refuse detached marks (e.g. a question mark OCR guessed as a 7),
  // missing digits, obscured cents, and punctuation aligned as digits.
  for (let i = 0; i < digits.length; i++) {
    const span = spans[at + 1 + i]
    if (!/\d/.test(digits[i])) {
      if (
        span.top < symbol.top + 0.55 * height ||
        span.bottom === h ||
        span.right - span.left > 0.46 * height
      )
        return false
      continue
    }
    if (
      Math.abs(span.top - symbol.top) > 0.18 * height ||
      Math.abs(span.bottom - symbol.bottom) > 0.18 * height
    )
      return false
    for (let y = span.top; y < span.bottom; y++) {
      let x = span.left
      while (x < span.right && !ink(x, y)) x++
      if (x === span.right) return false
    }
  }
  return true
}

function bothThresholds(frame: ImageData, test: (ink: Ink, w: number, h: number) => boolean) {
  const { data, width, height } = frame
  const gray = new Uint8Array(width * height)
  let lo = 255,
    hi = 0,
    sum = 0
  for (let i = 0; i < gray.length; i++) {
    const j = 4 * i
    const value = (gray[i] = (3 * data[j] + 6 * data[j + 1] + data[j + 2]) / 10)
    lo = Math.min(lo, value)
    hi = Math.max(hi, value)
    sum += value
  }
  if (hi - lo < 80) return false
  const light = sum / gray.length > (lo + hi) / 2
  return [0.44, 0.56].every((fraction) => {
    const cutoff = lo + fraction * (hi - lo)
    return test(
      (x, y) => (light ? gray[y * width + x] < cutoff : gray[y * width + x] > cutoff),
      width,
      height,
    )
  })
}

export function confirmsRupee(frame: ImageData, digits: string, labelled: boolean) {
  return bothThresholds(frame, (ink, w, h) => matches(ink, w, h, digits, labelled))
}

// A question mark can be transcribed as a 7 even on an unambiguous INR line.
// Require a detached dot inside the body of what OCR claims is a digit.
// This is only negative evidence. Never recover the hidden value.
export function detachedDigits(frame: ImageData, digits: string) {
  return bothThresholds(frame, (ink, w, h) => {
    const spans = runs(ink, w, h).slice(-digits.length)
    if (spans.length !== digits.length) return false
    return spans.some(({ left, right, top, bottom }, i) => {
      const height = bottom - top
      if (!/\d/.test(digits[i]) || height < 12 || height < h * 0.52) return false
      let gap = 0
      for (let y = top + Math.floor(height * 0.48); y < bottom; y++) {
        let x = left
        while (x < right && !ink(x, y)) x++
        if (x === right) gap++
        else {
          if (gap >= Math.max(2, height * 0.075) && bottom - y <= 0.32 * height) return true
          gap = 0
        }
      }
      return false
    })
  })
}

export function checkMasks(image: HTMLImageElement, lines: TextLine[]) {
  const masked: number[] = []
  const { naturalWidth: w, naturalHeight: h } = image
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) return
  try {
    for (const [i, line] of lines.slice(0, 256).entries()) {
      const amount = /(?:\bINR|₹|Rs\.?)\s*([0-9][0-9,.]{1,20})\s*$/i.exec(line.text)
      if (!amount) continue
      const b = line.box
      const x = Math.max(0, Math.floor(b.x * w) - 1),
        y = Math.max(0, Math.floor(b.y * h) - 1)
      const width = Math.min(w, Math.ceil((b.x + b.width) * w) + 1) - x
      const height = Math.min(h, Math.ceil((b.y + b.height) * h) + 1) - y
      if (width < 20 || height < 12 || width > 4096 || height > 256) continue
      canvas.width = width
      canvas.height = height
      ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
      if (detachedDigits(ctx.getImageData(0, 0, width, height), amount[1])) masked.push(i)
    }
  } finally {
    canvas.width = canvas.height = 0
  }
  return masked.length ? masked : undefined
}

// A weak whole-page reading must be corroborated independently. A crop
// gives Tesseract a different scale and segmentation without changing digits.
async function repeatLine(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  progress: (s: string) => void,
  checkEveryWord = false,
) {
  const pad = Math.ceil(canvas.height / 2)
  const crop = document.createElement('canvas')
  crop.width = canvas.width + pad * 2
  crop.height = canvas.height + pad * 2
  const ctx = crop.getContext('2d')
  if (!ctx) return
  // Extend the paper color around the row.
  ctx.drawImage(canvas, 0, 0, 1, 1, 0, 0, crop.width, crop.height)
  ctx.drawImage(canvas, pad, pad)
  const row = new Image()
  row.src = crop.toDataURL()
  await row.decode()
  signal.throwIfAborted()
  const scan = await scanText(row, signal, progress)
  if (scan.lines.length === 1 && scan.lines[0].confidence >= 65) {
    const { text, confidence, words } = scan.lines[0]
    if (checkEveryWord) {
      if (!words?.length || words.map((w) => w.text).join(' ') !== text) return
      return {
        text,
        confidence: Math.min(confidence, ...words.map((w) => w.confidence)),
      }
    }
    return { text, confidence }
  }
}

export async function checkCurrency(
  image: HTMLImageElement,
  scan: { text: string; lines: TextLine[] },
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  if (!/\d/.test(scan.text) || otherCurrency.test(scan.text)) return
  const { naturalWidth: w, naturalHeight: h } = image
  const lines: Check[] = []
  let repeats = 0
  const raw = scan.text.split('\n')
  if (raw.length !== scan.lines.length || raw.length > 256) return
  for (const [i, line] of scan.lines.entries()) {
    const match = candidate.exec(line.text)
    if (!match || raw[i] !== line.text || parseMoney('₹' + match[2]) === null) continue
    const missing = !match[1]
    const labelled = !line.text.startsWith(match[1] || match[2])
    if (missing && (!labelled || !/\.\d{2}$/.test(match[2]))) continue
    const b = line.box
    const x = Math.floor(w * b.x) - 2,
      y = Math.floor(h * b.y) - 2
    const width = Math.ceil(w * (b.x + b.width)) + 2 - x
    const height = Math.ceil(h * (b.y + b.height)) + 2 - y
    if (x < 0 || y < 0 || x + width > w || y + height > h || width > 4096 || height > 256) continue
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    try {
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) continue
      ctx.fillStyle = '#121214'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
      const regions: Span[] = []
      if (
        !bothThresholds(ctx.getImageData(0, 0, width, height), (ink, w, h) =>
          matches(ink, w, h, match[2], labelled, regions),
        )
      )
        continue
      // A bare number is never currency evidence. Require the complete glyph
      // at both contrasts and an independent reading of the exact digits.
      if (missing) {
        if (++repeats > 3) continue
        const left = Math.min(...regions.map((r) => r.left))
        const right = Math.max(...regions.map((r) => r.right))
        const top = Math.min(...regions.map((r) => r.top))
        const bottom = Math.max(...regions.map((r) => r.bottom))
        if (left <= 0 || right >= width || top <= 0 || bottom >= height) continue
        const cell = document.createElement('canvas')
        cell.width = right - left + 2
        cell.height = bottom - top + 2
        const digits = cell.getContext('2d')
        if (!digits) continue
        digits.drawImage(
          canvas,
          left - 1,
          top - 1,
          cell.width,
          cell.height,
          0,
          0,
          cell.width,
          cell.height,
        )
        const repeat = await repeatLine(cell, signal, progress)
        cell.width = cell.height = 0
        if (repeat && repeat.text === match[2]) lines.push({ line: i, omitted: match[2], repeat })
      } else if (line.confidence >= 65) lines.push({ line: i })
      else if (++repeats <= 2) {
        const repeat = await repeatLine(canvas, signal, progress)
        if (
          repeat &&
          (repeat.text === line.text || repeat.text === line.text.replace(match[1], '₹'))
        )
          lines.push({ line: i, repeat })
      }
    } catch {
      signal.throwIfAborted()
      // If a canvas cannot be inspected, keep the original uncertainty.
    } finally {
      canvas.width = canvas.height = 0
    }
  }
  return lines.length ? lines : undefined
}

// Re-read from the original bitmap. A crop must have paper on every side.
async function repeatBox(
  image: HTMLImageElement,
  box: TextLine['box'],
  signal: AbortSignal,
  progress: (s: string) => void,
  checkEveryWord = false,
) {
  const { naturalWidth: w, naturalHeight: h } = image
  const x = Math.floor(w * box.x) - 3,
    y = Math.floor(h * box.y) - 3
  const width = Math.ceil(w * (box.x + box.width)) + 3 - x,
    height = Math.ceil(h * (box.y + box.height)) + 3 - y
  if (
    x < 1 ||
    y < 1 ||
    x + width >= w ||
    y + height >= h ||
    width > 2048 ||
    height > 256 ||
    width < 12 ||
    height < 12
  )
    return
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  try {
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return
    ctx.fillStyle = '#121214'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image, x, y, width, height, 0, 0, width, height)
    return await repeatLine(canvas, signal, progress, checkEveryWord)
  } catch {
    signal.throwIfAborted()
  } finally {
    canvas.width = canvas.height = 0
  }
}

// IDs are case-sensitive. Never fold two IDs together. A weak word may be
// re-segmented if it alone pulled down the confidence of a whole table row.
// The new cell AND a separate whole-row scan must agree exactly, including
// case, punctuation, every digit, empty-column markers and adjacent amounts.
function referenceRow(lines: TextLine[], line: number, word: number, repeat: Recheck) {
  const item = lines[line]
  const words = item?.words
  const original = words?.[word]
  const complete = /^(?!.*xx)(?=.*\d)[a-z\d][a-z\d._/-]{1,95}$/i
  if (
    !words ||
    !original ||
    !(repeat.confidence >= 85 && repeat.confidence <= 100) ||
    !(original.confidence < 65 && item.confidence === original.confidence) ||
    !complete.test(original.text) ||
    !complete.test(repeat.text) ||
    original.text.toUpperCase() !== repeat.text.toUpperCase() ||
    words.map((w) => w.text).join(' ') !== item.text ||
    !words.every((w, i) => i === word || w.confidence >= 65)
  )
    return
  let table: Header | undefined
  for (let i = line - 1; i >= 0; i--) {
    const prev = lines[i]
    if (prev.text.includes(':')) return
    table = header(prev.text, prev)
    if (!table) continue
    // Neither crop includes the heading. A high average can hide a weak
    // "Credit" or "Debit" label even if every amount on the row is clear.
    if (
      !prev.words?.every((w) => w.confidence >= 65) ||
      prev.words.map((w) => w.text).join(' ') !== prev.text
    )
      return
    break
  }
  if (!table || table.weak) return
  const { cells, unresolved } = rowCells(table, item.text, item)
  const refs = cells?.filter((c) => c.name === 'posting' || c.name === 'transaction')
  if (
    unresolved ||
    refs?.length !== 1 ||
    refs[0].value !== original.text ||
    refs[0].box?.x !== original.box.x ||
    lines.some(
      (l, i) => i !== line && l.text.toUpperCase().split(/\s+/).includes(repeat.text.toUpperCase()),
    )
  )
    return
  return words.map((w, i) => (i === word ? repeat.text : w.text)).join(' ')
}

// Weak cells use a separate native crop. Keep the original scan intact.
export async function checkCells(
  image: HTMLImageElement,
  lines: TextLine[],
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const checks: CellCheck[] = []
  let table: Header | undefined
  let budget = 3
  for (const [line, item] of lines.slice(0, 256).entries()) {
    const heading = header(item.text, item)
    if (heading) {
      table = heading
      continue
    }
    if (!table || !item.words?.length || !item.words.some((word) => word.confidence < 65)) continue
    if (/\b(?:status|destination|posting id|refund id|order id|amount)\s*:/i.test(item.text)) {
      table = undefined
      continue
    }
    const { cells, unresolved } = rowCells(table, item.text, item)
    if (!cells || unresolved || table.weak) continue
    for (const cell of cells) {
      const { box, value, name, confidence } = cell
      if (!box || (confidence ?? 100) >= 65 || !budget) continue
      const isReference = name === 'posting' || name === 'transaction'
      if (
        isReference
          ? !/^(?!.*xx)(?=.*\d)[a-z\d][a-z\d._/-]+$/i.test(value)
          : !['credit', 'debit', 'amount'].includes(name) || parseMoney(value) === null
      )
        continue
      const word = item.words.findIndex((w) => Math.abs(w.box.x - box.x) < 0.000001)
      if (word < 0) continue
      const count = value.split(' ').length
      if (
        item.words
          .slice(word, word + count)
          .map((w) => w.text)
          .join(' ') !== value
      )
        continue
      budget--
      const repeat = await repeatBox(image, box, signal, progress, isReference)
      if (!repeat) continue
      const expectedRow = isReference && budget && referenceRow(lines, line, word, repeat)
      if (expectedRow) {
        budget--
        const rowRepeat = await repeatBox(image, item.box, signal, progress, true)
        if (rowRepeat && rowRepeat.confidence >= 80 && rowRepeat.text === expectedRow) {
          checks.push({ line, word, count, box, repeat, rowRepeat })
          continue
        }
      }
      if (repeat.text === value && repeat.confidence >= 65)
        checks.push({ line, word, count, box, repeat })
    }
  }
  return checks.length ? checks : undefined
}

export function extractReading(id: string, input: Reading, changes: Changes = {}, page = 0) {
  if (!input.rupeeLines?.length && !input.cells?.length) return extract(id, input, changes, page)
  const raw = input.raw.split('\n')
  const lines = input.lines?.slice()
  for (const { line, repeat, omitted } of input.rupeeLines ?? []) {
    if (omitted) {
      if (
        lines?.[line]?.text !== raw[line] ||
        !raw[line].endsWith(omitted) ||
        repeat?.text !== omitted ||
        repeat.confidence < 65
      )
        continue
      raw[line] = raw[line].slice(0, -omitted.length) + '₹' + omitted
    } else raw[line] = raw[line].replace(/[¥￥]/, '₹')
    if (repeat && lines?.[line]) lines[line] = { ...lines[line], confidence: repeat.confidence }
  }
  for (const { line, word, count, repeat, box, rowRepeat } of input.cells ?? []) {
    const item = lines?.[line],
      words = item?.words?.slice()
    if (!lines || !item || !words || repeat.confidence < 65 || item.text !== raw[line]) continue
    const cell = words.slice(word, word + count)
    if (rowRepeat) {
      const original = cell[0]?.box
      if (
        count !== 1 ||
        !original ||
        !(['x', 'y', 'width', 'height'] as const).every(
          (k) => Math.abs(box[k] - original[k]) < 0.000001,
        ) ||
        !(rowRepeat.confidence >= 80 && rowRepeat.confidence <= 100) ||
        rowRepeat.text !== referenceRow(lines, line, word, repeat)
      )
        continue
      words[word] = { ...words[word], ...repeat }
      raw[line] = rowRepeat.text
      lines[line] = { ...item, words, ...rowRepeat }
      continue
    }
    if (
      cell.length !== count ||
      cell.map((w) => w.text).join(' ') !== repeat.text ||
      !cell.every(
        (w) =>
          w.box.x >= box.x - 0.000001 &&
          w.box.x + w.box.width <= box.x + box.width + 0.000001 &&
          w.box.y >= box.y - 0.000001 &&
          w.box.y + w.box.height <= box.y + box.height + 0.000001,
      )
    )
      continue
    for (let j = word; j < word + count; j++)
      words[j] = { ...words[j], confidence: Math.max(words[j].confidence, repeat.confidence) }
    lines[line] = { ...item, words }
  }
  return extract(id, { ...input, lines, raw: raw.join('\n') }, changes, page)
}
