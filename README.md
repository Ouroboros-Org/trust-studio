# TRUST Studio

Piercing studios can preview TRUST jewellery on an ear, plan placements and book appointments from a phone or tablet.

## Use the studio

Open **Today** for the schedule, next opening and current fitting. By default the workspace opens directly on this device. Bookings stay in this browser on this origin. Use test details only. The [shared calendar setup](server/README.md) covers staff sign-in, PostgreSQL, storage choices and checks before bringing client data online.

1. Choose **New fitting**. Scan an ear, upload a photo, mark a **2D map** or try the sample ear. During a scan, select the side and keep the rim and lobe in the outline. Once enough clear frames match, take a separate photo while the second view processes.
2. Drag the photo with one finger. Pinch to zoom and twist to rotate. **Adjust photo** reopens the original during this fitting.
3. Choose jewellery and tap a placement. Drag the tag to move the piece. Tap the piece to select it, then twist with two fingers or drag the rotation handle. Tap the handle to turn 15°. Pinching a selection adjusts the preview by up to 8% either way. The catalogue size stays the same. Use **Reset fit** to restore the initial angle and scale. The surface estimates visible depth. Verify placement and size in person.
4. **Book appointment** opens a single-chair calendar with half-hour starts from 09:00 to 17:30 and a closing time of 18:00. Select a date and duration, add client details and confirm. Staff can share the booking, export an ICS file or reschedule from **Calendar** or **Clients**.
5. Search **Clients** by name, phone or email. Visits appear together when the name and a nonempty contact match. **New fitting** from a client record carries over only the name and contact. Switching tabs keeps the current fitting in memory. Reloading clears unsaved work.

## Visual references

These photographs informed the starting angles and visible arcs. They are visual comparisons only. The app uses its own sample assets and makes no requests to Instagram.

| Placement | Examples and what to compare |
| --- | --- |
| Lobe, second and upper lobe | [Stacked lobes](https://www.instagram.com/p/DZgEIXPEhiv/) and [paired hoops](https://www.instagram.com/p/DcY37e8lw8K/) show how the angle changes along the lower edge. |
| Helix and mid helix | Compare the narrow outer arc in [this mixed set](https://www.instagram.com/p/DcHKYYgl0Np/) with the [upper ear](https://www.instagram.com/p/DcHKYYgl0Np/?img_index=2). |
| Conch | [Double-row hoop](https://www.instagram.com/p/Debb8K3jzlv/) and [multiple placements](https://www.instagram.com/trust_mannheim_piercing/p/Dg8SIVEhWL3/) show the front crossing the outer rim. |
| Tragus | [TRUST’s hoop](https://www.trust-mannheim.de/wp-content/uploads/2026/07/WhatsApp-Image-2026-04-30-at-14.17.07.jpeg) and [a second studio’s hoop](https://www.instagram.com/p/DXHBLTyleJZ/) hang toward the lower edge. Compare the [stud](https://www.trust-mannheim.de/wp-content/uploads/2025/10/TRAGUSLOBE.jpeg). |
| Rook and daith | Compare the [narrow rook hoops](https://www.instagram.com/p/DcHKYYgl0Np/?img_index=2) and [ridge setting](https://www.instagram.com/p/DXWyb-xD7WT/) with the [open daith arc](https://www.instagram.com/p/DPLi2wsiUUq/) and [gallery example](https://www.trust-mannheim.de/wp-content/uploads/2025/10/CONCHHELIXTRAGUSDAITHLOBE.jpeg). |
| Flat and forward helix | The [flat cluster](https://www.instagram.com/p/DHwTuYbRbzu/) and [forward helix pair](https://www.instagram.com/p/DcY37e8lw8K/) show stud positions. Hoop previews here are estimates. |
| Anti-tragus | [Side view](https://www.instagram.com/p/CoKnPNArFQZ/) and [angled view](https://www.instagram.com/p/DBURJYVhGqJ/) from other studios show the ring crossing the lower ridge. |

## Components

- [Fitting workspace](src/studio/) and [camera](src/capture/) use React, TypeScript, pointer gestures and canvas. The [model](model/README.md) runs only for scanning or fitting an image. About 42 MB of model and runtime files load from the same origin on first use. Neither the sample nor the map needs them.
- [Calendar](src/calendar/) uses a browser store or the [Vercel Function](api/studio.ts) and [booking service](server/studio.ts). Both modes use the same [time rules](shared/time.ts).
- The wordmark and primary orange (#ff7a00) come from [TRUST Wholesale](https://www.trust-wholesale.de/). The clean ear and nine jewellery cutouts are generated samples. Confirm catalogue names, assets, materials, dimensions, availability and prices with TRUST before using them commercially. See [third-party notices](public/notices.txt).

## Develop

Use Node 24. Run `npm ci`, then `npm run dev`. Use localhost for camera access on the development machine. The development server uses browser storage by default.

For Vercel, import the repository root with the Vite preset. [vercel.json](vercel.json) sets the build command and output directory. No environment variables are needed for browser storage. On a phone, open the HTTPS address directly for camera permission.

| Check | Command |
| --- | --- |
| Change check including type checking, migrations, tests and build | `npm run check` |
| Prepare browser tests | `npx playwright-core install --only-shell chromium webkit` |
| Full check including Chromium, WebKit and the shared calendar | `npm run verify` |
| Inspect phone and tablet layouts after building | `node tests/fixture.mjs` |
| Render 12 placements for each of three pieces in `test-results/` and check the mirrored booking image after building | `node tests/placements.mjs` |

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
