import { engines } from './prompts'
import type { Evidence } from './session'
import type { TextLine } from '../ocr'

// Only invoked from the example controls. No upload path sees this index.
const paths = import.meta.glob('../../../../../tools/vision/investigate/refunds/dev/*.png', {
  query: '?url',
  eager: true,
  import: 'default',
}) as Record<string, string>
const records = import.meta.glob(
  '../../../../../tools/vision/investigate/refunds/saved/dev/*.json',
  { eager: true, import: 'default' },
) as Record<string, { raw: string; vision: string; lines: TextLine[]; sha256: string }>
export const startExamples = ['order', 'payment', 'approval', 'credit', 'pending']
export function example(name: string, id: string): Evidence {
  const suffix = '/' + name
  const url = Object.entries(paths).find(([path]) => path.endsWith(suffix + '.png'))![1]
  const r = Object.entries(records).find(([path]) => path.endsWith(suffix + '.json'))![1]
  return {
    id,
    url,
    sample: name,
    digest: r.sha256,
    size: 0,
    saved: true,
    read: {
      raw: r.raw,
      lines: r.lines,
      vision: r.vision,
      source: 'assisted',
      version: engines.mobile,
    },
  }
}
export function packet() {
  const n = 1 + Math.floor(Math.random() * 3)
  return ['packet-' + n + 'a', 'packet-' + n + 'b']
}
