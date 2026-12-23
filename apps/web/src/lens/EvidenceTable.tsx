import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { examples } from './examples'
import { assess, keys, valuesOf, type Values } from './review'
import './evidence-table.css'

// Independent visual labels from tools/vision/RESULTS.md. A blank means no complete
// value is visible. Neither the reader nor the replay receives these labels.
const reference = {
  flash: {
    visible: { strategy: 'Flash', total: '100', net: '−$2.00', filled: '20' },
    review:
      'Keep the minus sign. The reader omitted the dollar symbol, but the signed amount and fill count are correct.',
  },
  harbor: {
    visible: { strategy: 'Harbor', total: '100', net: '+$8.00', filled: '80' },
    review: 'Keep both figures. The reader captured the plus sign, dollar symbol and all 80 fills.',
  },
  covered: {
    visible: { strategy: 'Flash', total: '12', net: '', filled: '12' },
    review:
      'The reader returned null for the covered amount. Leave it blank and request an unobscured copy. Only the fill count can be checked.',
  },
  reversed: {
    visible: { strategy: 'Flash', total: '100', net: '+$2.00', filled: '20' },
    review:
      'Keep the plus sign. The reader copied the card correctly. We deliberately reversed the sign on this card to test whether the replay would catch it.',
  },
  ticket: {
    visible: { strategy: 'Harbor', total: '37', net: '+$7.40', filled: '37' },
    review:
      'Keep both figures. Moving the labels on this compact receipt did not change the reading.',
  },
  blurred: {
    visible: { strategy: 'Flash', total: '100', net: '−$2.00', filled: '20' },
    review:
      'Blur and low resolution prompted a closer look. We checked the sign, decimal point and counts. No edits were needed.',
  },
  clipped: {
    visible: { strategy: 'Harbor', total: '37', net: '', filled: '37' },
    review:
      'The reader should have returned null. It copied “+$” from the cropped edge. The parser rejected this fragment. Leave the amount blank until the full image is available.',
  },
} satisfies Record<(typeof examples)[number]['id'], { visible: Values; review: string }>

const filters = ['All cards', 'Match', 'Difference', 'Incomplete'] as const
const labels = { strategy: 'Strategy', total: 'Followers', net: 'Net (USD)', filled: 'Fills' }

function evaluateCards() {
  return examples.map(({ id, reading, title, image }, index) => {
    const { report, error } = assess(valuesOf(reading), reading, 'example')
    if (!report) throw Error(error)
    const { visible, review } = reference[id]
    const rows = report.rows.map((row, i) => ({
      ...row,
      label: labels[keys[i]],
      expected: visible[keys[i]],
    }))
    const result =
      report.verdict === 'Both figures match'
        ? 'Match'
        : report.verdict === 'Figures differ'
          ? 'Difference'
          : 'Incomplete'
    return {
      id,
      title,
      image,
      index,
      review,
      rows,
      result,
      raw: reading.raw,
      net: rows[keys.indexOf('net')],
    }
  })
}

export function EvidenceTable({ onReview }: { onReview: (index: number) => void }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>('All cards')
  const cards = useMemo(evaluateCards, [])
  const visible = cards.flatMap(({ rows }) => rows).filter((row) => row.expected)
  const correct = visible.filter((row) => row.expected === row.original).length
  const shown = cards.filter((card) => filter === 'All cards' || card.result === filter)

  return (
    <section id="lens-evidence" className="mle-section" aria-labelledby="mle-title">
      <div className="mle-heading">
        <div>
          <span className="mle-kicker">Saved desktop run · December 2026</span>
          <h2 id="mle-title">Seven cards, one flipped sign</h2>
        </div>
        <p>
          VisionPsy2 read{' '}
          <strong>
            {correct} of {visible.length} fully visible fields
          </strong>{' '}
          correctly after formatting. For the two obscured amounts, it abstained once and returned
          one fragment that the parser rejected. No reviewer edits were needed.
        </p>
      </div>
      <div className="mle-filters" role="group" aria-label="Filter by replay outcome">
        {filters.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={filter === name}
            onClick={() => setFilter(name)}
          >
            {name}{' '}
            <span>
              {name === 'All cards'
                ? cards.length
                : cards.filter((card) => card.result === name).length}
            </span>
          </button>
        ))}
      </div>
      <p className="mle-caption" role="status">
        Showing {shown.length} of {cards.length}. Open a card to compare the original answer with
        the visible fields and replay.
      </p>
      <div className="mle-list">
        {shown.map(({ id, title, image, index, review, rows, result, raw, net }) => (
          <details className="mle-entry" key={id}>
            <summary>
              <span className="mle-title">
                <img loading="lazy" src={image} alt="" />
                {title}
              </span>
              <span className="mle-net">
                <span>Read</span> {net.original || 'Blank'}
              </span>
              <span className="mle-net">
                <span>Replay</span> {net.replay}
              </span>
              <span className="mle-result" data-result={result}>
                {result}
              </span>
              <ChevronDown aria-hidden="true" />
            </summary>
            <div className="mle-content">
              <div>
                <div className="mle-kicker">Original card</div>
                <img
                  loading="lazy"
                  src={image}
                  alt={title + '. Visible fields are listed in the table.'}
                />
              </div>
              <div>
                <div className="mle-kicker">Decoded answer</div>
                <pre>
                  <code>{raw}</code>
                </pre>
              </div>
              <div className="mle-comparison">
                <table aria-label={title + ' field comparison'}>
                  <thead>
                    <tr>
                      <th scope="col">Field</th>
                      <th scope="col">Visible</th>
                      <th scope="col">Parsed</th>
                      <th scope="col">Replay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.label} data-check={row.status}>
                        <th scope="row">{row.label}</th>
                        <td>{row.expected || (id === 'covered' ? 'Hidden' : 'Cropped')}</td>
                        <td>{row.original || 'Blank'}</td>
                        <td>{row.replay || 'Input'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>{review}</p>
                <button
                  type="button"
                  aria-label={'Inspect in Lens · ' + title}
                  onClick={() => onReview(index)}
                >
                  Inspect in Lens <ArrowUpRight aria-hidden="true" />
                </button>
              </div>
            </div>
          </details>
        ))}
      </div>
      <p className="mle-caption">
        The replay uses strategy and followers to calculate net and fills. Missing values stay
        blank. These fictional cards cover two strategies. They cannot establish accuracy on new
        images or verify a screenshot’s origin.
      </p>
    </section>
  )
}
