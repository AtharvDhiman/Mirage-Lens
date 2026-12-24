import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { extract } from '../apps/web/src/lens/refund/parse'
import {
  plan,
  inside,
  questions,
  rowVersion,
  type Route,
} from '../apps/web/src/lens/refund/routing'
import type { Input } from '../apps/web/src/lens/refund/types'

const read = (file: string) =>
  JSON.parse(
    readFileSync('tools/vision/investigate/refunds/round3/' + file + '.json', 'utf8'),
  ).docs.at(-1).read as Input
const answer = (r: Route, raw: string) => ({
  raw,
  identity: r.identity,
  kind: r.kind,
  region: r.region!,
  header: r.header,
  prompt: questions[r.kind],
  version: rowVersion,
  cached: false,
  elapsedMs: 0,
})
test('a weak third-row cell is selected without borrowing its debit neighbour, header or balance', () => {
  const input = read('captures/ocr-11')
  const rows = extract('statement', input)
  const checks = plan(rows, input)
  expect(rows.map((r) => r.event.posting)).toEqual(['HZ-357', 'GH-614', 'TZ-083'])
  expect(checks.map((r) => r.priority > 0)).toEqual([false, false, true])
  const target = checks[2]
  expect(target.kind).toBe('currency')
  expect(inside(rows[2].trace.find((t) => t.key === 'amount')!.box!, target.region!)).toBe(true)
  expect(inside(input.lines!.at(-1)!.words!.at(-1)!.box, target.region!)).toBe(false)
  const corroborate = (response: ReturnType<typeof answer>) =>
    extract('statement', { ...input, source: 'assisted', visual: [response] })[2]
  const agree = answer(target, 'INR 290.00')
  expect(corroborate(agree).disputed).toEqual([])
  expect(corroborate({ ...agree, raw: 'INR 580.00' }).disputed).toContain('amount')
  expect(corroborate({ ...agree, raw: '?' }).disputed).toContain('amount')
  expect(corroborate({ ...agree, region: checks[0].region! }).disputed).toContain('amount')
})
test('a repeated header is joined only to its own row for one targeted reading', () => {
  const input = read('captures/ocr-11')
  const tail = input.lines!.at(-1)!
  tail.words![2].confidence = tail.words![3].confidence = 92
  const rows = extract('statement', input)
  const checks = plan(rows, input)
  expect(checks.every((c) => c.priority === 0)).toBe(true)
  const target = checks[2]
  expect(inside(input.lines![4].box, target.header!)).toBe(true)
  expect(inside(tail.box, target.region!)).toBe(true)
  for (const line of input.lines!.slice(5, 7)) {
    expect(inside(line.box, target.header!)).toBe(false)
    expect(inside(line.box, target.region!)).toBe(false)
  }
})
for (const [n, status] of [
  ['05', 'pending'],
  ['06', 'posted'],
]) {
  test('a visible status badge can resolve the held development example ' + n, () => {
    const input = read('development-captures/ocr-' + n)
    const rows = extract('statement', input)
    const [route] = plan(rows, input)
    const old = read('development-captures/assisted-' + n).visual![0]
    expect(route.priority).toBeGreaterThan(0)
    expect(route.region).toEqual(old.region)
    expect(rows[0].event.status).toBe('unknown')
    expect(
      extract('statement', { ...input, source: 'assisted', visual: [old] })[0].event.status,
    ).toBe(status)
  })
}
test('a masked posting is never reconstructed and no clear posting is sampled by default', () => {
  const masked = read('development-captures/ocr-07')
  const rows = extract('statement', masked)
  expect(rows[0].disputed).toContain('posting')
  expect(plan(rows, masked)[0].priority).toBe(0)
  const clean = read('captures/ocr-01')
  expect(plan(extract('statement', clean), clean)[0].priority).toBe(0)
  expect(plan(extract('statement', clean), clean, true)[0].priority).toBe(1)
})
test('a visual reading alone cannot infer INR when the glyph is absent', () => {
  const input = read('captures/ocr-15')
  const [route] = plan(extract('statement', input), input)
  expect(route.kind).toBe('currency')
  const [row] = extract('statement', {
    ...input,
    source: 'assisted',
    visual: [answer(route, 'INR 900.00')],
  })
  expect(row.disputed).toContain('amount')
  expect(row.event.amount).toBeNull()
})
