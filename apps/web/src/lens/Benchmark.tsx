import { useRef } from 'react'
import { ChartNoAxesColumn, X } from 'lucide-react'
import './benchmark.css'

const study =
  'https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/visionpsy/tools/vision/investigate/benchmark'

// Playwright checks these figures against the saved run. Keep raw responses and images off the page.
const rows = [
  ['Correct verdicts', '29/33', '27/33'],
  ['Decisions on solvable cases', '22/26', '20/26'],
  ['Sent for review', '11/33', '13/33'],
  ['Discrepancies found', '11/13', '10/13'],
  ['False alerts', '0/13', '0/13'],
  ['Exact field pairs', '123/136', '120/136'],
  ['Median read', '5.38 s', '0.48 s'],
]

export function Benchmark() {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        className="ix-link"
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <ChartNoAxesColumn aria-hidden="true" />
        33-case results
      </button>
      <dialog className="ix-gate ix-benchmark" ref={dialog} aria-labelledby="ix-benchmark-title">
        <button
          type="button"
          aria-label="Close results"
          className="ix-x"
          onClick={() => dialog.current?.close()}
        >
          <X aria-hidden="true" />
        </button>
        <h2 id="ix-benchmark-title">33-case results</h2>
        <p>
          We ran 11 fictional receipts, 11 transfers and 11 trades through two readers and the same
          calculator. Both correctly sent all seven inconclusive cases for review. Those count as
          correct verdicts.
        </p>
        <table aria-label="Saved reader results">
          <thead>
            <tr>
              <th scope="col">Measure</th>
              <th scope="col">VisionPsy2</th>
              <th scope="col">OCR</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, model, ocr]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{model}</td>
                <td>{ocr}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>Where they struggled</h3>
        <p>
          OCR mixed up columns on three layouts. VisionPsy2 needed review on three transfers that
          OCR resolved. Both readers saw the shipping charge on a delivery bill, but the calculator
          missed it and asked for review.
        </p>
        <p>
          VisionPsy2 ran on a desktop GPU and OCR ran in Chromium. This small test does not measure
          the browser version of VisionPsy2 or predict accuracy on your screenshots.
        </p>
        <a href={study + '#replay'} target="_blank" rel="noreferrer">
          Inspect all 33 cases and replay the checks <span aria-hidden="true">↗</span>
        </a>
      </dialog>
    </>
  )
}
