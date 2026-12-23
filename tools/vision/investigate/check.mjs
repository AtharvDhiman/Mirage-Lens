// Reference labels come from inspecting the rendered PNGs. Never send them to the model.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { audit } from '../../../apps/web/src/lens/audit.ts'

const here = dirname(fileURLToPath(import.meta.url))
const folder = process.argv[2] ? resolve(process.argv[2]) : here
const load = (name) => JSON.parse(readFileSync(resolve(folder, name), 'utf8'))
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const answers = load('answers.json')
const run = load('run.json')
const cases = {
  receipt: {
    kind: 'receipt',
    expected: { subtotal: '$128.00', tax: '$9.60', discount: '$8.00', total: '$135.60' },
    statuses: ['different'],
  },
  transfer: {
    kind: 'transfer',
    expected: { amount: '$250.00', fee: '$1.25', total: '$251.25' },
    statuses: ['match'],
  },
  trade: {
    kind: 'trade',
    expected: {
      side: 'LONG',
      entry: '$125.00',
      exit: '$140.00',
      quantity: '8',
      profit: '+$120.00',
      return: '+18.00%',
    },
    statuses: ['match', 'different'],
  },
  cropped: {
    kind: 'receipt',
    expected: { subtotal: '$53.00', tax: '$4.24', discount: '$3.00' },
    statuses: ['unknown'],
  },
}

assert.equal(run.model, 'qvac/VisionPsy2-850M')
assert.equal(run.revision, 'f394118eec4441c9a3f3e282402778f550ca8241')
assert.equal(run.weightsSha256, 'bdf263427062f5db29127a40411503cdb52a9b57a30d972c4f5a77c323c90de3')
assert.deepEqual(Object.keys(answers).sort(), Object.keys(cases).sort())
assert.deepEqual(Object.keys(run.images).sort(), Object.keys(cases).sort())

let correct = 0
let fields = 0
let checks = 0
let expectedChecks = 0
let failures = 0
for (const [name, { kind, expected, statuses }] of Object.entries(cases)) {
  const bytes = readFileSync(resolve(here, name + '.png'))
  const image = run.images[name]
  assert.equal(hash(bytes), image.pngSha256, name + ' image changed')
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], image.size)
  assert.equal(hash(answers[name]), image.rawSha256, name + ' raw answer changed')
  const reading = audit(answers[name])
  if (reading.kind !== kind) {
    console.error(name, 'unexpected document type', reading.kind)
    failures++
  }
  for (const [key, value] of Object.entries(expected)) {
    fields++
    const parsed = reading.fields.find((field) => field.key === key)?.value
    if (parsed === value) correct++
    else console.error(name, key, 'expected', value, 'got', parsed)
  }
  const actual = reading.checks.map((item) => item.status)
  expectedChecks += statuses.length
  checks += statuses.filter((status, i) => status === actual[i]).length
  if (actual.length !== statuses.length) failures++
  console.log(name, '·', actual.join(', '), '· expected', statuses.join(', '))
  for (const item of reading.checks) console.log(' ', item.detail)
}
assert.deepEqual(run.probes.map((probe) => probe.image + '/' + probe.mode).sort(), [
  'cropped/ask',
  'cropped/focus',
  'receipt/ask',
  'receipt/focus',
])
for (const probe of run.probes) {
  assert.equal(typeof probe.raw, 'string')
  if (probe.mode === 'focus') {
    const [w, h] = run.images[probe.image].size
    const [x0, y0, x1, y1] = probe.cropXYXY
    assert.ok(0 <= x0 && x0 < x1 && x1 <= w && 0 <= y0 && y0 < y1 && y1 <= h)
  } else assert.equal(probe.cropXYXY, null)
  console.log(probe.image, probe.mode, JSON.stringify(probe.raw))
}
console.log(correct + '/' + fields, 'fully visible target values match after parsing.')
console.log(
  checks + '/' + expectedChecks,
  'arithmetic outcomes match. Review the four probes separately.',
)
if (failures || correct !== fields || checks !== expectedChecks) process.exitCode = 1
