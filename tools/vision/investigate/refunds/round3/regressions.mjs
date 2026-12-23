// Offline regression only. No saved labels, case IDs or commentary enter the reader.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { extract } from '../../../../../apps/web/src/lens/refund/parse.ts'
import { reconcile } from '../../../../../apps/web/src/lens/refund/reconcile.ts'
import { caseSchema } from '../../../../../apps/web/src/lens/refund/types.ts'
import { formatMoney } from '../../../../../apps/web/src/lens/refund/money.ts'

const pins = [
  {
    root: new URL('../', import.meta.url),
    freeze: 'f4c009d78522f1d0401890d99cf7a7c998bc759b649d395155384caed5d8d79d',
    results: '650a6a9c0e7a9926c85983e6c29e5d7103f8f6135fb4abb77cd8c6bbcd21ab97',
  },
  {
    root: new URL('../round2/', import.meta.url),
    freeze: '5c9261a916cb5e7298ca74cb224e0c96608b345205971178a72ff8a69cac9a0b',
    results: 'fd2fa47d54e6df6bc810348992f107b0d9d85fb2694562974d7cb1918064a9a4',
  },
]
const sha = (data) => createHash('sha256').update(data).digest('hex')
function archive({ root, freeze, results }) {
  const read = (file) => readFileSync(new URL(file, root))
  function checked(file, digest) {
    const body = read(file).toString('utf8').replaceAll('\r\n', '\n')
    assert.equal(sha(body), digest, 'Changed archive input ' + file)
    return JSON.parse(body)
  }
  const locks = checked('freeze.json', freeze).sha256
  const published = checked('results.json', results)
  const manifest = checked('manifest.json', published.manifestSha256)
  const groups = checked('groups.json', locks['groups.json'])
  const version = checked('saved/eval/config.json', locks['saved/eval/config.json']).model
  const pages = new Map()
  function load(file) {
    if (!pages.has(file)) {
      const digest = sha(read(file))
      const path = 'saved/' + file.replace(/\.png$/, '.json')
      const capture = checked(path, locks[path])
      assert.equal(capture.sha256, digest)
      assert.equal(manifest.images[file].sha256, digest)
      assert(!capture.error && capture.vision && capture.raw && capture.lines.length)
      const { raw, vision, lines } = capture
      pages.set(file, { raw, vision, lines, version })
    }
    return pages.get(file)
  }

  function replay(id, mode) {
    const { files } = groups.find((c) => c.id === id)
    const events = files.flatMap((file, i) => {
      const { raw, vision, lines, version } = load(file)
      const input =
        mode === 'ocr'
          ? { raw, lines, source: mode, version: 'Tesseract 7' }
          : mode === 'vision'
            ? { raw: '', vision, source: mode, version }
            : { raw, lines, vision, source: mode, version }
      return extract('d' + i, input, {}, i).map((row) => row.event)
    })
    caseSchema.parse({ schema: 'mirage-refund-v1', events })
    const result = reconcile(events)
    assert.deepEqual(result, reconcile([...events].reverse()))
    const group = result.groups.length === 1 ? result.groups[0] : undefined
    const rows = result.rows.map((r) => ({ ...r, event: events.find((e) => e.id === r.id) }))
    const links = rows.filter((r) => r.disposition === 'counted').map((r) => r.event.posting)
    const current = {
      state: group?.state ?? 'missing',
      gap: group?.gap ?? null,
      approved: group?.approved ?? null,
      credited: group?.credited ?? null,
      links,
    }
    // Consult the frozen key only after the current decision is complete.
    const spec = manifest.cases.find((c) => c.id === id)
    const old = published.cases.find((c) => c.id === id)[mode]
    assert.deepEqual(files, spec.files)
    const expected = spec.expected
    const matched =
      !!group &&
      ['state', 'gap', 'credited', 'approved'].every((k) => current[k] === expected[k]) &&
      JSON.stringify([...links].sort()) === JSON.stringify([...expected.links].sort()) &&
      rows
        .filter((r) => r.disposition === 'counted')
        .every(({ event: e }) => {
          const original = manifest.records[files[e.page]]?.[e.row]
          return (
            original?.posting === e.posting &&
            original?.status === 'posted' &&
            original.amount === e.amount
          )
        })
    const falseExact = result.groups.some((g) => g.state === 'exact') && !matched
    return { id, files, old, current, rows, matched, falseExact, questions: result.questions }
  }
  return { replay, pages }
}

const argumentsList = process.argv.slice(2)
const path =
  argumentsList.length === 1 && argumentsList[0].startsWith('--out=')
    ? argumentsList[0].slice(6)
    : argumentsList.length === 2 && argumentsList[0] === '--out'
      ? argumentsList[1]
      : undefined
if (argumentsList.length && (!path || !path.endsWith('.md')))
  throw Error('Use --out <new-report.md> or omit it for stdout.')

const studies = pins.map(archive)
const losses = ['11', '12', '13', '15', '17', '24', '26'].map((id) =>
  studies[1].replay(id, 'assisted'),
)
const controls = [
  [1, '01'],
  [1, '03'],
  [1, '25'],
  [2, '01'],
  [2, '03'],
].map(([round, id]) => ({
  round,
  ocr: studies[round - 1].replay(id, 'ocr'),
  vision: studies[round - 1].replay(id, 'vision'),
  assisted: studies[round - 1].replay(id, 'assisted'),
}))

const money = (v) => (v === null ? 'withheld' : formatMoney(v))
const decision = (v) =>
  v.state +
  ' · approval ' +
  money(v.approved) +
  ' · credited ' +
  money(v.credited) +
  ' · gap ' +
  money(v.gap)
const images = (r) => r.files.map((f) => f.slice(5, -4)).join(', ')
const references = (r) =>
  r.rows
    .filter((x) => x.event.posting || x.event.status === 'posted')
    .map(
      ({ event: e, disposition: d }) =>
        (e.posting || 'Missing ID') + ' ' + e.status + ' (' + d + ')',
    )
    .join(', ') || 'None'
const modes = ['ocr', 'vision', 'assisted']
const unresolved = (r) => r.questions.join(' ') || 'None'
function issue(r) {
  if (r.files.includes('eval/017.png'))
    return '017 lost both posting IDs in the model answer. OCR separates the ₹615 credit, equal debit and two balances.'
  if (r.files.includes('eval/023.png'))
    return '023 repeated the amount and status in one model answer. Only one printed posting supports the credit.'
  return '035 repeated the amount in one model answer. Other posting IDs remain separate.'
}

const output = [
  '# Archived refund regression checks',
  '',
  'These fictional screenshots were used during development. Each current result reuses the saved OCR lines and full-page VisionPsy2 answer appropriate to its mode. No model ran and there are no new timings. The comparison excludes pixel checks and targeted crops. It cannot establish a new model gain.',
  '',
  'The script checks the frozen file digests, runs the current parser and repeats reconciliation with the events reversed. A strict match requires exactly one group with the expected state, signed gap, approval, eligible subtotal and posting IDs from the correct source rows.',
  '',
  '## Round 2 assisted losses',
  '',
  '| Case | Pages | Original evidence and cause | Archived assisted | Current assisted | Posting references | Remaining review |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...losses.map((r) =>
    [
      '',
      r.id,
      images(r),
      issue(r),
      decision(r.old),
      decision(r.current),
      references(r),
      unresolved(r),
      '',
    ]
      .join(' | ')
      .trim(),
  ),
  '',
  'The archived assisted reader matched ' +
    losses.filter((r) => r.old.correct && r.old.evidenceMatch).length +
    '/7 of these selected cases. The current assisted replay matches ' +
    losses.filter((r) => r.matched).length +
    '/7.',
  '',
  '## Approval, clipping and mask controls',
  '',
  'Round 2 page 001 has repeated question marks between model fields. The complete approval is visible. Page 004 in each round cuts off the amount at the right edge. Round 1 page 039 hides a posting reference. OCR read letters where the image shows bullets. That packet originally produced an incorrect OCR-only result of ' +
    decision(controls.find((c) => c.round === 1 && c.ocr.id === '25').ocr.old) +
    '.',
  '',
  '| Packet | Pages | Archived assisted | Current assisted | Current OCR only | Current vision only | Assisted references | Remaining review |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...controls.map(({ round, ocr, vision, assisted: r }) =>
    [
      '',
      'R' + round + ' / ' + r.id,
      images(r),
      decision(r.old),
      decision(r.current),
      decision(ocr.current),
      decision(vision.current),
      references(r),
      unresolved(r),
      '',
    ]
      .join(' | ')
      .trim(),
  ),
  '',
  ...modes.map((mode) => {
    const arm = controls.map((c) => c[mode])
    return (
      '- ' +
      { ocr: 'OCR', vision: 'VisionPsy2 only', assisted: 'Assisted' }[mode] +
      ' controls achieved ' +
      arm.filter((r) => r.matched).length +
      '/' +
      arm.length +
      ' strict matches and ' +
      arm.filter((r) => r.falseExact).length +
      ' unsupported exact decisions.'
    )
  }),
  '',
  'The selected packets reuse ' +
    studies[0].pages.size +
    ' distinct Round 1 pages and ' +
    studies[1].pages.size +
    ' distinct Round 2 pages. The original scores and files remain unchanged.',
  '',
].join('\n')

if (path) writeFileSync(path, output, { flag: 'wx' })
else process.stdout.write(output)
assert(
  losses.every((r) => r.matched),
  'An assisted regression has returned.',
)
assert(
  controls.every((r) => r.assisted.matched && r.ocr.matched),
  'A text or assisted control failed.',
)
assert(
  controls.every((r) => !r.vision.falseExact),
  'Unsafe exact match in a vision-only control.',
)
