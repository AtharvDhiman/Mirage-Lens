// Prepare the temporary OCR bitmap only. The preview, model input and
// evidence crops always come from the original image.
export function prepareOcrPixels(
  p: Uint8ClampedArray,
  width: number,
  scale: number,
  adaptive: boolean,
) {
  const stride = width * 4
  let sum = 0,
    lo = 255,
    hi = 0,
    strongest = 0
  for (let i = 0; i < p.length; i += 4) {
    p[i] = (3 * p[i] + 6 * p[i + 1] + p[i + 2]) / 10
    sum += p[i]
    if (!adaptive) continue
    lo = Math.min(lo, p[i])
    hi = Math.max(hi, p[i])
    if (i % stride) strongest = Math.max(strongest, Math.abs(p[i] - p[i - 4]))
    if (i >= stride) strongest = Math.max(strongest, Math.abs(p[i] - p[i - stride]))
  }
  const invert = sum < 128 * (p.length / 4)
  // A sharp edge crosses about one source pixel. Sharpen only when even
  // the strongest transition spans more than two, allowing for upscaling.
  const soft = adaptive && hi - lo > 40 && strongest * Math.max(1, scale) < (hi - lo) / 2
  const mid = (lo + hi) / 2
  // Keep the established contrast curve on already balanced screenshots.
  // On faint scans a fixed pivot can wash small punctuation into the paper.
  const pivot = adaptive && (soft || Math.abs(mid - 128) > 16) ? mid : invert ? 127 : 128
  const radius = Math.max(1, Math.round(1.5 * scale))
  const x = radius * 4,
    y = radius * stride
  for (let i = 0; i < p.length; i += 4) {
    let lum = p[i]
    if (soft && i >= y && i < p.length - y && i % stride >= x && i % stride < stride - x) {
      // A small Gaussian unsharp mask. Read the original luminance in
      // red and write to green so no extra full-size buffer is needed.
      const local =
        (p[i - y - x] +
          2 * p[i - y] +
          p[i - y + x] +
          2 * p[i - x] +
          4 * p[i] +
          2 * p[i + x] +
          p[i + y - x] +
          2 * p[i + y] +
          p[i + y + x]) /
        16
      lum += 1.5 * (lum - local)
    }
    p[i + 1] = p[i + 2] = (lum - pivot) * (invert ? -2.1 : 2.1) + 128
    if (!soft) p[i] = p[i + 1]
  }
  if (soft) for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1]
}
