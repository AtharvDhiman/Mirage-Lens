# Run and publish Mirage Lens

### Refund Investigator on GitHub Pages

The [public prototype](https://atharvdhiman.github.io/Mirage-Lens/#/refund) uses earlier source `1f34207` on Pages commit `2acb254`. The row review release was prepared locally. No remote branch, account or hosted media changed. See the [verification log](VERIFICATION.md) for tested revisions.

### Local verification

Run `npm ci`, then `npm run dev -- --open /#/refund` on Windows with npm.cmd if needed. Verify the ZIP in an installed source tree. In the fresh extraction run `npm ci` first so the checksum verifier can import its ZIP library, then run `node tools/handoff.mjs --lens-verify`. Use Node 22.19.0 and npm 11.6.2 for this release.

```sh
npx playwright install chromium webkit
npm run check
npm run refund:regression
npm run refund:regression -- --webkit
npm run refund:v3:browser
npm run refund:site
npm run refund:smoke -- --device
npm run refund:preview
```

The preview serves [the nested local route](http://127.0.0.1:4199/Mirage-Lens/#/refund). Set `LENS_PREVIEW_PORT` to another unoccupied port if required. The site command stages an immutable folder under `.tmp/site-…/Mirage-Lens/` from the current build, with a sibling integrity manifest. It includes `.nojekyll`, checks, relative reader assets, licenses and example PNGs. It excludes the inlined standalone file and the existing media subtree. Open `dist/Mirage.html` directly and choose Check a refund for offline practice or manual entry. After changes rebuild and stage again. Smoke tests require the matching staged build. WebKit runs if installed.

To prepare a new source package, review `node tools/handoff.mjs --lens-review`, commit the intended files, then use `npm run handoff:lens` once. It reads the checked-out source revision and refuses existing destinations. Check the sidecar, per-file manifest and ZIP via `node tools/handoff.mjs --lens-verify path/to/archive.zip` from the source tree. Distribute only the reviewed archive. It intentionally omits recording-dependent files and cached weights. Legacy release scripts remain in the full repository.

### Existing public routes

[Mirage Lens](https://atharvdhiman.github.io/Mirage-Lens/) opens the screenshot reader. Both the [source](https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/visionpsy) and the [published files](https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/pages) belong to `AtharvDhiman/Mirage-Lens`. This is a separate GitHub Pages project.

| Destination | Link |
| --- | --- |
| Refund Investigator | [Refund Investigator](https://atharvdhiman.github.io/Mirage-Lens/#/refund) · **Try example** or **Use my screenshots** |
| Screenshot investigation | [Homepage](https://atharvdhiman.github.io/Mirage-Lens/) · [#/investigate](https://atharvdhiman.github.io/Mirage-Lens/#/investigate) |
| Walkthrough | [Live browser run](https://atharvdhiman.github.io/Mirage-Lens/demo/#layout) · [Side-by-side export](https://atharvdhiman.github.io/Mirage-Lens/demo/#pair) |
| Scorecard replay | [#/lens](https://atharvdhiman.github.io/Mirage-Lens/#/lens) |
| Four interactive chapters | [#/mirage](https://atharvdhiman.github.io/Mirage-Lens/#/mirage) |
| Compare the simulated order books | [#/compare](https://atharvdhiman.github.io/Mirage-Lens/#/compare) |
| Explore scenarios | [#/casebook/07](https://atharvdhiman.github.io/Mirage-Lens/#/casebook/07) |

For event requirements, demo steps and prior-work disclosures, see the [DoraHacks submission notes](../submission/DORAHACKS.md).

## Build and test

Start in the repository root with Node 22.19.0 and npm 11.6.2, or use a compatible Node release listed in [package.json](../package.json). The first install needs network access. On Windows, use `npm.cmd` and `npx.cmd` if PowerShell blocks script launchers.

```sh
npm ci
npx playwright install chromium
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
npm run preview
```

Open the local URL printed by Vite. Check both a recorded example and a fresh screenshot. For desktop inference and browser WebGPU requirements, see the [reader guide](../tools/vision/README.md). The public site runs in the browser. The optional desktop reader uses its own loopback server.

## Publish the static site

1. Use a clean checkout of `codex/visionpsy`. Check that the repository is `AtharvDhiman/Mirage-Lens` and that the source commit you intend to publish is on that branch. Run `npm run build` for a fresh `dist/`.
2. In a separate clean checkout of the **same repository**, prepare `codex/pages` as the static branch. For a first release, start that branch with an empty tree. Check the branch and repository again before staging.
3. Only with authorization for this same repository, update the static application files from the verified stage. Leave the entire existing `demo/` subtree untouched. Do not mirror or replace the branch root. Keep `.nojekyll` and exclude `Mirage.html`.
4. Review the staged paths. Check that the entry script and stylesheet in `index.html` exist and use relative URLs. Record the source commit in the release message and push the static commit to `codex/pages`.
5. In this repository's **Settings → Pages**, choose **Deploy from a branch**, select `codex/pages` and `/ (root)`, and save. Check the [Pages build](https://github.com/AtharvDhiman/Mirage-Lens/actions).

The [Vite configuration](../vite.config.ts) uses relative paths so scripts, images and reader files load under `/Mirage-Lens/`. The separate `dist/Mirage.html` file is an offline copy for recorded examples and manual review.

## Verify the release

Run `npm run refund:regression -- --live` against the public GitHub Pages route. This opt-in test uses 40 fictional images, no wallet and no model download. It reads the expected results only after all 26 fresh browser uploads and report downloads finish. The local version, `npm run refund:regression`, starts a temporary production preview on port 4397. Add `-- --webkit` for a local WebKit run or `-- --live --webkit` for the public site. The archived `refund:check` replay remains separate and reproduces the original text-only readings.

- Open the homepage in a fresh tab. Load the links above directly, then refresh each one. Check that **GitHub source** leads to `AtharvDhiman/Mirage-Lens`.
- Select **Receipt** and verify the $6 discrepancy in Lens. Open **Why VisionPsy2?** and check the three layouts. Check the question and export flow. In **Scorecards**, select **Flipped sign** and choose **Compare with replay**. The example shows +$2.00, while the simulated group net is −$2.00. Confirm that the result reads **Figures differ** and that the report downloads.
- Choose [a fresh test image](../tools/vision/investigate/transfer.png) from disk. For the browser text reader, check that the worker and English data load under `/Mirage-Lens/reader/` and that no image is sent to a server.
- Open [Check this device](https://atharvdhiman.github.io/Mirage-Lens/check/) and press **Run checks**. Keep the page visible for OCR. Look for **12/12 passed**.
- Test on a narrow screen. Open **Story**, return to Scorecards and check that **Open this comparison** loads the reviewed follower count in Compare.

- Choose **Compare screenshots → Try example pair**. Confirm the example and check both +$2.00 changes. Download the text file. Repeat with [A](../tools/vision/investigate/transfer.png) and [B](../tools/vision/investigate/statement.png) as uploads. Check a first-time visitor sees the model download notice and can cancel.
- Verify that the 108-second walkthrough plays, the four chapters seek and the subtitle track loads. The player, VTT, cover and MP4 must be updated together.

If a release needs to be rolled back, revert the release commit on `codex/pages` in this repository and repeat the checks above.
