# TRUST Studio

Piercing studios can preview TRUST jewellery on an ear, plan placements and book appointments from a phone or tablet.

## Show the demo

Import the repository root in Vercel with the Vite preset, Node 24, `npm ci`, `npm run build` and output directory `dist`. [vercel.json](vercel.json) supplies these build settings. No environment variables are needed for a demo. On a phone, open the deployed HTTPS address directly for camera permission.

1. Choose **Scan ear**. Select the side and keep the rim and lobe in the outline. After the camera collects enough clear frames and matches the ear, take a separate photo while the second view processes. Use **Upload** for a saved photo or **2D map** to mark points without a scan.
2. Drag with one finger. Pinch to zoom and twist to rotate. **Adjust photo** reopens the original during this fitting. The fitted surface approximates visible depth. Verify placement and sizing in person.
3. Tap jewellery and choose a point. Tap a piece to fine-tune its position, finish and size. Twist to rotate the selected piece. Use the eye to compare and the placement count to review the selection.
4. **Book appointment** opens a single-chair calendar with half-hour starts from 09:00 to 17:30 and a closing time of 18:00. Select a date and duration, add test client details and confirm. Staff can share the booking, export an ICS file or reschedule from Calendar or Clients.

Demo appointments stay in the current browser on this origin. Use sample information. The [shared calendar setup](server/README.md) covers staff keys, PostgreSQL, storage choices and checks before bringing client data online.

## Components

- [Fitting workspace](src/studio/) and [camera](src/capture/) use React, TypeScript, pointer gestures and canvas. The [model](model/README.md) runs only for scanning or fitting an image. About 42 MB of model and runtime files load from the same origin on first use. Neither the sample nor the map needs them.
- [Calendar](src/calendar/) uses a local demo store or the [Vercel Function](api/studio.ts) and [booking service](server/studio.ts). Both modes use the same [time rules](shared/time.ts).
- The wordmark and primary orange (#ff7a00) come from [TRUST Wholesale](https://www.trust-wholesale.de/). The clean ear and nine jewellery cutouts are generated samples. Confirm catalogue names, assets, materials, dimensions, availability and prices with TRUST before using them commercially. See [third-party notices](public/notices.txt).

## Develop

Use Node 24. Run `npm ci`, then `npm run dev`. Use localhost for camera access on the development machine. The development server runs the demo by default.

| Check | Command |
| --- | --- |
| Change check including type checking, migrations, tests and build | `npm run check` |
| Prepare browser tests | `npx playwright-core install --only-shell chromium webkit` |
| Full check including Chromium, WebKit and the shared calendar | `npm run verify` |
| Inspect phone and tablet layouts after building | `node tests/fixture.mjs` |

On Linux add `--with-deps` to browser installation. Browser checks use a synthetic camera stream, the packaged ONNX model, the build's response headers and a disposable PostgreSQL-compatible PGlite instance. Chromium supplies native two-touch injection. These checks do not establish device accuracy or verify a hosted database connection.

## Find information

| Question | Home |
|---|---|
| What went wrong, and how was it investigated and resolved? | [Issues](https://github.com/Ouroboros-Org/trust-studio/issues) |
| What is changing now? | [Pull requests](https://github.com/Ouroboros-Org/trust-studio/pulls) |
| What comes next? | [Milestones](https://github.com/Ouroboros-Org/trust-studio/milestones) and the [planning Project](https://github.com/orgs/Ouroboros-Org/projects/8) |
| What did we learn, and how does it work? | [Handbook](wiki/Home.md) |
| What was delivered? | [Releases](https://github.com/Ouroboros-Org/trust-studio/releases) |

[CONTRIBUTING](CONTRIBUTING.md) describes how to make a change, and [AGENTS](AGENTS.md) adds what agents need. [Information homes](wiki/Information-homes.md) explains where each kind of information belongs.
