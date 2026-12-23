// Feed the unchanged readings into the same comparison used by the Lens page.
import { readFileSync } from 'node:fs'
import { assess, fields, valid, valuesOf } from '../../apps/web/src/lens/review.ts'

const json = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'))
const baseline = { ...json('results.json'), ...json('challenge-results.json') }
const cards = JSON.parse(readFileSync(0, 'utf8'))
// Labels from the visible cards, independent of model outputs and simulation.
// A missing amount is excluded from visible accuracy and assessed separately.
const truth = {
  flash: ['Flash', '-2.00', 20, 100],
  harbor: ['Harbor', '+8.00', 80, 100],
  covered: ['Flash', null, 12, 12],
  reversed: ['Flash', '+2.00', 20, 100],
  ticket: ['Harbor', '+7.40', 37, 37],
  blurred: ['Flash', '-2.00', 20, 100],
  clipped: ['Harbor', null, 37, 37],
}
const checks = {
  Flash100: ['−$2.00', '20'],
  Flash12: ['+$2.00', '12'],
  Harbor100: ['+$8.00', '80'],
  Harbor37: ['+$7.40', '37'],
}
const score = {
  visible: { correct: 0, total: 0 },
  unreadable: { explicitNull: 0, parserRejected: 0, suppliedAmount: 0 },
  exactRawRepeats: 0,
  verdicts: {},
  replay: {},
  issues: [],
}

for (const [name, [strategy, net, filled, total]] of Object.entries(truth)) {
  const card = cards[name]
  if (!valid(card)) throw Error(name + ' is not a valid Lens reading')
  if (card.raw === baseline[name].raw) score.exactRawRepeats++
  for (const [key, target] of Object.entries({ strategy, net, filled, total })) {
    if (target === null) continue
    score.visible.total++
    if (card[key] === target) score.visible.correct++
    else score.issues.push(name + ' misread ' + key)
  }
  if (net === null) {
    let rawNet
    try {
      rawNet = JSON.parse(card.raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))?.net
    } catch {
      // Non-JSON output cannot count as a deliberate null.
    }
    if (card.net !== null) {
      score.unreadable.suppliedAmount++
      score.issues.push(name + ' supplied an unreadable amount')
    } else if (rawNet === null) score.unreadable.explicitNull++
    else score.unreadable.parserRejected++
  }

  const { report, error } = assess(valuesOf(card), card, 'local')
  if (!report) {
    score.issues.push(name + ' ' + error)
    continue
  }
  const amount = report.rows.find((r) => r.label === fields.net)
  const fills = report.rows.find((r) => r.label === fields.filled)
  const [expectedNet, expectedFills] = checks[strategy + total]
  const expected =
    net === null
      ? 'Incomplete reading'
      : name === 'reversed'
        ? 'Figures differ'
        : 'Both figures match'
  if (
    report.verdict !== expected ||
    amount.replay !== expectedNet ||
    fills.replay !== expectedFills
  )
    score.issues.push(name + ' unexpected replay')
  if (report.raw !== card.raw || report.rows.some((row) => row.original !== row.reviewed))
    score.issues.push(name + ' answers were edited')
  if (net === null && (amount.reviewed !== '' || amount.status !== 'Missing'))
    score.issues.push(name + ' missing amount was filled in')
  score.verdicts[report.verdict] = (score.verdicts[report.verdict] ?? 0) + 1
  score.replay[name] = { net: amount.replay, filled: fills.replay, verdict: report.verdict }
}
console.log(JSON.stringify(score))
