import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, posix } from 'node:path'
import { unzipSync } from 'fflate'

// A reviewed, closed set. Never discover release content by walking a checkout,
// consuming a model's output paths or globbing a directory of local captures.
const group = (folder, names) =>
  names
    .trim()
    .split(/\s+/)
    .map((name) => folder + name)
const refunds = 'tools/vision/investigate/refunds/'
const development = [
  'approval',
  'copy',
  'credit',
  'cropped',
  'order',
  'payment',
  'pending',
  'posted',
  'unrelated',
  'packet-1a',
  'packet-1b',
  'packet-2a',
  'packet-2b',
  'packet-3a',
  'packet-3b',
]
const evaluation = Array.from({ length: 40 }, (_, i) => String(i + 1).padStart(3, '0'))
const packetFiles = (root, folder, ids) => [
  ...ids.map((id) => root + folder + '/' + id + '.png'),
  ...['config', ...ids].map((id) => root + 'saved/' + folder + '/' + id + '.json'),
]
const sessions = [refunds, refunds + 'round2/']
const round3 = refunds + 'round3/'
// Fixed reviewed inputs. Keep these lists independent of the JSON indexes
// and the contents of local inference or usability output folders.
const round3Evaluation = group(
  round3 + 'eval/',
  `801441.png 432570.png 994593.png 366450.png 128609.png 249882.png 166744.png 541392.png
   845427.png 766189.png 589971.png 589014.png 247267.png 965849.png 454089.png 202706.png
   867579.png 994896.png 797724.png 494257.png 180596.png 405520.png 365983.png 267184.png
   502147.png 991068.png 570124.png 700365.png 916588.png 907697.png 641755.png 356909.png
   735544.png 872124.png 637901.png 908088.png 992750.png 186642.png 977602.png 590495.png`,
)
const round3Development = group(
  round3 + 'dev/',
  `625736.png 194370.png 128877.png 795364.png 602907.png 462903.png 417771.png
   310880.png 789779.png 962426.png 854327.png 571561.png 290885.png 707869.png`,
)
const round3Captures = (arm, count) =>
  Array.from(
    { length: count },
    (_, i) => round3 + 'captures/' + arm + '-' + String(i + 1).padStart(2, '0') + '.json',
  )
const round4 = refunds + 'round4/'
const observed = (set, arms, count) =>
  arms.flatMap((arm) =>
    Array.from(
      { length: count },
      (_, i) => round4 + set + '/' + arm + '-' + String(i + 1).padStart(2, '0') + '.json',
    ),
  )
const followup = refunds + 'followup/'
export const lensAdditions = [
  ...group(
    followup,
    'verify.mjs summary.json integrity.json captured-ui.tsx.txt release-ui.json captures/acquisition.json before/acquisition.json README.md',
  ),
  ...['06', '07', '13', '19', '21', '25', '29', '33', '38', '39'].map(
    (id) => followup + 'before/assisted-' + id + '.json',
  ),
  ...['ocr', 'assisted'].flatMap((arm) =>
    Array.from(
      { length: 40 },
      (_, i) => followup + 'captures/' + arm + '-' + String(i + 1).padStart(2, '0') + '.json',
    ),
  ),
  ...group(followup + 'original/', 'currency.ts.txt reconcile.ts.txt ocr.ts.txt'),
  round4 + 'archive.mjs',
  ...group(
    round4 + 'original/',
    'ocr.ts.txt beneficiary.ts.txt currency.ts.txt reconcile.ts.txt report.ts.txt session.ts.txt Refund.tsx.txt',
  ),
  ...group(
    'tests/',
    'refund-reference.test.ts refund-order.test.ts refund-visual.test.ts refund-guided.spec.ts',
  ),
  ...group(
    'apps/web/src/lens/refund/',
    'beneficiary.ts practice.ts Pilot.tsx pilotReader.ts pilot.css',
  ),
  ...group(
    'tests/',
    'refund-identity.spec.ts refund-identity.test.ts refund-pilot.spec.ts refund-intake.test.ts refund-reground.spec.ts refund-routing.test.ts',
  ),
  ...group(
    refunds + 'pilot/',
    '1a.png 1b.png 2a.png 2b.png 3a.png 3b.png study.png generate.mjs browser.mjs import.mjs',
  ),
  ...group(
    round3 + 'original/',
    'regressions.mjs.txt lens/ReaderBar.tsx lens/file.ts lens/ocr.ts lens/ocrPixels.ts',
  ),
  ...group(
    round3 + 'original/lens/refund/',
    'Exercise.tsx Refund.tsx Viewer.tsx clauses.ts currency.ts evaluate.ts examples.ts exercise.css layout.ts money.ts parse-v1.ts parse.ts prompts.ts reconcile.ts refund.css report.ts routing.ts safety.ts session.ts types.ts',
  ),
  ...group(
    round4,
    'DESIGN.md generate.mjs fixture-kit.mjs fixtures.freeze.json capture.mjs compare.mjs integrity.mjs production.mjs replay.mjs compare.test.mjs',
  ),
  ...['', 'dev/'].flatMap((prefix) =>
    group(round4 + prefix, 'groups.json schedule.json index.json manifest.json'),
  ),
  ...group(
    round4,
    `dev/462011.png dev/165864.png dev/345055.png dev/315364.png dev/147502.png dev/467916.png
dev/847118.png dev/794385.png dev/422520.png dev/956569.png dev/454835.png dev/511190.png
dev/291076.png dev/834161.png dev/977329.png dev/109166.png
eval/416024.png eval/925048.png eval/134841.png eval/576151.png eval/720875.png eval/694239.png
eval/105084.png eval/951009.png eval/664778.png eval/966011.png eval/566437.png eval/629400.png
eval/511428.png eval/626097.png eval/649126.png eval/642244.png eval/935528.png eval/409226.png
eval/658228.png eval/969285.png eval/895564.png eval/885693.png eval/930452.png eval/157541.png
eval/269756.png eval/904907.png eval/525299.png eval/611275.png eval/110035.png eval/840859.png
eval/627204.png eval/494726.png eval/398968.png eval/161044.png eval/873661.png eval/828562.png
eval/216367.png eval/224616.png eval/635448.png eval/121103.png eval/663791.png eval/427903.png
eval/933592.png eval/342481.png eval/968386.png eval/198344.png eval/156172.png eval/515614.png
eval/524656.png eval/231682.png eval/925786.png eval/490126.png eval/380759.png eval/770267.png
eval/485908.png eval/766984.png eval/442902.png eval/766644.png eval/432939.png eval/287425.png
eval/582377.png eval/574687.png eval/820655.png eval/907599.png eval/248125.png eval/892153.png
eval/814721.png eval/906947.png eval/384136.png eval/567813.png eval/949278.png eval/592938.png
eval/868125.png eval/104624.png eval/304405.png eval/283814.png eval/762863.png eval/108918.png
eval/556242.png eval/451640.png eval/109156.png eval/447764.png eval/873645.png`,
  ),
  ...observed('captures', ['ocr', 'assisted', 'vision'], 40),
  ...observed('regression', ['ocr', 'assisted'], 30),
  ...group(
    round4,
    'overlays/03.png overlays/06.png overlays/07.png overlays/19.png overlays/21.png overlays/39.png',
  ),
  ...group(round4, 'acquisition.json summary.json regression.json RESULTS.md evidence.json'),
  'RESULTS.md',
  'docs/PRIVACY.md',
  ...group(
    'submission/',
    'refund-desktop.png refund-mobile.png row-review-desktop.png row-review-mobile.png',
  ),
  ...group('tools/', 'lens-source.mjs refund-site.mjs refund-preview.mjs refund-regression.mjs'),
  ...group(
    'tests/',
    `refund-browser.spec.ts refund-currency.spec.ts refund-privacy.spec.ts
     refund-selective.spec.ts refund-exercise.spec.ts refund-pixels.spec.ts refund-engine.test.ts
     refund-report.test.ts refund-legacy.test.ts refund-parse.test.ts
     refund-rows.test.ts refund-safety.test.ts`,
  ),
  ...group(
    'apps/web/src/lens/refund/',
    `types.ts prompts.ts money.ts reconcile.ts parse.ts parse-v1.ts currency.ts
     session.ts examples.ts report.ts Refund.tsx Viewer.tsx refund.css
     clauses.ts evaluate.ts layout.ts routing.ts safety.ts Exercise.tsx exercise.css`,
  ),
  ...group(refunds, 'capture.mjs capture-v1.mjs score.test.mjs replay.mjs integrity.mjs STUDY.md'),
  ...group(refunds + 'legacy/lens/', 'ocr.ts ocrPixels.ts'),
  ...group(
    refunds + 'legacy/lens/refund/',
    'types.ts prompts.ts money.ts reconcile.ts parse.ts parse-v1.ts currency.ts report.ts',
  ),
  ...sessions.flatMap((root) => [
    ...group(
      root,
      'generate.mjs score.mjs index.json groups.json manifest.json freeze.json results.json',
    ),
    ...packetFiles(root, 'eval', evaluation),
  ]),
  ...packetFiles(refunds, 'dev', development),
  ...group(refunds + 'saved/crops/', 'config.json pending.json posted.json cropped.json'),
  ...group(
    round3,
    `acquisition.json renamed.json renamed.mjs aggregate.mjs browser.mjs capture-view.txt capture-refund.css capture.mjs development.mjs fixture-kit.mjs fixtures.freeze.json generate.mjs
     groups.json index.json manifest.json pipeline.json prompt-trial.json prompts.mjs
     regressions.mjs replay.mjs schedule.json score.mjs scoring.mjs scoring.test.mjs
     freeze.json summary.json RESULTS.md REGRESSIONS.md`,
  ),
  ...group(round3 + 'dev/', 'groups.json index.json manifest.json schedule.json'),
  ...round3Development,
  ...group(
    round3 + 'development-captures/',
    'ocr-05.json ocr-06.json ocr-07.json assisted-05.json assisted-06.json assisted-07.json',
  ),
  ...round3Evaluation,
  ...round3Captures('ocr', 30),
  ...round3Captures('assisted', 30),
  ...round3Captures('vision', 30),
  ...round3Captures('gpu', 3),
  ...round3Captures('baseline', 6),
]

const legacyOnly = new Set([
  'submission/REHEARSAL.webm',
  'submission/demo/index.html',
  'submission/DEMO.md',
  'tools/record.ts',
  'tools/evidence.mjs',
  'evidence/recording.json',
  'evidence/manifest.json',
  'evidence/verification.json',
])
const manifest = 'LENS-SOURCE.json'
const limit = 192 * 1024 * 1024
const sha = (data) => createHash('sha256').update(data).digest('hex')
const readStat = (path) => lstatSync(path, { throwIfNoEntry: false })

function checkLinks(files, ensure) {
  for (const [name, data] of files) {
    if (!name.endsWith('.md')) continue
    for (const [, link] of data.toString().matchAll(/\]\((?!https?:|#)([^)\s]+)/gi)) {
      const target = decodeURIComponent(link.split(/[?#]/)[0])
      const path = posix.join(posix.dirname(name), target).replace(/\/$/, '')
      ensure(
        files.has(path) || [...files.keys()].some((p) => p.startsWith(path + '/')),
        'Check relative links in ' + name + '. A linked file or directory is missing.',
      )
    }
  }
}

function describe(files, source, ensure) {
  const { version } = JSON.parse(files.get('package.json'))
  ensure(/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(version), 'Invalid release version.')
  const revision = (s) => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s)
  const committed = source?.kind === 'git'
  ensure(
    committed
      ? revision(source.revision)
      : source?.kind === 'working-copy' &&
          (source.baseRevision === null || revision(source.baseRevision)),
    'Missing or malformed source identity.',
  )
  const record = {
    schema: 'mirage-lens.source.v1',
    version,
    source: committed
      ? { kind: 'git', revision: source.revision }
      : { kind: 'working-copy', baseRevision: source.baseRevision },
    files: [...files].map(([path, bytes]) => ({ path, bytes: bytes.length, sha256: sha(bytes) })),
  }
  return Buffer.from(JSON.stringify(record, null, 2) + '\n')
}

export function lensHandoff(args, { allow, ensure, git, releaseBlobs, inspect, build }) {
  const [option, archive] = args
  const verify = option === '--lens-verify'
  ensure(
    verify
      ? args.length <= 2
      : args.length === 1 && ['--lens-review', '--lens', '--lens-working'].includes(option),
    'Use --lens-review, --lens, --lens-working or --lens-verify [archive.zip].',
  )
  const names = allow.filter((path) => !legacyOnly.has(path))
  ensure(
    new Set(names.map((n) => n.toLowerCase())).size === names.length,
    'Conflicting release paths.',
  )
  for (const name of names) {
    ensure(
      /^[\w.-]+(?:\/[\w.-]+)*$/.test(name) &&
        !/\/\.|(?:^|\/)(?:node_modules|dist|cache|__pycache__)(?:\/|$)/i.test(name) &&
        (!name.startsWith('.') ||
          ['.env.example', '.gitignore', '.gitattributes', '.npmrc'].includes(name)) &&
        !/\.(?:webm|mp4|mov|vtt|srt|zip|bin|gguf|onnx(?:_data)?|safetensors|pem|key)$/i.test(name),
      'Invalid Lens archive path.',
    )
  }
  const workingFiles = (paths) => {
    // A symlink or junction in any parent must not redirect a reviewed path.
    const directories = new Set(paths.map((p) => posix.dirname(p)))
    for (const folder of directories) {
      for (let p = folder; p !== '.'; p = posix.dirname(p))
        ensure(readStat(p)?.isDirectory(), 'Missing or unsafe directory ' + p + '.')
    }
    let size = 0
    return new Map(
      paths.map((name) => {
        const stat = readStat(name)
        ensure(
          stat?.isFile() && (size += stat.size) <= limit,
          'Missing or unsafe file ' + name + '.',
        )
        return [name, readFileSync(name)]
      }),
    )
  }

  function verifyArchive(path) {
    const stat = readStat(path)
    ensure(path.endsWith('.zip') && stat?.isFile() && stat.size <= limit, 'Invalid Lens archive.')
    const zip = readFileSync(path)
    const digest = sha(zip)
    const sidecar = path + '.sha256'
    const info = readStat(sidecar)
    ensure(
      info?.isFile() &&
        info.size < 512 &&
        readFileSync(sidecar, 'utf8') === digest + '  ' + basename(path) + '\n',
      'Missing or incorrect archive SHA-256.',
    )
    const expected = [...names, manifest]
    const remaining = new Set(expected.map((name) => 'mirage/' + name))
    let size = 0
    const content = unzipSync(zip, {
      filter(file) {
        ensure(
          remaining.delete(file.name) && (size += file.originalSize) <= limit,
          'Unexpected, repeated or oversized entry.',
        )
        return true
      },
    })
    ensure(!remaining.size, 'Missing archive entries.')
    console.log('SHA-256 ' + digest)
    return new Map(expected.map((name) => [name, Buffer.from(content['mirage/' + name])]))
  }

  const committed = option === '--lens'
  const snapshot = committed ? releaseBlobs(names) : undefined
  const files =
    snapshot?.files ??
    (archive ? verifyArchive(archive) : workingFiles(verify ? [...names, manifest] : names))
  const supplied = files.get(manifest)
  files.delete(manifest)
  for (const [name, data] of files) {
    if (verify) inspect(name, data)
    if (!name.endsWith('.png'))
      ensure(
        !/(?:file:\/\/\/|(?:^|[\s"'\x60(])(?:[a-z]:[\\/]+[\w.-]|\/(?:mnt|volumes|tmp|private\/var)\/))/im.test(
          data.toString(),
        ),
        'Remove local paths from ' + name + '.',
      )
  }
  checkLinks(files, ensure)
  if (verify) {
    ensure(
      supplied?.equals(describe(files, JSON.parse(supplied).source, ensure)),
      'Lens source differs from its manifest.',
    )
    console.log('Verified ' + files.size + ' source files against ' + manifest + '.')
    return
  }
  let baseRevision = null
  if (!committed) {
    try {
      if (!git(['rev-parse', '--show-prefix']).toString().trim())
        baseRevision = git(['rev-parse', '--verify', 'HEAD']).toString().trim()
    } catch {
      /* An unpacked source tree may have no Git history. */
    }
  }
  const source = committed
    ? { kind: 'git', revision: snapshot.revision }
    : { kind: 'working-copy', baseRevision }
  const record = describe(files, source, ensure)
  files.set(manifest, record)
  // A working tree has no commit timestamp. Use the ZIP epoch for stable bytes.
  const zip = build(files, snapshot?.mtime ?? new Date(1980, 0, 1))
  ensure(zip.length <= limit, 'Lens archive exceeds its size budget.')
  if (option === '--lens-review') {
    console.log('Lens preflight checked ' + files.size + ' entries. No archive written.')
    return
  }
  const id = committed ? snapshot.revision.slice(0, 12) : 'working-' + sha(record).slice(0, 12)
  const filename = 'mirage-lens-v' + JSON.parse(record).version + '-' + id + '.zip'
  for (const dir of ['.tmp', '.tmp/releases']) {
    if (!readStat(dir)) mkdirSync(dir)
    ensure(readStat(dir)?.isDirectory(), 'Unsafe output directory.')
  }
  const target = '.tmp/releases/' + filename
  const save = (path, bytes) => {
    const stat = readStat(path)
    if (stat)
      ensure(
        stat.isFile() && stat.size === bytes.length && readFileSync(path).equals(bytes),
        'A different ' + path + ' already exists. Preserve it separately.',
      )
    else writeFileSync(path, bytes, { flag: 'wx' })
  }
  save(target, zip)
  save(target + '.sha256', Buffer.from(sha(zip) + '  ' + filename + '\n'))
  const check = verifyArchive(target)
  for (const [name, data] of files)
    ensure(data.equals(check.get(name)), 'Archive readback differs for ' + name + '.')
  console.log(target + ' · ' + files.size + ' entries · ' + zip.length + ' bytes')
  console.log(committed ? 'Source revision ' + source.revision : 'Working copy · ' + sha(record))
}
