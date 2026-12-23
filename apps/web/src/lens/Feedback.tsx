import { ChevronDown, Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import saved from '../../../../tools/vision/investigate/answers.json'
import receipt from '../../../../tools/vision/investigate/receipt.png'
import { audit } from './audit'
import './feedback.css'
import './volunteer.css'

const check = audit(saved.receipt).checks[0]
const choices = {
  equal: 'It matches',
  higher: '$6.00 too high',
  lower: '$6.00 too low',
  unsure: 'I’m not sure',
}
type Choice = keyof typeof choices
type Result = { answer: Choice; correct: boolean; elapsedSeconds: number; openedCheck: boolean }

function Timer({ start }: { start: number }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const id = window.setInterval(
      () => setSeconds(Math.floor((performance.now() - start) / 1000)),
      1000,
    )
    return () => window.clearInterval(id)
  }, [start])
  return <span role="timer">{seconds}s elapsed</span>
}

// Fixed fictional cards. Scoring uses integer cents independently of the optional Lens hint.
const cards = [
  ['Fern Books', 3875, 310, 200, 3985],
  ['Rain Market', 4120, 206, 150, 4326],
  ['Coast Goods', 5430, 380, 400, 5160],
  ['Iris Tea', 2250, 180, 125, 2105],
  ['Blue Finch', 6350, 508, 375, 6483],
  ['Amber Café', 1875, 150, 200, 2125],
  ['Dune Studio', 7260, 363, 550, 7323],
  ['Oak Pantry', 2540, 127, 175, 2492],
  ['Reed Press', 4680, 234, 300, 4489],
] as const
const freshChoices = {
  equal: 'It matches',
  higher: 'Too high',
  lower: 'Too low',
  unsure: 'I’m not sure',
}
const usd = (n: number) => '$' + (n / 100).toFixed(2)
function problem(index: number) {
  const [name, subtotal, tax, discount, total] = cards[index]
  const expected = subtotal + tax - discount
  const key: Choice = total === expected ? 'equal' : total > expected ? 'higher' : 'lower'
  const rows = [
    ['Subtotal', usd(subtotal)],
    ['Tax', usd(tax)],
    ['Discount', usd(discount)],
    ['Total', usd(total)],
  ]
  const hint = audit(rows.map((row) => row.join(' ')).join('\n'), {}, 'receipt').checks[0].detail
  return { name, rows, key, hint }
}
function draw() {
  const pool = cards.map((_, i) => i)
  return Array.from({ length: 3 }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0])
}
function saveJSON(data: object, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Volunteer({ exit }: { exit: () => void }) {
  const [order] = useState(draw)
  const [responses, setResponses] = useState<(Result & { card: number })[]>([])
  const [start, setStart] = useState<number>()
  const [openedCheck, openCheck] = useState(false)
  const [exposure, setExposure] = useState('')
  const [device, setDevice] = useState('')
  const [clarity, setClarity] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const count = responses.length
  const complete = count === order.length
  const active = start !== undefined
  const card = active ? problem(order[count]) : undefined
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'start' })
  }, [start, count])
  function answer(choice: Choice) {
    if (!card || start === undefined) return
    const response = {
      card: order[count] + 1,
      answer: choice,
      correct: choice === card.key,
      elapsedSeconds: Math.max(1, Math.ceil((performance.now() - start) / 1000)),
      openedCheck,
    }
    setResponses([...responses, response])
    setStart(undefined)
    openCheck(false)
  }
  const title = complete
    ? 'Your results'
    : active
      ? 'Receipt ' + (count + 1) + ' of 3'
      : count
        ? 'Answer recorded'
        : 'Volunteer test'
  return (
    <section className="ix-vol" aria-labelledby="ix-vol-title">
      <div className="ix-bar">
        <h3 ref={heading} id="ix-vol-title" tabIndex={-1}>
          {title}
        </h3>
        {active && <Timer start={start} />}
      </div>
      {complete ? (
        <>
          <p>
            You got {responses.filter((r) => r.correct).length} of 3 right. Here’s how the totals
            worked out.
          </p>
          <ol>
            {responses.map((r) => {
              const sample = problem(r.card - 1)
              return (
                <li key={r.card}>
                  <strong>
                    {sample.name} · {r.correct ? 'Correct' : 'Incorrect'}
                  </strong>
                  <p>
                    You chose “{freshChoices[r.answer]}”. {r.elapsedSeconds}s ·{' '}
                    {r.openedCheck ? 'Check opened' : 'No check'}
                  </p>
                  <p>{sample.hint}</p>
                </li>
              )
            })}
          </ol>
          <div className="ix-challenge-choices">
            <label>
              Which device did you use?
              <select value={device} onChange={(e) => setDevice(e.target.value)}>
                <option value="">Skip</option>
                <option value="phone">Physical phone</option>
                <option value="tablet">Physical tablet</option>
                <option value="computer">Desktop or laptop</option>
                <option value="emulator">Browser emulation</option>
              </select>
            </label>
            <label>
              How clear were the checks?
              <select value={clarity} onChange={(e) => setClarity(e.target.value)}>
                <option value="">Skip</option>
                <option value="clear">Clear</option>
                <option value="partly">Partly clear</option>
                <option value="unclear">Unclear</option>
              </select>
            </label>
          </div>
          <p>
            Optional feedback includes the three card numbers, first answers, correctness, whole
            seconds, check use and your selections. Only you receive the file. Sharing it is up to
            you.
          </p>
          <button
            className="ix-primary"
            type="button"
            onClick={() =>
              saveJSON(
                {
                  exercise: 'volunteer-receipts-v1',
                  priorExposure: exposure || null,
                  device: device || null,
                  clarity: clarity || null,
                  responses,
                },
                'mirage-volunteer.json',
              )
            }
          >
            <Download aria-hidden="true" /> Save feedback JSON
          </button>
        </>
      ) : card ? (
        <>
          <dl className="ix-vol-paper" aria-label="Fictional receipt">
            <div>
              <dt>{card.name}</dt>
              <dd>Fictional</dd>
            </div>
            {card.rows.map(([label, amount]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{amount}</dd>
              </div>
            ))}
          </dl>
          <p>Is the printed total right? Add tax and subtract the discount.</p>
          {openedCheck ? (
            <p className="ix-challenge-math" role="status">
              <strong>Lens calculation</strong>
              {card.hint}
            </p>
          ) : (
            <button type="button" className="ix-link" onClick={() => openCheck(true)}>
              Show Lens check
            </button>
          )}
          <div className="ix-challenge-choices ix-challenge-answers">
            {(Object.keys(freshChoices) as Choice[]).map((k) => (
              <button type="button" key={k} onClick={() => answer(k)}>
                {freshChoices[k]}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          {count ? (
            <p>{count} of 3 complete. The timer is paused until you open the next receipt.</p>
          ) : (
            <>
              <p>
                Review three random fictional receipts, separate from the gallery. Choose whether
                the total matches, is too high or too low. Open the Lens calculation if you want
                help.
              </p>
              <p>
                Each timer starts when you open a receipt and stops at your first answer. Take as
                long as you need. See your results at the end. Nothing is sent or saved
                automatically.
              </p>
              <div className="ix-challenge-choices">
                <label>
                  Have you seen this volunteer test or its answers before?
                  <select value={exposure} onChange={(e) => setExposure(e.target.value)}>
                    <option value="">Skip</option>
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                    <option value="unsure">Not sure</option>
                  </select>
                </label>
              </div>
            </>
          )}
          <button type="button" className="ix-primary" onClick={() => setStart(performance.now())}>
            {count ? 'Next receipt' : 'Open first receipt'}
          </button>
        </>
      )}
      <button type="button" className="ix-link ix-vol-exit" onClick={exit}>
        Exit and clear test
      </button>
    </section>
  )
}

function Challenge() {
  const [volunteer, setVolunteer] = useState(false)
  const [start, setStart] = useState<number>()
  const [openedCheck, setOpenedCheck] = useState(false)
  const [result, setResult] = useState<Result>()
  const [clarity, setClarity] = useState('')
  const [device, setDevice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (start !== undefined) heading.current?.focus()
  }, [start, result])

  if (volunteer) return <Volunteer exit={() => setVolunteer(false)} />
  if (start === undefined)
    return (
      <div className="ix-challenge-start">
        <p>
          Can you spot a difference on a fictional receipt? Use the saved Lens check if you like.
          Aim for one minute, but take as long as you need. Your first answer stops the timer.
        </p>
        <button type="button" className="ix-primary" onClick={() => setStart(performance.now())}>
          Start challenge
        </button>
        <p>Already seen this example? Try three different receipts with the answers hidden.</p>
        <button type="button" onClick={() => setVolunteer(true)}>
          Volunteer test
        </button>
        <p className="ix-caption">
          Feedback is optional. Nothing is sent anywhere. Close this panel to clear the exercise.
        </p>
      </div>
    )

  function download() {
    if (!result) return
    // Only fixed choices and rounded duration. No document, user text, ID or wall-clock timestamp.
    const data = {
      exercise: 'receipt-total-v1',
      ...result,
      clarity: clarity || null,
      device: device || null,
    }
    saveJSON(data, 'mirage-lens-feedback.json')
  }

  return (
    <div className="ix-challenge-grid">
      <img
        src={receipt}
        width={756}
        height={620}
        alt="Fictional Clay & Pine receipt. Subtotal $128.00, tax $9.60, discount $8.00, printed total $135.60."
      />
      <div>
        <div className="ix-kicker">
          Clay &amp; Pine ·{' '}
          {result ? <span>{result.elapsedSeconds}s elapsed</span> : <Timer start={start} />}
        </div>
        <h3 tabIndex={-1} ref={heading}>
          {result
            ? result.correct
              ? 'Correct. The total is $6.00 too high.'
              : 'The total is $6.00 too high.'
            : 'How does the printed total compare with the expected total?'}
        </h3>
        {result && <p>Your answer was “{choices[result.answer]}”.</p>}
        {openedCheck || result ? (
          <p className="ix-challenge-math" role="status">
            <strong>Saved Lens check</strong>
            {check.detail}
          </p>
        ) : (
          <button type="button" className="ix-link" onClick={() => setOpenedCheck(true)}>
            Show Lens check
          </button>
        )}
        {!result ? (
          <div className="ix-challenge-choices ix-challenge-answers">
            {(Object.keys(choices) as Choice[]).map((answer) => (
              <button
                key={answer}
                type="button"
                onClick={() =>
                  setResult({
                    answer,
                    correct: answer === 'higher',
                    elapsedSeconds: Math.ceil((performance.now() - start) / 1000),
                    openedCheck,
                  })
                }
              >
                {choices[answer]}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="ix-challenge-choices">
              <label>
                How clear was the check?
                <select value={clarity} onChange={(e) => setClarity(e.target.value)}>
                  <option value="">Skip</option>
                  <option value="clear">Clear</option>
                  <option value="partly">Partly clear</option>
                  <option value="unclear">Unclear</option>
                </select>
              </label>
              <label>
                Which device did you use?
                <select value={device} onChange={(e) => setDevice(e.target.value)}>
                  <option value="">Skip</option>
                  <option value="phone">Phone</option>
                  <option value="tablet">Tablet</option>
                  <option value="computer">Desktop or laptop</option>
                </select>
              </label>
            </div>
            <p className="ix-caption">
              Optional JSON includes your answer, score, time, whether you opened the check and both
              selections. Only you get the file.
            </p>
            <div className="ix-action">
              <button type="button" className="ix-primary" onClick={download}>
                <Download aria-hidden="true" /> Save feedback JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenedCheck(false)
                  setResult(undefined)
                  setClarity('')
                  setDevice('')
                  setStart(performance.now())
                }}
              >
                Try again
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function Feedback() {
  const [open, setOpen] = useState(false)
  return (
    <details className="ix-guide ix-challenge" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Try a 60-second challenge <ChevronDown aria-hidden="true" />
      </summary>
      {open && <Challenge />}
    </details>
  )
}
