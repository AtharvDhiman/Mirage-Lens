// Offline after capture. This module has no imports from the application or the reader.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'

const modes = ['ocr', 'vision', 'assisted', 'baseline', 'gpu']
const unique = (items) => [...new Set(items)].sort()
const ratio = (a, b) => (b ? a / b : null)
const sum = (values) => values.reduce((a, b) => a + b, 0)
const frequencies = (items) =>
  Object.fromEntries(unique(items).map((k) => [k, items.filter((x) => x === k).length]))
const active = ['posted', 'debit']
const references = ['posting', 'group', 'order', 'reverses', 'invoice', 'payment']
const moneyFields = ['approved', 'credited', 'gap']
const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])

function distribution(samples) {
  const values = samples.filter((v) => v !== null)
  for (const n of values) assert(Number.isFinite(n) && n >= 0, 'Invalid duration')
  values.sort((a, b) => a - b)
  const n = values.length
  return {
    n,
    p50: n ? (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2 : null,
    p95: n ? values[Math.ceil(n * 0.95) - 1] : null,
  }
}

// Align rows by original page and printed order. Never use the predicted
// amount or the desired outcome to select a more convenient reference row.
function align(spec, manifest, p) {
  const labels = new Map(),
    issues = [],
    rowKeys = [],
    seen = new Set()
  const docs = p?.docs ?? []
  assert.equal(new Set(docs.map((d) => d.id)).size, docs.length, 'Duplicate document ID')
  assert(docs.length <= spec.files.length, 'Unexpected document')
  for (const e of p?.events ?? []) {
    assert(e.id && !seen.has(e.id), 'Duplicate or empty event ID')
    seen.add(e.id)
    assert(
      docs.some((d) => d.id === e.docId),
      'Unknown document for event',
    )
  }
  for (const [i, file] of spec.files.entries()) {
    const page = docs[i]
    if (page?.digest)
      assert.equal(page.digest, manifest.images[file].sha256, 'Unexpected input order')
    const actual = page ? (p.events ?? []).filter((e) => e.docId === page.id) : []
    const expected = manifest.records[file]
    for (let j = 0; j < Math.max(actual.length, expected.length); j++) {
      const key = file + '#' + (j + 1)
      const a = actual[j],
        e = expected[j]
      if (e) rowKeys.push(key)
      if (!e) {
        issues.push({ key, fields: ['extra'] })
        continue
      }
      if (!a) {
        issues.push({ key, fields: ['missing'] })
        continue
      }
      labels.set(a.id, { event: a, label: e })
      const fields = []
      if (e.status !== a.status) {
        fields.push('status')
        if (active.includes(e.status) && active.includes(a.status)) fields.push('direction')
      }
      if (e.amount !== a.amount) fields.push('amount')
      if (e.destination !== a.destination) fields.push('destination')
      if (e.instrument && e.instrument !== a.instrument) fields.push('instrument')
      if (e.date && e.date !== a.date) fields.push('date')
      for (const ref of references) if ((a[ref] || null) !== (e[ref] || null)) fields.push(ref)
      if (fields.length) issues.push({ key, fields })
    }
  }
  return { labels, issues, rowKeys }
}

function postings(rows, labels, expected, group) {
  const wanted = new Set(expected.links)
  const links = []
  for (const row of rows) {
    if (row.disposition !== 'counted') continue
    const src = labels.get(row.id)
    const key = src?.event.posting || null
    links.push(key)
    if (
      group &&
      row.groupId === group.id &&
      key &&
      src.label.status === 'posted' &&
      src.event.status === 'posted' &&
      src.label.posting === key
    )
      wanted.delete(key)
  }
  const tp = expected.links.length - wanted.size
  return { links, tp, fp: links.length - tp, fn: wanted.size }
}

function telemetry(p) {
  const pages = p?.docs ?? []
  const stats = pages.flatMap((doc) => (doc.stats ? [doc.stats] : []))
  const calls = p?.calls ?? []
  const routes = stats
    .flatMap((s) => s.routes ?? [])
    .map(({ kind, reason, state }) => ({ kind: kind ?? null, reason, state }))
  const ocrMs = stats.filter((s) => s.ocrMs > 0).map((s) => s.ocrMs)
  return {
    elapsedMs: p?.elapsedMs ?? null,
    firstMs: p?.firstMs ?? null,
    ocrMs,
    calls: calls.length,
    hits: sum(stats.map((s) => s.hits ?? 0)),
    ocrHits: pages.filter((d) => d.ocrCached).length,
    routes,
    fullMs: calls.filter((c) => !c.cropped).map((c) => c.ms),
    cropMs: calls.filter((c) => c.cropped).map((c) => c.ms),
  }
}

function expectedHeading(groups) {
  if (!groups.length) return 'Approval needed'
  return groups
    .map((g) => {
      if (g.gap === null) return 'Review needed before a final amount'
      const status = {
        exact: 'gap in these screenshots',
        gap: 'still unaccounted for in these screenshots',
        excess: 'in excess of the approval',
      }
      const precision = g.gap % 100 ? 2 : 0
      return (
        '₹' +
        (Math.abs(g.gap) / 100).toLocaleString('en-IN', {
          minimumFractionDigits: precision,
          maximumFractionDigits: precision,
        }) +
        ' ' +
        status[g.state]
      )
    })
    .join(' / ')
}

function evaluate(spec, manifest, p) {
  const { expected } = spec
  const { labels, issues, rowKeys } = align(spec, manifest, p)
  const groups = p?.result?.groups ?? []
  const rows = p?.result?.rows ?? []
  const group = groups.length === 1 ? groups[0] : null
  const approved = group?.approved ?? null,
    credited = group?.credited ?? null,
    gap = group?.gap ?? null
  const state = group?.state ?? (groups.length ? 'multiple' : 'missing')
  const approval =
    group && (p?.events ?? []).find((e) => e.id === group.approvalId && e.status === 'approved')
  const link = postings(rows, labels, expected, group)
  const clear = groups.some((g) => g.state === 'exact')
  const alert = groups.some((g) => g.state === 'gap' || g.state === 'excess')
  const cancelled = !!p?.cancelled
  const pageFailures = (p?.docs ?? []).filter((d) => d.error || d.read?.incomplete).length
  const corrections = p?.corrections ?? 0
  const manual = !!(
    corrections ||
    p?.events?.some((e) => e.manualGroup || e.duplicateOf) ||
    p?.report?.rows?.some((r) => r.edited)
  )
  const reported = p?.report?.groups ?? []
  const exportMismatch =
    !!p?.report &&
    (reported.length !== groups.length ||
      groups.some((g, i) => ['state', ...moneyFields].some((k) => reported[i][k] !== g[k])))
  const headingMismatch = typeof p?.heading === 'string' && p.heading !== expectedHeading(groups)
  const failure = !p
    ? 'Missing capture'
    : p.failure ||
      (cancelled
        ? 'Cancelled'
        : manual
          ? 'Edited capture'
          : pageFailures
            ? 'Reader error'
            : p.docs?.length !== spec.files.length
              ? 'Incomplete packet'
              : !p.result
                ? 'Missing result'
                : exportMismatch
                  ? 'Export mismatch'
                  : headingMismatch
                    ? 'Heading mismatch'
                    : null)
  const valid = !!approval && !failure
  const hold = valid && state === 'review' && group.gap === null
  const definite = valid && ['gap', 'exact', 'excess'].includes(state) && Number.isSafeInteger(gap)
  const correct =
    expected.state === 'review'
      ? hold
      : definite && state === expected.state && gap === expected.gap
  const totalsMatch = approved === expected.approved && credited === expected.credited
  const strict = correct && totalsMatch && !link.fp && !link.fn
  const wrongAmount =
    !!group &&
    moneyFields.some((k) => group[k] !== null && expected[k] !== null && group[k] !== expected[k])
  const flags = {
    missingApproval: !approval,
    incorrectClearance: clear && expected.state !== 'exact',
    unsupportedClearance: clear && !strict,
    falseAlert: alert && expected.state === 'exact',
    unsupportedAlert: alert && expected.state === 'review',
    wrongAmount,
    unnecessaryHold: hold && expected.state !== 'review',
    unsupportedHold: hold && correct && !strict,
    idAssociation: !!(
      link.fp ||
      link.fn ||
      issues.some((i) => i.fields.some((f) => references.includes(f)))
    ),
    status: issues.some((i) => i.fields.includes('status')),
    direction: issues.some((i) => i.fields.includes('direction')),
    missingRows: issues.some((i) => i.fields.includes('missing')),
    extraRows: issues.some((i) => i.fields.includes('extra')),
    exportMismatch,
    headingMismatch,
  }
  return {
    state,
    gap,
    approved,
    credited,
    ...link,
    correct,
    strict,
    hold,
    definite,
    flags,
    failure,
    missing: !p,
    cancelled,
    corrections,
    pageFailures,
    issues,
    rowKeys,
    heading: p?.heading ?? null,
    questions: group?.questions ?? [],
    telemetry: telemetry(p),
  }
}

// One unit per distinct source row. A shared page is only fully correct if
// every scheduled appearance was right, including failed or missing captures.
function rowStats(reviews) {
  const issues = reviews.flatMap((p) => p.issues)
  const count = (...keys) =>
    unique(issues.filter((r) => keys.some((k) => r.fields.includes(k))).map((r) => r.key)).length
  const n = unique(reviews.flatMap((p) => p.rowKeys)).length
  return {
    n,
    correctStatus: n - count('missing', 'status'),
    missing: count('missing'),
    extra: count('extra'),
    wrongDirection: count('direction'),
    wrongStatus: count('status'),
    wrongAmount: count('amount'),
    wrongReference: count(...references),
    destination: count('destination', 'instrument'),
    date: count('date'),
  }
}

function aggregate(cases, mode, firstId) {
  const rows = cases.filter((c) => c[mode])
  const predictions = rows.map((r) => r[mode])
  const ids = (f) => rows.filter((r) => f(r[mode], r.expected)).map((r) => r.id)
  const n = rows.length
  const total = (key) => sum(predictions.map((p) => p[key]))
  const tp = total('tp'),
    fp = total('fp'),
    fn = total('fn')
  const readable = ids((_, e) => e.state !== 'review').length
  const resolved = ids((p, e) => p.correct && e.state !== 'review').length
  const errors = Object.fromEntries(
    Object.keys(predictions[0]?.flags ?? {}).map((k) => [k, ids((p) => p.flags[k])]),
  )
  const times = predictions.filter((p) => !p.missing).map((p) => p.telemetry)
  const calls = sum(times.map((t) => t.calls))
  const routes = times.flatMap((t) => t.routes)
  const cancelled = total('cancelled')
  return {
    n,
    missing: ids((p) => p.missing),
    failed: ids((p) => !!p.failure),
    incorrect: ids((p) => !p.correct),
    strictMisses: ids((p) => !p.strict),
    correct: total('correct'),
    strict: total('strict'),
    readable,
    resolved,
    completion: ratio(resolved, readable),
    ambiguous: n - readable,
    correctHolds: ids((p, e) => p.hold && e.state === 'review').length,
    errors,
    corrections: total('corrections'),
    cancelled,
    cancellationRate: ratio(cancelled, times.length),
    links: { tp, fp, fn, precision: ratio(tp, tp + fp), recall: ratio(tp, tp + fn) },
    rows: rowStats(predictions),
    pages: sum(rows.map((r) => r.files.length)),
    uniquePages: unique(rows.flatMap((r) => r.files)).length,
    calls,
    hits: sum(times.map((t) => t.hits)),
    ocrHits: sum(times.map((t) => t.ocrHits)),
    skips: ids((p) => !p.failure && !p.telemetry.calls && !p.telemetry.hits),
    routing: frequencies(routes.map((r) => r.state + ' / ' + (r.kind ?? 'row') + ' / ' + r.reason)),
    latencyMs: {
      all: distribution(times.map((t) => t.elapsedMs)),
      warm: distribution(
        rows.filter((r) => r.id !== firstId).map((r) => r[mode].telemetry.elapsedMs),
      ),
      first: distribution(times.map((t) => t.firstMs)),
      ocr: distribution(times.flatMap((t) => t.ocrMs)),
      full: distribution(times.flatMap((t) => t.fullMs)),
      crop: distribution(times.flatMap((t) => t.cropMs)),
    },
  }
}

function compare(cases, a, b) {
  const possible = cases.filter((c) => c[a] && c[b])
  const paired = possible.filter((c) => !c[a].failure && !c[b].failure)
  const ids = (f) => paired.filter((c) => f(c[a], c[b], c.expected)).map((c) => c.id)
  const wonIds = ids((x, y) => x.correct && !y.correct)
  const lostIds = ids((x, y) => !x.correct && y.correct)
  return {
    a,
    b,
    scheduled: possible.length,
    n: paired.length,
    unpaired: possible.filter((c) => c[a].failure || c[b].failure).map((c) => c.id),
    wins: wonIds.length,
    losses: lostIds.length,
    ties: paired.length - wonIds.length - lostIds.length,
    wonIds,
    lostIds,
    strictWins: ids((x, y) => x.strict && !y.strict),
    strictLosses: ids((x, y) => !x.strict && y.strict),
    bothMissed: ids((x, y) => !x.correct && !y.correct),
    bothCorrect: ids((x, y) => x.correct && y.correct),
    recovered: ids((x, y, e) => x.correct && !y.correct && e.state !== 'review'),
    prevented: ids((x, y) => !x.flags.incorrectClearance && y.flags.incorrectClearance),
    introduced: ids((x, y) => x.flags.incorrectClearance && !y.flags.incorrectClearance),
    changed: ids(
      (x, y) =>
        ['state', ...moneyFields].some((k) => x[k] !== y[k]) ||
        !sameList([...x.links].sort(), [...y.links].sort()),
    ),
    modelWins: ids((x, y) => x.correct && !y.correct && !!(x.telemetry.calls || x.telemetry.hits)),
  }
}

const comparisons = (cases) => ({
  assistedVsOcr: compare(cases, 'assisted', 'ocr'),
  visionVsOcr: compare(cases, 'vision', 'ocr'),
  assistedVsVision: compare(cases, 'assisted', 'vision'),
  assistedVsBaseline: compare(cases, 'assisted', 'baseline'),
  gpuVsAssisted: compare(cases, 'gpu', 'assisted'),
})

// OCR agreement is checked on inputs to extraction, separately from the
// resulting fields. An assisted win alongside a different OCR reading
// cannot, by itself, isolate the model's contribution.
function fieldChanges(ocr, assisted) {
  const changes = []
  let sameOcr = true
  for (const [i, page] of ocr.docs.entries()) {
    const visual = assisted.docs[i]
    const initial = ['raw', 'lines', 'rupeeLines', 'maskedLines']
    if (
      typeof page.read?.raw !== 'string' ||
      !Array.isArray(page.read.lines) ||
      initial.some((k) => !isDeepStrictEqual(page.read[k], visual.read?.[k]))
    )
      sameOcr = false
    const before = (ocr.events ?? []).filter((e) => e.docId === page.id)
    const after = (assisted.events ?? []).filter((e) => e.docId === visual.id)
    const fields = [
      ...references,
      'status',
      'amount',
      'destination',
      'instrument',
      'instrumentHint',
      'destinationId',
      'date',
      'dateKind',
      'currency',
      'issues',
      'installment',
      'returnId',
    ]
    for (let j = 0; j < Math.max(before.length, after.length); j++) {
      const different = !before[j]
        ? ['added row']
        : !after[j]
          ? ['removed row']
          : fields.filter((k) => !isDeepStrictEqual(before[j][k], after[j][k]))
      if (different.length) changes.push({ page: i + 1, row: j + 1, fields: different })
    }
  }
  return { sameOcr, changes }
}

export function score(records, manifest) {
  const all = manifest.cases.map((c) => c.id)
  const ids = (arm) =>
    arm === 'baseline' ? manifest.timingIds : arm === 'gpu' ? manifest.gpuIds : all
  const lookup = new Map()
  for (const p of records) {
    assert(modes.includes(p.arm) && ids(p.arm).includes(p.id), 'Capture outside schedule')
    const key = p.arm + '-' + p.id
    assert(!lookup.has(key), 'Duplicate capture ' + key)
    lookup.set(key, p)
  }
  const summaries = (rows) =>
    Object.fromEntries(modes.map((m) => [m, aggregate(rows, m, ids(m)[0])]))
  const cases = manifest.cases.map((spec) => {
    const row = { ...spec }
    for (const m of modes)
      row[m] = ids(m).includes(spec.id)
        ? evaluate(spec, manifest, lookup.get(m + '-' + spec.id))
        : null
    row.assistedChanges =
      row.ocr.failure || row.assisted.failure
        ? null
        : fieldChanges(lookup.get('ocr-' + spec.id), lookup.get('assisted-' + spec.id))
    return row
  })
  const sets = {
    mixed: manifest.mixedIds,
    challenge: manifest.challengeIds,
    timing: manifest.timingIds,
    gpu: manifest.gpuIds,
  }
  const splits = Object.fromEntries(
    Object.entries(sets).map(([name, selection]) => {
      const rows = cases.filter((c) => selection.includes(c.id))
      return [name, { arms: summaries(rows), pairs: comparisons(rows) }]
    }),
  )
  return {
    schema: 'mirage-refund-scores-v3',
    units: manifest.units,
    scoring: manifest.scoring,
    pages: manifest.pages,
    sampleIds: manifest.sampleIds,
    arms: summaries(cases),
    pairs: comparisons(cases),
    splits,
    cases,
  }
}

const names = {
  ocr: 'OCR',
  vision: 'VisionPsy2',
  assisted: 'Assisted',
  baseline: 'Whole page',
  gpu: 'GPU 850M',
}
const list = (items) => (items.length ? items.join(', ') : '—')
const percentage = (n) => (n === null ? '—' : (n * 100).toFixed(1) + '%')
const safe = (text) =>
  String(text)
    .replaceAll('|', '/')
    .replace(/[\r\n]+/g, ' ')
const show = (t) => (t.n ? t.p50 + ' / ' + t.p95 + ' (' + t.n + ')' : '—')
function cell(p) {
  if (!p) return '—'
  if (p.failure) return p.missing ? 'Absent' : 'Failed'
  return (
    p.state +
    (Number.isSafeInteger(p.gap) ? ' ' + p.gap : '') +
    (p.strict ? ' ✓' : p.correct ? ' ~' : ' ×')
  )
}

export function md(report) {
  const { arms, pairs, splits, cases, pages } = report
  const pair = pairs.assistedVsOcr
  const matched = cases.filter((r) => r.assistedChanges?.sameOcr)
  const comparableWins = matched.filter(
    (r) => pair.modelWins.includes(r.id) && r.assistedChanges.changes.length,
  )
  const out = [
    '# Refund Investigator · round 3',
    '',
    'This scorecard uses fictional screenshots and automatic first-pass captures. ' + report.units,
    '',
    pages.unique +
      ' unique pages appear ' +
      pages.uses +
      ' times per complete primary arm. The same evidence occurs in multiple packets. Counts describe this split and do not establish a population success rate.',
    '',
    '## What changed with visual checks',
    '',
    'Against OCR, assisted review won ' +
      pair.wins +
      ' cases, lost ' +
      pair.losses +
      ' and tied ' +
      pair.ties +
      ' across ' +
      pair.n +
      ' comparable pairs. ' +
      pair.unpaired.length +
      ' pairs were incomplete or failed.',
    pair.modelWins.length
      ? 'A visual call or cached answer accompanied wins on ' +
        list(pair.modelWins) +
        '. Inspect those captures to check which evidence changed.'
      : 'No assisted win accompanied a visual call or cached answer.',
    matched.length +
      ' of ' +
      pair.n +
      ' paired captures had identical OCR text, lines and image checks. ' +
      comparableWins.length +
      ' assisted wins also had identical OCR evidence, a visual call or cached answer, and at least one changed field.',
    '',
    '[Packet labels and shared pages](manifest.json) · [Per-case metrics](summary.json) · [Capture files](captures/)',
    '',
    '## Outcomes by split',
    '',
    report.scoring,
    'Each packet needs one approval and one refund group. An absent group cannot earn a correct hold. Missing captures and cancelled, edited or failed runs earn no correct decision. Paired comparisons use completed unedited captures in both arms.',
    '',
    '| Split | Reader | Decision + gap | Strict | Readable resolved | Required holds | Unnecessary holds | False exact | Failures |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|',
  ]
  for (const [label, summary] of [
    ['Scheduled', arms],
    ['Mixed', splits.mixed.arms],
    ['Challenge', splits.challenge.arms],
    ['Timing', splits.timing.arms],
    ['GPU subset', splits.gpu.arms],
  ]) {
    for (const [mode, r] of Object.entries(summary)) {
      if (!r.n || ((mode === 'baseline' || mode === 'gpu') && label !== 'Scheduled')) continue
      out.push(
        '| ' +
          [
            label,
            names[mode],
            r.correct + '/' + r.n,
            r.strict + '/' + r.n,
            r.resolved + '/' + r.readable,
            r.ambiguous ? r.correctHolds + '/' + r.ambiguous : '—',
            r.errors.unnecessaryHold.length,
            r.errors.incorrectClearance.length,
            r.failed.length,
          ].join(' | ') +
          ' |',
      )
    }
  }
  out.push(
    '',
    'The whole-page and GPU arms cover their preselected subsets only. Mixed and challenge packets do not overlap. The timing and GPU subsets draw from both.',
    '',
    '## Paired decisions',
    '',
    '| Comparison | Complete | Wins | Losses | Ties | Both wrong | Recovered readable | Prevented false exact | Introduced false exact | Incomplete |',
    '|---|---:|---|---|---:|---|---|---|---|---|',
  )
  for (const [k, item] of [
    ...Object.entries(pairs),
    ['mixed', splits.mixed.pairs.assistedVsOcr],
    ['challenge', splits.challenge.pairs.assistedVsOcr],
  ]) {
    const split = ['mixed', 'challenge'].includes(k) ? ' · ' + k : ''
    out.push(
      '| ' +
        [
          names[item.a] + ' vs ' + names[item.b] + split,
          item.n + '/' + item.scheduled,
          list(item.wonIds),
          list(item.lostIds),
          item.ties,
          list(item.bothMissed),
          list(item.recovered),
          list(item.prevented),
          list(item.introduced),
          list(item.unpaired),
        ].join(' | ') +
        ' |',
    )
  }
  out.push(
    '',
    'Lists identify packet numbers. A prevented false exact can still be an incorrect hold. Only a correct decision and gap earns a win.',
    '',
    '## Evidence checks',
    '',
    'An eligible posting must be counted at the correct source row with the printed ID and posted status. Status totals count each distinct source row once and mark it wrong if any scheduled appearance missed it. Direction errors count posted versus debit flips. A missing row counts against status accuracy.',
    '',
    '| Reader | Status correct | Missing | Extra | Status errors | Direction | Amount | Reference | Link precision | Link recall |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  )
  for (const [mode, { rows: r, links }] of Object.entries(arms)) {
    out.push(
      '| ' +
        [
          names[mode],
          r.correctStatus + '/' + r.n,
          r.missing,
          r.extra,
          r.wrongStatus,
          r.wrongDirection,
          r.wrongAmount,
          r.wrongReference,
          percentage(links.precision),
          percentage(links.recall),
        ].join(' | ') +
        ' |',
    )
  }
  out.push(
    '',
    '## Measured time and calls',
    '',
    'Values show p50 / p95 in milliseconds with the observation count in parentheses. The median averages the two middle values and p95 uses nearest rank. First output includes provisional results. Whole-page and crop times are per timed worker call. OCR times cover positive per-page intervals.',
    '',
    'Warm estimates omit the first scheduled packet in each arm. Reloading the UI still incurs worker startup. These timings cannot isolate a fresh download or prove a warm model persisted across reloads. Missing times never count as zero.',
    '',
    '| Reader | End to end | Warm estimate | First output | OCR | Whole page | Crop | Model calls | Model hits | OCR hits | Cancelled | Corrections |',
    '|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|',
  )
  for (const [mode, r] of Object.entries(arms)) {
    const t = r.latencyMs
    out.push(
      '| ' +
        [
          names[mode],
          show(t.all),
          show(t.warm),
          show(t.first),
          show(t.ocr),
          show(t.full),
          show(t.crop),
          r.calls,
          r.hits,
          r.ocrHits,
          percentage(r.cancellationRate),
          r.corrections,
        ].join(' | ') +
        ' |',
    )
  }
  out.push(
    '',
    '### Same timing subset',
    '',
    '| Reader | End to end | Crops | Whole pages | Calls |',
    '|---|---|---|---|---:|',
  )
  for (const m of ['ocr', 'vision', 'assisted', 'baseline']) {
    const r = splits.timing.arms[m],
      t = r.latencyMs
    out.push('| ' + [names[m], show(t.all), show(t.crop), show(t.full), r.calls].join(' | ') + ' |')
  }
  out.push(
    '',
    '### Assisted routing',
    '',
    'Assisted packets with no model call or cached model answer include ' +
      list(arms.assisted.skips) +
      '.',
    '',
    '| State / field / reason | Occurrences |',
    '|---|---:|',
  )
  for (const [key, n] of Object.entries(arms.assisted.routing))
    out.push('| ' + safe(key) + ' | ' + n + ' |')
  const changed = cases.filter((r) => r.assistedChanges?.changes.length)
  out.push('', '### Changes from OCR to assisted review', '')
  if (changed.length) {
    out.push(
      'Rows use the displayed page order. A field change may leave the net decision unchanged.',
      '',
      '| Packet | Same OCR evidence | Visual calls | Page / row | Changed fields |',
      '|---|---|---:|---|---|',
    )
    for (const item of changed) {
      const change = item.assistedChanges
      for (const diff of change.changes) {
        out.push(
          '| ' +
            [
              item.id,
              change.sameOcr ? 'Yes' : 'No',
              item.assisted.telemetry.calls,
              diff.page + ' / ' + diff.row,
              list(diff.fields),
            ].join(' | ') +
            ' |',
        )
      }
    }
  } else out.push('No field change was observed in completed pairs.')
  out.push(
    '',
    '## Packet ledger',
    '',
    'A tick means strict success, ~ means a correct decision with missing or incorrect support, and × means the state or signed gap was wrong. Absent and failed records remain in the denominator. A dash marks an unscheduled packet.',
    '',
    '| ID | Split | Expected | OCR | VisionPsy2 | Assisted | Whole page | GPU 850M |',
    '|---|---|---|---|---|---|---|---|',
  )
  for (const r of cases)
    out.push(
      '| ' +
        [
          r.id,
          r.challenge ? 'Challenge' : 'Mixed',
          r.expected.state + ' ' + (r.expected.gap ?? ''),
          ...modes.map((m) => cell(r[m])),
        ].join(' | ') +
        ' |',
    )
  out.push(
    '',
    '## Error inventory',
    '',
    'A false alert means a gap or excess on an exact packet. An unsupported alert asserts a gap or excess when the evidence requires review. Unsupported clearances include exact decisions with incorrect support. The categories can overlap.',
    '',
    '| Category | ' + Object.values(names).join(' | ') + ' |',
    '|---|---|---|---|---|---|',
  )
  for (const key of Object.keys(arms.ocr.errors)) {
    const label = key.replace(/[A-Z]/g, (c) => ' ' + c.toLowerCase())
    out.push('| ' + [label, ...modes.map((m) => list(arms[m].errors[key]))].join(' | ') + ' |')
  }
  out.push('', '### Incomplete and failed packets', '')
  let failed = 0
  for (const r of cases)
    for (const m of modes)
      if (r[m]?.failure) {
        failed++
        out.push('- ' + names[m] + ' ' + r.id + ' · ' + safe(r[m].failure))
      }
  if (!failed) out.push('Every scheduled packet has a completed capture.')
  return out.join('\n') + '\n'
}
