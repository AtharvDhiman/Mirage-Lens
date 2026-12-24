import { afterEach, describe, expect, it, vi } from 'vitest'
import { prepareOcrPixels } from '../apps/web/src/lens/ocrPixels'
import { checkPreview } from '../apps/web/src/lens/review'
import { evidence } from '../apps/web/src/lens/investigation'
import type { Audit } from '../apps/web/src/lens/audit'

const { createWorker } = vi.hoisted(() => ({ createWorker: vi.fn() }))
vi.mock('tesseract.js', () => ({ createWorker, OEM: { LSTM_ONLY: 1 }, PSM: { SINGLE_BLOCK: 6 } }))

const image = { naturalWidth: 64, naturalHeight: 64 } as HTMLImageElement
function pixels(tone: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(64 * 64 * 4)
  for (let i = 0; i < 64 * 64; i++) {
    const value = tone(i % 64, Math.floor(i / 64))
    data.set([value, value, value, 255], i * 4)
  }
  return data
}

function canvas(data: Uint8ClampedArray) {
  const context = {
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: () => ({ data }),
    putImageData: vi.fn(),
  }
  vi.stubGlobal('document', {
    baseURI: 'https://test.invalid/lens/',
    createElement: vi.fn(() => ({
      getContext: () => context,
      toBlob: (done: BlobCallback) => done(new Blob(['png'])),
    })),
  })
  vi.stubGlobal('window', globalThis)
  return context
}
afterEach(() => vi.unstubAllGlobals())

describe('Pixel evidence', () => {
  it('ignores a solid header or sidebar but catches a clipped digit beside either', () => {
    for (const band of [(x: number) => x < 14, (_x: number, y: number) => y < 14]) {
      const rgba = pixels((x, y) => (band(x, y) ? 35 : 242))
      canvas(rgba)
      expect(checkPreview(image)).not.toContain('edge')
      // Three visible horizontal strokes of a numeral cut at the right.
      for (const top of [27, 33, 39])
        for (let y = top; y < top + 2; y++)
          for (let x = 58; x < 64; x++) rgba.set([30, 30, 30, 255], (y * 64 + x) * 4)
      expect(checkPreview(image)).toContain('edge')
    }
  })

  it('does not exempt a short rule or a stripe interrupted in the middle', () => {
    for (const end of [32, 63]) {
      canvas(pixels((x, y) => (y >= 20 && y < 31 && x < end && x !== 28 ? 0 : 255)))
      expect(checkPreview(image)).toContain('edge')
    }
  })

  it('keeps a faint mark on soft light and dark surfaces without changing alpha', () => {
    for (const dark of [false, true]) {
      const original = pixels((x, y) => {
        const tone = Math.min(240, 150 + 18 * Math.hypot(x - 32, y - 32))
        return dark ? 255 - tone : tone
      })
      const prepared = original.slice()
      prepareOcrPixels(prepared, 64, 1, true)
      const center = (32 * 64 + 32) * 4
      expect(prepared[center]).toBeLessThan(50)
      expect(prepared[0]).toBeGreaterThan(200)
      expect(prepared[center + 3]).toBe(255)
      expect(original[center]).toBe(dark ? 105 : 150)
    }
  })
})

function reading(value: string, numberScore: number, confidence = 91) {
  const text = 'Total ' + value
  const line = {
    text,
    confidence,
    bbox: { x0: 16, y0: 16, x1: 96, y1: 32 },
    words: [
      { text: 'Total', confidence: 96 },
      { text: value, confidence: numberScore },
    ],
  }
  return { data: { text, blocks: [{ paragraphs: [{ lines: [line] }] }] } }
}

async function reader() {
  const context = canvas(pixels(() => 255))
  const worker = { recognize: vi.fn(), setParameters: vi.fn(), terminate: vi.fn() }
  createWorker.mockResolvedValue(worker)
  const { scanText } = await import('../apps/web/src/lens/ocr')
  const request = new AbortController()
  const scan = (progress = vi.fn() as (message: string) => void) =>
    scanText(image, request.signal, progress)
  return { worker, context, scan, request }
}

describe('OCR highlights on a shared row', () => {
  async function locate(left: string, right: string, x = 100) {
    const { worker, scan } = await reader()
    const text = left + ' ' + right
    const line = {
      text,
      confidence: 95,
      bbox: { x0: 8, y0: 16, x1: 152, y1: 32 },
      words: [
        { text: left, confidence: 95, bbox: { x0: 8, y0: 16, x1: 56, y1: 32 } },
        { text: right, confidence: 95, bbox: { x0: x, y0: 16, x1: 152, y1: 32 } },
      ],
    }
    worker.recognize.mockResolvedValueOnce({
      data: { text, blocks: [{ paragraphs: [{ lines: [line] }] }] },
    })
    const { lines } = await scan()
    const doc: Audit = {
      kind: 'receipt',
      checks: [],
      fields: [
        { key: 'tax', label: 'Tax', value: left, line: 0 },
        { key: 'total', label: 'Total', value: right, line: 0 },
      ],
    }
    return { lines, doc }
  }

  it('uses actual word coordinates without changing the raw row or its index', async () => {
    const { lines, doc } = await locate('$2.35', '$17.90')
    const tax = evidence(doc, lines, 'tax')
    const total = evidence(doc, lines, 'total')
    expect(tax.box?.x).toBe(8 / 160)
    expect(total.box?.x).toBe(100 / 160)
    expect(total.line).toBe(lines[0])
    expect(tax.line?.text).toBe('$2.35 $17.90')
    doc.fields[1].value = '17.90'
    expect(evidence(doc, lines, 'total').box).toBe(lines[0].box)
  })

  it('falls back to the original row for repeats, partial figures and overlapping boxes', async () => {
    for (const { lines, doc } of [
      await locate('$2.35', '$2.35'),
      await locate('$2.35', '$17.'),
      await locate('$2.35', '$17.90', 20),
    ])
      expect(evidence(doc, lines, 'tax').box).toBe(lines[0].box)
  })
})

describe('Confidence on numeric words', () => {
  it('accepts corroboration only from an exact, confident repeat at a second scale', async () => {
    const { worker, context, scan } = await reader()
    worker.recognize
      .mockResolvedValueOnce(reading('$18.10', 24))
      .mockResolvedValueOnce(reading('$18.10', 83))
    const result = await scan()
    expect(result.lines).toEqual([
      { text: 'Total $18.10', confidence: 83, box: { x: 0.1, y: 0.1, width: 0.5, height: 0.1 } },
    ])
    expect(context.drawImage.mock.calls.map((args) => args.slice(-2))).toEqual([
      [160, 160],
      [128, 128],
    ])
    expect(document.createElement).toHaveBeenCalledOnce()
    expect(worker.terminate).toHaveBeenCalledOnce()
  })

  it('keeps the original text and weak score on disagreement, repeated doubt or retry failure', async () => {
    for (const repeat of [
      reading('$18.11', 98),
      reading('$18.10', 48),
      reading('$18.10', 98, 54),
      null,
    ]) {
      const { worker, scan } = await reader()
      worker.recognize.mockResolvedValueOnce(reading('$18.10', 24))
      if (repeat) worker.recognize.mockResolvedValueOnce(repeat)
      else worker.recognize.mockRejectedValueOnce(Error('Unavailable'))
      const result = await scan()
      expect(result.text).toBe('Total $18.10')
      expect(result.lines[0].confidence).toBe(24)
      expect(worker.terminate).toHaveBeenCalledOnce()
    }
  })

  it('never promotes an uncertain line and avoids retrying clear amounts', async () => {
    for (const confidence of [44, 96]) {
      const { worker, scan } = await reader()
      worker.recognize.mockResolvedValueOnce(reading('$18.10', 96, confidence))
      expect((await scan()).lines[0].confidence).toBe(confidence)
      expect(worker.recognize).toHaveBeenCalledOnce()
    }
  })

  it('discards the first pass when the user cancels during a recheck', async () => {
    const { worker, request, scan } = await reader()
    worker.recognize.mockResolvedValueOnce(reading('$18.10', 31))
    await expect(scan(() => request.abort())).rejects.toThrow('cancelled')
    expect(worker.recognize).toHaveBeenCalledOnce()
    expect(worker.terminate).toHaveBeenCalledOnce()
  })
})
