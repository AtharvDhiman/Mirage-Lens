import { audit, compareFieldValues, type Audit, type Kind } from './audit'
import { privateKeys, type Scan } from './investigation'

// Keep each reader's original field set. A missing optional charge on the
// selected side must stay visible and editable in either direction.
export function aligned(a: Audit, b: Audit) {
  return [...new Set([...a.fields, ...b.fields].map((f) => f.key))].map((key) => {
    const left = a.fields.find((f) => f.key === key)
    const right = b.fields.find((f) => f.key === key)
    const value = left?.value ?? '',
      second = right?.value ?? ''
    return {
      key,
      label: left?.label ?? right!.label,
      line: left?.line ?? -1,
      value,
      second,
      diff: compareFieldValues(key, value, second),
    }
  })
}

export function reviewCase(
  raw: string,
  peer: string,
  edits: Record<string, string>,
  mode: Kind | undefined,
  scan: Scan,
  reviewed: boolean,
  clipped = false,
  visionOnly = false,
) {
  const original = audit(raw, {}, mode)
  const selected = audit(raw, edits, mode)
  const other = audit(peer, {}, mode)
  const rows = aligned(original, other)
  const differences = peer ? rows.filter((r) => r.diff !== 'Same' && !!(r.value || r.second)) : []
  const disputed = differences.filter((r) => !privateKeys.has(r.key))
  const ocr = audit(scan.text, {}, selected.kind)
  const weak = ocr.fields.filter(
    (f) => !privateKeys.has(f.key) && f.value && (scan.lines[f.line]?.confidence ?? 100) < 65,
  )
  const warnings: string[] = []
  if (disputed.length)
    warnings.push(
      'Check both readings for ' +
        disputed.map((r) => r.label).join(', ') +
        '. A value differs or is missing.',
    )
  if (peer && original.kind !== other.kind)
    warnings.push('Readers found different document types. Check the labels.')
  if (
    peer &&
    other.checks.some((c) => c.status === 'unknown') &&
    selected.checks.some((c) => c.status !== 'unknown') &&
    !disputed.length
  )
    warnings.push('Only one reader could complete this check.')
  if (visionOnly) warnings.push('No independent text scan. Check every figure against the image.')
  if (clipped) warnings.push('Possible missing digits. Leave unreadable values blank.')
  if (weak.length)
    warnings.push('Low OCR confidence for ' + weak.map((f) => f.label).join(', ') + '.')
  const hold = warnings.length > 0 && !reviewed
  const fields = [
    ...selected.fields,
    ...rows.filter((r) => !selected.fields.some((f) => f.key === r.key)),
  ]
  const result: Audit = {
    ...selected,
    fields,
    checks: hold
      ? selected.checks.map((c) => ({
          ...c,
          status: 'unknown',
          detail:
            'Pending visual review. ' +
            (c.status === 'unknown' ? c.detail : 'Provisional calculation only. ' + c.detail),
        }))
      : selected.checks,
  }
  return { original, result, ocr, rows, differences, hold, warnings, issues: warnings.length > 0 }
}

export function checkResponse(output: string, result: Audit, hold: boolean) {
  if (hold || !result.checks.length || result.checks.some((c) => c.status === 'unknown'))
    return 'Incomplete evidence. Do not use this answer to fill missing digits.'
  const amounts = (s: string) =>
    s.replaceAll('−', '-').match(/[+-]?[$£€₹¥]?[+-]?\d[\d,]*(?:\.\d+)?%?/g) ?? []
  const known = new Set(
    result.fields.filter((f) => !privateKeys.has(f.key)).flatMap((f) => amounts(f.value)),
  )
  if (amounts(output).some((value) => !known.has(value)))
    return 'This answer contains a figure outside the reviewed fields. Verify it in the image.'
  return 'Unverified response. Check it against the image.'
}

// Optional manual recovery after the unedited baseline. Never use arithmetic
// to pick a layout or fill a digit. Require a complete run of paired rows.
export function layoutSuggestion(text: string, original: Audit) {
  if (
    !original.checks.some((c) => c.status === 'unknown') ||
    text.length > 4096 ||
    /[?…]/.test(text)
  )
    return
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const n = lines.findIndex((l) => /[\d$€£₹¥]/.test(l))
  if (n < 0) return
  const money = /^[+\-−]?\s*[$€£₹¥]?\s*\d[\d,.]*%?$/
  let candidate: string | undefined,
    reason = ''
  const tail = lines.slice(n)
  if (
    tail.length >= 6 &&
    tail.length % 2 === 0 &&
    tail.every((l, i) => (i % 2 === 0 ? money.test(l) : /^[A-Za-z ]+$/.test(l)))
  ) {
    candidate = tail
      .flatMap((line, i) => (i % 2 === 0 ? [tail[i + 1] + ' ' + line] : []))
      .join('\n')
    reason = 'The reader may have put values before their labels.'
  } else {
    // A descriptive heading may be mistaken for a repeated amount label.
    const clean = lines.filter(
      (line, i) =>
        i >= n || !/\b(bill|invoice|department|schedule|store|summary|statement)$/i.test(line),
    )
    if (clean.length < lines.length) {
      candidate = clean.join('\n')
      reason = 'A heading may have been mistaken for a charge.'
    }
  }
  if (!candidate) return
  const proposed = audit(candidate, {}, original.kind)
  const changes = proposed.fields.filter(
    (f) =>
      !privateKeys.has(f.key) &&
      f.value &&
      f.line >= 0 &&
      original.fields.some((v) => v.key === f.key && v.value !== f.value) &&
      compareFieldValues(f.key, f.value, f.value) === 'Same',
  )
  if (
    !changes.length ||
    !original.fields.some((f) => changes.some((c) => f.key === c.key) && !f.value)
  )
    return
  const edits = Object.fromEntries(changes.map((f) => [f.key, f.value]))
  if (audit(text, edits, original.kind).checks.some((c) => c.status === 'unknown')) return
  return { edits, reason, summary: changes.map((f) => f.label + ' ' + f.value).join(' · ') }
}
