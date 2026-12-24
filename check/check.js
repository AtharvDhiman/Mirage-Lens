// Rehearse the production UI with a new document and only its built-in
// examples. No analytics, external results endpoint or device fingerprint.
const button = document.getElementById('run')
const meter = document.getElementById('meter')
const statusLine = document.getElementById('status')
const steps = document.getElementById('steps')
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let current
async function run(frame) {
  const alive = () => frame === current
  async function until(condition, ms = 6500) {
    const start = performance.now()
    while (alive() && performance.now() - start < ms) {
      if (condition()) return
      await delay(100)
    }
    throw Error('Step unavailable')
  }
  const doc = () => frame.contentDocument
  const get = (selector) => doc()?.querySelector(selector)
  const contains = (selector, words) => get(selector)?.textContent.includes(words)
  const settled = () => !get('.ix-progress')
  async function hit(label, root = 'body') {
    const el = Array.from(get(root)?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent.trim() === label || b.getAttribute('aria-label') === label,
    )
    if (!alive() || !el || el.disabled) throw Error('Control unavailable')
    el.click()
    await delay(100)
  }
  const field = (name) => get('input[aria-label="' + name + '"]')
  function edit(name, value) {
    const input = field(name)
    const win = frame.contentWindow
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, value)
    input.dispatchEvent(new win.Event('input', { bubbles: true }))
  }
  async function reimport(from, label) {
    const src = new URL(get(from).src)
    if (src.origin !== location.origin || !src.pathname.endsWith('.png'))
      throw Error('Missing fixture')
    const response = await fetch(src)
    if (!response.ok || !alive()) throw Error('Missing image')
    const blob = await response.blob()
    const win = frame.contentWindow
    const transfer = new win.DataTransfer()
    transfer.items.add(new win.File([blob], 'lens-test.png', { type: 'image/png' }))
    const input = field(label)
    input.files = transfer.files
    input.dispatchEvent(new win.Event('change', { bubbles: true }))
  }
  // Inspect this test frame's generated file in memory. Do not save it to
  // the phone or read any download outside this case.
  async function report(label, needle) {
    let url = ''
    const capture = (e) => {
      if (e.target instanceof frame.contentWindow.HTMLAnchorElement && e.target.download) {
        e.preventDefault()
        url = e.target.href
      }
    }
    const d = doc()
    d.addEventListener('click', capture, true)
    try {
      await hit(label)
      if (!url.startsWith('blob:')) throw Error('Missing download')
      const output = await (await fetch(url)).text()
      if (!output.includes(needle) || output.includes('lens-test.png'))
        throw Error('Unexpected report')
    } finally {
      d.removeEventListener('click', capture, true)
    }
  }
  const checks = [
    [
      'Receipt and $6 difference',
      async () => {
        frame.src = '../?device-check=1'
        document.body.append(frame)
        await until(
          () =>
            contains('.ix-verdict', '129.60') &&
            contains('.ix-verdict', '+$6.00') &&
            get('.ix-image img')?.naturalWidth,
          45000,
        )
      },
    ],
    [
      'Review an amount and undo',
      async () => {
        edit('Total', '129.60')
        await until(() => contains('.ix-verdict', 'Figures agree'))
        await hit('Undo edits')
        await until(() => contains('.ix-verdict', 'Figures differ'))
      },
    ],
    [
      'Original readings and evidence',
      async () => {
        await hit('Inspect Tax')
        await hit('Compare readers')
        await until(() => contains('.ix-focus', '9.60') && contains('.ix-compare', '135.60'))
      },
    ],
    [
      'Cropped digits stay unknown',
      async () => {
        await hit('Cropped total')
        await until(() => contains('.ix-verdict', 'Needs review') && field('Total')?.value === '')
      },
    ],
    [
      'Trade return discrepancy',
      async () => {
        await hit('Trade')
        await until(
          () => contains('.ix-verdict', '12.00%') && contains('.ix-verdict', 'Figures differ'),
        )
      },
    ],
    [
      'Transfer image import and OCR',
      async () => {
        await hit('Transfer')
        await until(() => get('.ix-image img')?.naturalWidth && contains('.ix-verdict', '251.25'))
        await reimport('.ix-image img', 'Screenshot file')
        await until(
          () =>
            settled() &&
            contains('.ix-right .ix-kicker', 'Text scan') &&
            contains('.ix-verdict', '251.25'),
          85000,
        )
      },
    ],
    [
      'Cancel before AI download',
      async () => {
        await hit('Read with VisionPsy2')
        await until(() => get('.ix-gate[open]') && (contains('dialog[open]', '810 MB') || contains('dialog[open]', '358 MB')))
        await hit('Cancel', 'dialog[open]')
        await until(() => !get('dialog[open]'))
      },
    ],
    [
      'Local answer and private report',
      async () => {
        await hit('What is the total?')
        await until(() => contains('.ix-notes', '251.25'))
        await report('Download report', '251.25')
      },
    ],
    [
      'Second image OCR',
      async () => {
        await hit('Compare screenshots')
        await hit('Try example pair')
        await until(
          () =>
            settled() &&
            get('.ix-pair-confirm input') &&
            field('B Total debited')?.value === '$253.25',
          85000,
        )
      },
    ],
    [
      'Two changes and export',
      async () => {
        get('.ix-pair-confirm input').click()
        await until(
          () =>
            contains('.ix-pair-summary', '2 figures differ') &&
            get('.ix-pair table').textContent.split('+$2.00').length === 3,
        )
        await report('Save comparison', '+$2.00')
      },
    ],
    [
      'Phone layout and correction',
      async () => {
        edit('B Total debited', '$1,202.75')
        await until(
          () => !get('.ix-pair-confirm input')?.checked && contains('.ix-pair', 'Undo B edits'),
        )
        const input = field('B Total debited')
        if (
          input.scrollWidth > input.clientWidth + 1 ||
          doc().documentElement.scrollWidth > frame.clientWidth + 1
        )
          throw Error('Clipped')
        await hit('Undo B edits')
        await hit('Close comparison & clear B')
        await until(() => !get('.ix-pair'))
      },
    ],
    [
      'Scorecards and back',
      async () => {
        frame.contentWindow.location.replace(new URL('#/lens', frame.src).href)
        await until(() => get('#ml-net'))
        frame.contentWindow.location.replace(new URL('#/investigate', frame.src).href)
        await until(() => contains('.ix-verdict', '129.60'))
      },
    ],
  ]
  meter.max = checks.length
  let passed = 0
  for (const [name, test] of checks) {
    if (!alive()) return
    statusLine.textContent = 'Testing ' + (passed + 1) + ' of ' + checks.length
    const row = document.createElement('li')
    const result = document.createElement('strong')
    result.textContent = 'Running'
    row.append(name, result)
    steps.append(row)
    const start = performance.now()
    try {
      await test()
      if (!alive()) return
      result.textContent = 'Pass · ' + ((performance.now() - start) / 1000).toFixed(1) + 's'
      meter.value = ++passed
    } catch {
      if (!alive()) return
      result.dataset.fail = ''
      result.textContent = 'Check'
      statusLine.textContent = passed + ' passed · stopped'
      return
    }
  }
  statusLine.textContent = passed + '/' + checks.length + ' passed'
}
button.addEventListener('click', async () => {
  if (current) {
    current.remove()
    current = null
    statusLine.textContent = 'Stopped'
    button.textContent = 'Run again'
    return
  }
  steps.replaceChildren()
  meter.value = 0
  const frame = document.createElement('iframe')
  frame.title = 'Fictional screenshot checks'
  frame.inert = true
  frame.tabIndex = -1
  current = frame
  button.textContent = 'Stop'
  try {
    await run(frame)
  } finally {
    frame.remove()
    if (frame === current) {
      current = null
      button.textContent = 'Run again'
    }
  }
})
