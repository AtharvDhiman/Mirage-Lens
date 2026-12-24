// Development images only. The production reader receives two PNGs, no transcript or answer.
import sale from '../../../../../tools/vision/investigate/refunds/round4/dev/147502.png?url'
import posting from '../../../../../tools/vision/investigate/refunds/round4/dev/467916.png?url'
import refund from '../../../../../tools/vision/investigate/refunds/round4/dev/847118.png?url'
import receipt from '../../../../../tools/vision/investigate/refunds/round4/dev/794385.png?url'
export async function practicePages(second: boolean, signal: AbortSignal) {
  const paths = second ? [refund, receipt] : [sale, posting]
  return Promise.all(
    paths.map(async (path, i) => {
      const response = await fetch(path, { signal })
      if (!response.ok) throw Error('Practice image unavailable')
      return new File([await response.blob()], 'page-' + (i + 1) + '.png', { type: 'image/png' })
    }),
  )
}
