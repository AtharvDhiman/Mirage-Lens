import { useState } from 'react'
import { ArrowRight, ChevronDown, Columns2 } from 'lucide-react'
import { fields, keys, valuesOf, type Reading } from './review'
import type { LensReport } from './report'

export type Reader = Exclude<LensReport['source'], 'manual'>
export const readerNames = {
  example: 'VisionPsy2 · Saved 850M',
  webgpu: 'VisionPsy2 · WebGPU',
  mobile: 'VisionPsy2 · 490M CPU',
  local: 'VisionPsy2 · Desktop',
  browser: 'Tesseract · OCR',
}

export type AnswerBook = Partial<Record<Reader, Reading>>

// Only compare answers to the exact same image. No simulator values or
// corrected fields enter this view. Missing values never count as agreement.
export function Readers({
  answers,
  active,
  choose,
}: {
  answers: AnswerBook
  active: Reader
  choose: (id: Reader) => void
}) {
  const [pick, setPick] = useState<Reader>()
  const others = (Object.keys(answers) as Reader[]).filter((k) => k !== active && answers[k])
  const other = pick && others.includes(pick) ? pick : others[0]
  const first = answers[active]
  const second = answers[other]
  if (!first || !second) return null
  const a = valuesOf(first)
  const b = valuesOf(second)
  const rows = keys.map((k) => ({
    k,
    left: a[k],
    right: b[k],
    status: !a[k] || !b[k] ? 'Missing' : a[k] !== b[k] ? 'Differs' : 'Same',
  }))
  const flagged = rows.filter((r) => r.status !== 'Same').length
  return (
    <details className="ml-pair" open={flagged > 0}>
      <summary>
        <Columns2 size={16} /> Compare readers
        <span>
          {flagged ? flagged + (flagged === 1 ? ' field to check' : ' fields to check') : '4 agree'}
        </span>
        <ChevronDown size={15} />
      </summary>
      {others.length > 1 && (
        <label>
          Compare the current reading with
          <select value={other} onChange={(e) => setPick(e.target.value as Reader)}>
            {others.map((id) => (
              <option key={id} value={id}>
                {readerNames[id]}
              </option>
            ))}
          </select>
        </label>
      )}
      <table aria-label="Unedited reader outputs on this image">
        <thead>
          <tr>
            <th>Field</th>
            <th>{readerNames[active]}</th>
            <th>{readerNames[other]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ k, left, right, status }) => (
            <tr key={k} className={status === 'Same' ? '' : 'needs-look'}>
              <th scope="row">
                {fields[k]}
                <small>{status}</small>
              </th>
              <td>{left || 'Unknown'}</td>
              <td>{right || 'Unknown'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        These are unedited readings. Switching resets the form. Check the image before comparing
        with the simulation.
      </p>
      <button className="ml-repeat" type="button" onClick={() => choose(other)}>
        Review {readerNames[other]} <ArrowRight size={16} />
      </button>
    </details>
  )
}
