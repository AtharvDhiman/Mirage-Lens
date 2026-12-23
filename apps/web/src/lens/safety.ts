import {
  audit,
  compareFieldValues,
  reviewLayout,
  completeLayoutUnits,
  checkPrecision,
  incompleteFigure,
  isMoneyField,
  labelKey,
  shortDecimal,
  type Audit,
  type Kind,
} from './audit'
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

// An explicit label on an inline amount is stronger than an inferred column.
// Never reconstruct a layout at a clipped edge.
function reading(text: string, mode: Kind | undefined, clipped: boolean) {
  const plain = audit(text, {}, mode)
  const layout =
    !clipped &&
    (plain.checks.some((c) => c.status === 'unknown') || (!mode && plain.kind === 'other'))
      ? reviewLayout(text)
      : undefined
  if (layout) {
    const candidate = audit(layout.text, {}, mode)
    const inline = 'inline' in layout && !!layout.inline
    const needsUnit =
      'needsUnit' in layout && layout.needsUnit === 'discount' ? 'discount' : undefined
    if (
      (candidate.kind === plain.kind ||
        (inline &&
          !mode &&
          plain.kind === 'other' &&
          ['receipt', 'transfer'].includes(candidate.kind))) &&
      completeLayoutUnits(candidate, needsUnit) &&
      candidate.checks.length &&
      candidate.checks.every((c) => c.status !== 'unknown')
    ) {
      const locate = (data: Audit) => ({
        ...data,
        fields: data.fields.map((f) => ({ ...f, line: layout.source[f.line] ?? -1 })),
      })
      const first = locate(candidate)
      // Inline values have explicit labels in the original text. Show these
      // verbatim tokens in the comparison, never the entire line as Amount.
      return {
        plain: inline ? first : plain,
        inline,
        needsUnit,
        first,
        reason: layout.reason,
        apply: (edits: Record<string, string>) => locate(audit(layout.text, edits, mode)),
      }
    }
  }
  return {
    plain,
    first: plain,
    inline: false,
    needsUnit: undefined,
    reason: '',
    apply: (edits: Record<string, string>) => audit(text, edits, mode),
  }
}

// Scan each original transcript too. A partial number can be hidden from the
// regular parser by a preceding column (for example "3.00% Close price $206.").
// Only an explicit adjacent label can identify which field is affected.
function obscuredKeys(text: string, first: Audit) {
  const keys = new Set<string>()
  const numeric = (key: string) => isMoneyField(key) || key === 'quantity' || key === 'return'
  for (const f of first.fields) {
    if (numeric(f.key) && incompleteFigure.test(f.value)) keys.add(f.key)
  }
  let prior = ''
  for (const line of text.split(/[\r\n|;]+/)) {
    const clean = line
      .normalize('NFKC')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .trim()
    const last = prior
    prior = clean
    const index = clean.search(incompleteFigure)
    if (index < 0) continue
    // The closest label wins, including a label following a previous value.
    // Preserve "tax on fee" and "total paid" as complete labels.
    let prefix =
      clean
        .slice(0, index)
        .split(/(?:\d[%)]?|,)\s+(?=[A-Za-z])/)
        .at(-1) ?? ''
    if (!/[a-z]/i.test(prefix) && !/\d/.test(last)) prefix = last
    const words = prefix.trim().split(/\s+/).slice(-10)
    while (words.length) {
      const key = labelKey(words.join(' ') + ' ')
      if (key && numeric(key)) {
        keys.add(key)
        break
      }
      words.shift()
    }
  }
  return keys
}

// A dropped or misread currency sign can turn a short discount into a much
// larger one. Do not infer the unit or remove a leading digit by arithmetic.
function missingUnits(doc: Audit) {
  const amounts = doc.fields.filter(
    (f) => isMoneyField(f.key) && compareFieldValues(f.key, f.value, f.value) === 'Same',
  )
  const explicit = (f: (typeof amounts)[number]) => /[a-z$€£₹¥]/i.test(f.value)
  if (amounts.filter(explicit).length < 2) return []
  return amounts.filter((f) => !explicit(f)).map((f) => f.key)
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
  const primary = reading(raw, mode, clipped)
  const secondary = reading(peer, mode, clipped)
  const original = primary.first
  const selected = Object.keys(edits).length ? primary.apply(edits) : original
  const other = secondary.first
  // Preserve disagreements from the untouched reader outputs in the comparison.
  const rows = aligned(primary.plain, secondary.plain)
  const differences = peer ? rows.filter((r) => r.diff !== 'Same' && !!(r.value || r.second)) : []
  const disputed = differences.filter((r) => !privateKeys.has(r.key))
  const ocr =
    scan.text === raw && original.kind === selected.kind
      ? original
      : scan.text === peer && other.kind === selected.kind
        ? other
        : reading(scan.text, selected.kind, clipped).first
  const weak = ocr.fields.filter(
    (f) => !privateKeys.has(f.key) && f.value && (scan.lines[f.line]?.confidence ?? 100) < 65,
  )
  const warnings: string[] = []
  const hidden = new Set([
    ...obscuredKeys(raw, original),
    ...obscuredKeys(peer, other),
    ...missingUnits(original),
    ...missingUnits(other),
  ])
  // Field comparison intentionally treats $2.0 and $2.00 as equal in
  // arithmetic. They are not equivalent evidence of which digits were visible.
  if (peer) {
    for (const field of other.fields) {
      const selectedValue = original.fields.find((f) => f.key === field.key)?.value ?? ''
      const precision = checkPrecision(field.key, selectedValue, field.value)
      const inspect =
        precision === 'inspect' &&
        !clipped &&
        original.kind === other.kind &&
        disputed.length === 1 &&
        disputed[0].key === field.key &&
        [original, other].every(
          (read) =>
            read.checks.length > 0 &&
            read.checks.every((check) => check.status !== 'unknown') &&
            completeLayoutUnits(read),
        )
      if (precision && !inspect) hidden.add(field.key)
      // A separately listed charge on the second reader may change the sum.
      // Make the reviewer supply its value instead of approving its omission.
      if (isMoneyField(field.key) && !selectedValue && field.value) hidden.add(field.key)
    }
  }
  const relevant = [...selected.fields, ...other.fields]
  const required = [...hidden].filter((key) => {
    const field = relevant.find((f) => f.key === key)
    return (
      field &&
      (!Object.hasOwn(edits, key) ||
        compareFieldValues(key, field.value, field.value) !== 'Same' ||
        (isMoneyField(key) && !completeLayoutUnits(selected)))
    )
  })
  const missingLabels = required.map((key) => relevant.find((f) => f.key === key)!.label).join(', ')
  // Independent agreement may corroborate a fully labeled inline response.
  // Never use the calculated total to decide which transcription to accept.
  const corroborated =
    !!peer &&
    !clipped &&
    !visionOnly &&
    !required.length &&
    original.kind === other.kind &&
    primary.inline !== secondary.inline &&
    !(primary.inline ? secondary.reason : primary.reason) &&
    !disputed.length &&
    !weak.length &&
    [original, other].every(
      (read) =>
        read.checks.length > 0 &&
        read.checks.every((c) => c.status !== 'unknown') &&
        !shortDecimal(read) &&
        completeLayoutUnits(read),
    )
  const firstShort = shortDecimal(original)
  const short =
    firstShort && !Object.hasOwn(edits, firstShort.key) ? firstShort : shortDecimal(selected)
  // A general confirmation cannot settle a possibly truncated amount.
  // Re-entering the same one-place amount is valid when that is what is printed.
  const missingDigit =
    short && !Object.hasOwn(edits, short.key)
      ? short.label +
        ' has one decimal digit where the other amounts have two. In the ' +
        short.label +
        ' field, clear the amount and retype exactly what you see, even if unchanged. Leave it blank if unreadable.'
      : ''
  if (missingDigit) warnings.push(missingDigit)
  if (primary.reason && !corroborated) warnings.push(primary.reason)
  if (secondary.reason && !corroborated && primary.reason !== secondary.reason)
    warnings.push('Other reader used a different layout. ' + secondary.reason)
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
  if (clipped) warnings.push('Possible missing digits. Use a complete image with every edge visible.')
  const unassigned = original.unassignedAmount || other.unassignedAmount
  if (unassigned)
    warnings.push('A reader found an unassigned amount. Check a clearer image of the full breakdown.')
  if (weak.length)
    warnings.push('Low OCR confidence for ' + weak.map((f) => f.label).join(', ') + '.')
  // The generic confirmation control only clears visual review issues.
  // For a precision-only warning, offer a single action in the field itself.
  const issues = warnings.length > (missingDigit ? 1 : 0)
  if (missingLabels)
    warnings.unshift(
      'Incomplete evidence for ' +
        missingLabels +
        '. Enter the full figure and its unit from a readable original. Leave it blank if any part is hidden.',
    )
  const incomplete = !!missingLabels || !!missingDigit || clipped || !!unassigned
  const hold = incomplete || (issues && !reviewed)
  const canConfirm = issues && !incomplete
  const fields = [
    ...selected.fields,
    ...rows.filter((r) => !selected.fields.some((f) => f.key === r.key)),
  ]
  const result: Audit = {
    ...selected,
    fields: fields.map((f) =>
      required.includes(f.key) && !Object.hasOwn(edits, f.key) ? { ...f, value: '' } : f,
    ),
    checks: missingLabels
      ? selected.checks.map((c) => ({
          ...c,
          status: 'unknown',
          detail: 'Cannot verify ' + missingLabels + ' from the supplied readings.',
        }))
      : missingDigit
        ? selected.checks.map((c) => ({
            ...c,
            status: 'unknown',
            detail: 'Re-enter ' + short!.label + ' from the image to check this calculation.',
          }))
        : hold
          ? selected.checks.map((c) => ({
              ...c,
              status: 'unknown',
              detail:
                'Pending visual review. ' +
                (c.status === 'unknown' ? c.detail : 'Provisional calculation only. ' + c.detail),
            }))
          : selected.checks,
  }
  return {
    original,
    result,
    ocr,
    rows,
    differences,
    hold,
    warnings,
    issues,
    required,
    corroborated,
    canConfirm,
  }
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
