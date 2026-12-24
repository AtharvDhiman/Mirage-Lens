import { scanText, type TextLine } from '../ocr'
import { parseMoney } from './money'
import { extract } from './parse'
import type { Changes, Input } from './types'

// This evidence belongs to a particular decoded image and OCR pass. Keep the
// original transcript and the historical, text-only parser unchanged.
type Check = { line: number; repeat?: Pick<TextLine, 'text' | 'confidence'> }
export type Reading = Input & { rupeeLines?: Check[] }

const candidate =
  /^(?:(?:(?:approved refund|approved|refund|transaction|posted|credit|payment|debit) )?(?:amount|value|total)\s*[:=]?\s*)?([¥￥])\s*(\d[\d,.]*)$/i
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

function matches(ink: Ink, w: number, h: number, digits: string, labelled: boolean) {
  const spans = runs(ink, w, h)
  const at = spans.length - digits.length - 1
  if (at < 0 || labelled !== at > 0) return false
  const symbol = spans[at]
  if (!rupee(ink, symbol)) return false
  const height = symbol.bottom - symbol.top
  // Refuse detached marks (e.g. a question mark OCR guessed as a 7),
  // missing digits, obscured cents, and punctuation aligned as digits.
  for (let i = 0; i < digits.length; i++) {
    const span = spans[at + 1 + i]
    if (!/\d/.test(digits[i])) {
      if (span.top < symbol.top + 0.55 * height) return false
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
    const { text, confidence } = scan.lines[0]
    return { text, confidence }
  }
}

export async function checkCurrency(
  image: HTMLImageElement,
  scan: { text: string; lines: TextLine[] },
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  if (!/[¥￥]/.test(scan.text) || otherCurrency.test(scan.text)) return
  const { naturalWidth: w, naturalHeight: h } = image
  const lines: Check[] = []
  let repeats = 0
  const raw = scan.text.split('\n')
  if (raw.length !== scan.lines.length || raw.length > 256) return
  for (const [i, line] of scan.lines.entries()) {
    const match = candidate.exec(line.text)
    if (!match || raw[i] !== line.text || parseMoney('₹' + match[2]) === null) continue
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
      if (
        !confirmsRupee(
          ctx.getImageData(0, 0, width, height),
          match[2],
          !line.text.startsWith(match[1]),
        )
      )
        continue
      if (line.confidence >= 65) lines.push({ line: i })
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

export function extractReading(id: string, input: Reading, changes: Changes = {}, page = 0) {
  if (!input.rupeeLines?.length) return extract(id, input, changes, page)
  const raw = input.raw.split('\n')
  const lines = input.lines?.slice()
  for (const { line, repeat } of input.rupeeLines) {
    raw[line] = raw[line].replace(/[¥￥]/, '₹')
    if (repeat && lines?.[line]) lines[line] = { ...lines[line], confidence: repeat.confidence }
  }
  return extract(id, { ...input, lines, raw: raw.join('\n') }, changes, page)
}
