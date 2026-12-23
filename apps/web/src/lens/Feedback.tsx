import { ChevronDown, Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import saved from '../../../../tools/vision/investigate/answers.json'
import receipt from '../../../../tools/vision/investigate/receipt.png'
import { audit } from './audit'
import './feedback.css'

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

function Challenge() {
  const [start, setStart] = useState<number>()
  const [openedCheck, setOpenedCheck] = useState(false)
  const [result, setResult] = useState<Result>()
  const [clarity, setClarity] = useState('')
  const [device, setDevice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (start !== undefined) heading.current?.focus()
  }, [start, result])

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
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'mirage-lens-feedback.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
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
