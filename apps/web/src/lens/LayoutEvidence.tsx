import { useRef, useState } from 'react'
import { X, Columns2, Download } from 'lucide-react'
import desktop from '../../../../tools/vision/investigate/stress/desktop.json'
import ocr from '../../../../tools/vision/investigate/stress/ocr.json'
import labels from '../../../../tools/vision/investigate/stress/targets.json'
import tilted from '../../../../tools/vision/investigate/stress/tilted.png'
import compact from '../../../../tools/vision/investigate/stress/compact.png'
import columns from '../../../../tools/vision/investigate/stress/columns.png'
import { audit } from './audit'
import { verdict } from './investigation'

const images = { columns, tilted, compact }
const names = { columns: 'Two columns', tilted: 'Tilted receipt', compact: 'Small transfer' }
type Example = keyof typeof images
const ids = Object.keys(images) as Example[]
const cases = ids.map((id) => {
  const expected = Object.entries(labels[id].values)
  const runs = [desktop.results[id], ocr.results[id]].map(({ raw }, i) => {
    const result = audit(raw)
    const correct = expected.filter(([key, value]) =>
      result.fields.some((f) => f.key === key && f.value === value),
    ).length
    return {
      name: i ? 'Tesseract OCR' : 'VisionPsy2',
      correct,
      outcome: verdict(result).title,
      raw,
    }
  })
  return { id, runs, count: expected.length }
})
const scores = [0, 1].map((i) => cases.reduce((total, c) => total + c.runs[i].correct, 0))
const count = cases.reduce((total, c) => total + c.count, 0)

export function LayoutEvidence() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [index, setIndex] = useState(0)
  const { id, runs, count: total } = cases[index]
  return (
    <>
      <button className="ix-link" onClick={() => dialog.current?.showModal()}>
        <Columns2 />
        Why VisionPsy2?
      </button>
      <dialog className="ix-gate ix-study" ref={dialog} aria-labelledby="ix-method">
        <button
          aria-label="Close comparison"
          className="ix-x"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <div className="ix-kicker">Three additional layouts · Saved runs</div>
        <h2 id="ix-method">Which amount goes where?</h2>
        <p>
          Both readers found all {count} amounts. With the same parser, VisionPsy2 paired{' '}
          {scores[0]} with the right labels. OCR paired {scores[1]}. These are three fictional
          screenshots, too few to predict general accuracy.
        </p>
        <div className="ix-suggestions">
          {ids.map((k, i) => (
            <button key={k} aria-pressed={i === index} onClick={() => setIndex(i)}>
              {names[k]}
            </button>
          ))}
        </div>
        <div className="ix-split">
          <div>
            <img src={images[id]} alt={names[id] + ' layout'} />
            <a href={images[id]} download={'mirage-' + id + '.png'}>
              <Download /> Save this image
            </a>
          </div>
          <div>
            {runs.map((run) => (
              <div key={run.name}>
                <h3>
                  {run.name} · {run.correct}/{total} pairs
                </h3>
                <small>{run.outcome}</small>
                <pre>{run.raw}</pre>
              </div>
            ))}
          </div>
        </div>
        <p>
          {id === 'columns'
            ? 'The text scan grouped labels on one line and amounts on the next. VisionPsy2 preserved the associations.'
            : 'Both readers preserved these amounts. OCR was faster.'}{' '}
          Only OCR preserved the fictional notice in all three screenshots.
        </p>
        <a href="https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/visionpsy/tools/vision/investigate/stress">
          Inspect the test inputs and results ↗
        </a>
      </dialog>
    </>
  )
}
