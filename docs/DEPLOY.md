# Run and publish Mirage Lens

[Mirage Lens](https://atharvdhiman.github.io/Mirage-Lens/) opens the screenshot reader. Both the [source](https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/visionpsy) and the [published files](https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/pages) belong to `AtharvDhiman/Mirage-Lens`. This is a separate GitHub Pages project.

| Destination | Link |
| --- | --- |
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
3. Copy the contents of `dist/` to the branch root, excluding `Mirage.html`. Include `index.html`, `assets/`, `reader/`, `check/`, `mirage.svg`, `NOTICES.md`, `Inter-LICENSE.txt` and `Manrope-LICENSE.txt`. Copy `submission/demo/index.html` to `demo/` with the approved `mirage-lens.mp4`, `mirage-lens.vtt` and `cover.jpg` from the [public demo folder](https://github.com/AtharvDhiman/Mirage-Lens/tree/codex/pages/demo) or a reviewed new recording. Keep an empty `.nojekyll` at the root. Keep local models, reports, sample uploads and build tools out of the published tree.
4. Review the staged paths. Check that the entry script and stylesheet in `index.html` exist and use relative URLs. Record the source commit in the release message and push the static commit to `codex/pages`.
5. In this repository's **Settings → Pages**, choose **Deploy from a branch**, select `codex/pages` and `/ (root)`, and save. Check the [Pages build](https://github.com/AtharvDhiman/Mirage-Lens/actions).

The [Vite configuration](../vite.config.ts) uses relative paths so scripts, images and reader files load under `/Mirage-Lens/`. The separate `dist/Mirage.html` file is an offline copy for recorded examples and manual review.

## Verify the release

- Open the homepage in a fresh tab. Load the links above directly, then refresh each one. Check that **GitHub source** leads to `AtharvDhiman/Mirage-Lens`.
- Select **Receipt** and verify the $6 discrepancy in Lens. Open **Why VisionPsy2?** and check the three layouts. Check the question and export flow. In **Scorecards**, select **Flipped sign** and choose **Compare with replay**. The example shows +$2.00, while the simulated group net is −$2.00. Confirm that the result reads **Figures differ** and that the report downloads.
- Choose [a fresh test image](../tools/vision/investigate/transfer.png) from disk. For the browser text reader, check that the worker and English data load under `/Mirage-Lens/reader/` and that no image is sent to a server.
- Open [Check this device](https://atharvdhiman.github.io/Mirage-Lens/check/) and press **Run checks**. Keep the page visible for OCR. Look for **12/12 passed**.
- Test on a narrow screen. Open **Story**, return to Scorecards and check that **Open this comparison** loads the reviewed follower count in Compare.

- Choose **Compare screenshots → Try example pair**. Confirm the example and check both +$2.00 changes. Download the text file. Repeat with [A](../tools/vision/investigate/transfer.png) and [B](../tools/vision/investigate/statement.png) as uploads. Check a first-time visitor sees the model download notice and can cancel.
- Verify that the 108-second walkthrough plays, the four chapters seek and the subtitle track loads. The player, VTT, cover and MP4 must be updated together.

If a release needs to be rolled back, revert the release commit on `codex/pages` in this repository and repeat the checks above.
