# MoodWave

![Express](https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white) ![Three.js](https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=white)

A browser music player and mood discovery workspace, with a Web Audio visualizer and interactive local instrument scenes.

> **Scope:** The former Vercel hosting is retired. Use locally supplied or authorized music; the project does not grant rights to third-party audio.

MoodWave is a web-based music player, mood discovery experience, Web Audio visualizer, and interactive 3D piano & guitar studio. It pairs a multi-page vanilla HTML/CSS/JS frontend with an Express 5 and MySQL backend, using local Three.js scenes and the Web Audio API for real-time audio visualization and instrument practice.

## Features

- **3D Sound World & Cinematic UI** — Full-bleed WebGL wave terrain homepage, transparent navigation bar, mood-adaptive lighting palettes, and a holographic optical-disc CD interface for Vibe Check and Player.
- **Real-Time Audio & Visualizer** — Event-driven playback engine with local audio import, Web Audio ambient synth fallback (`Ambient Preview`), live FFT-driven waves, and selectable visualizer quality settings.
- **Interactive 3D Instrument Studio** — Detailed procedural Three.js upright piano and dreadnought acoustic guitar (with studio monitor speakers and live FFT spectrum bar), raycast key/fret picking, metronome, Web MIDI support, and monophonic pitch detection.
- **Installable PWA** — Web App Manifest, separate `any` and `maskable` Wave-M icons, iOS home-screen metadata, in-app `Install` prompt button (shown when the browser reports installability), and a byte-range-aware offline service worker.
- **Personal Library & Security** — Favorites, playlists, ratings, conflict-safe account sync (`409 Conflict` retries), Helmet security headers, rate limiting, and fail-closed API ownership checks.

## Interesting Techniques

- **Real-time FFT and pitch detection** — Uses the [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) (`AudioContext` and `AnalyserNode`) to drive audio-reactive 3D visuals from live frequency data and perform monophonic pitch detection with parabolic interpolation, confidence scoring, and cents deviation in [public/studio/practice.js](public/studio/practice.js) and [public/mw-sound-world.js](public/mw-sound-world.js).
- **Custom GLSL shaders and 3D interaction** — Drives dual-layer wave terrain, anisotropic CD reflections, procedural instrument geometry, raycast key/fret picking, and explicit GPU resource disposal in [public/mw-sound-world.js](public/mw-sound-world.js), [public/mw-cd3d.js](public/mw-cd3d.js), [public/studio/piano3d.js](public/studio/piano3d.js), and [public/studio/fretboard3d.js](public/studio/fretboard3d.js).
- **Visibility-aware animation loops** — Pairs [`requestAnimationFrame`](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) with the [Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) (`document.hidden`) and [`ResizeObserver`](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) so hidden tabs stop rendering and canvases avoid per-frame resizing.
- **Byte-range aware offline caching** — Uses a [Service Worker](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API) in [public/sw.js](public/sw.js) with prefix-scoped cache cleanup, `206`/`416` range-response handling, and `postMessage` cache purging (`MW_CLEAR_AUDIO_CACHE`) on sign-out.
- **Event-driven playback and autoplay recovery** — Treats [HTMLMediaElement events](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement#events) as the source of truth for transport state, persists progress for local audio, and catches `NotAllowedError` when autoplay is blocked in [public/mw-player.js](public/mw-player.js).
- **Web MIDI and fallback input** — Supports connect/disconnect handling through the [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API) alongside keyboard and pointer controls in [public/studio/](public/studio/).
- **Conflict-safe library sync** — Uses canonical path-and-query track IDs in [public/mw-merge.js](public/mw-merge.js) and bounded `409 Conflict` retry logic in [public/mw-account.js](public/mw-account.js) to keep playlists, favorites, and ratings consistent.
- **Mood-driven design tokens** — Applies lighting and palette changes across pages with [CSS custom properties](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_cascading_variables/Using_CSS_custom_properties) in [public/mw-global.css](public/mw-global.css).
- **Deterministic recommendation ranking** — Scores catalog items transparently from user-visible metadata without opaque model claims in [public/mw-recommend.js](public/mw-recommend.js).

## Technologies, Libraries, and Fonts

### Runtime & Backend

[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A518-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/) [![Express 5](https://img.shields.io/badge/Express-5.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/) [![MySQL](https://img.shields.io/badge/MySQL-mysql2-4479A1?style=for-the-badge&logo=mysql&logoColor=white)](https://github.com/sidorares/node-mysql2) [![Helmet](https://img.shields.io/badge/Helmet-8.x-222222?style=for-the-badge)](https://helmetjs.github.io/) [![express-rate-limit](https://img.shields.io/badge/express--rate--limit-8.x-4B5563?style=for-the-badge)](https://express-rate-limit.mintlify.app/) [![CORS](https://img.shields.io/badge/CORS-2.x-6B7280?style=for-the-badge)](https://github.com/expressjs/cors) [![dotenv](https://img.shields.io/badge/dotenv-17.x-ECD53F?style=for-the-badge&logo=dotenv&logoColor=black)](https://github.com/motdotla/dotenv)

### Frontend, 3D & Testing

[![Three.js](https://img.shields.io/badge/Three.js-0.188-000000?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org/) [![WebGL](https://img.shields.io/badge/WebGL-Shaders-990000?style=for-the-badge&logo=webgl&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API) [![Web Audio API](https://img.shields.io/badge/Web%20Audio%20API-DSP%20%2F%20FFT-1E40AF?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) [![Service Worker](https://img.shields.io/badge/Service%20Worker-Offline%20Cache-0F766E?style=for-the-badge)](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API) [![Playwright](https://img.shields.io/badge/Playwright-core-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)](https://playwright.dev/)

### Fonts

[![Cormorant Garamond](https://img.shields.io/badge/Google%20Fonts-Cormorant%20Garamond-1A73E8?style=for-the-badge&logo=googlefonts&logoColor=white)](https://fonts.google.com/specimen/Cormorant+Garamond) [![Syne](https://img.shields.io/badge/Google%20Fonts-Syne-1A73E8?style=for-the-badge&logo=googlefonts&logoColor=white)](https://fonts.google.com/specimen/Syne) [![DM Mono](https://img.shields.io/badge/Google%20Fonts-DM%20Mono-1A73E8?style=for-the-badge&logo=googlefonts&logoColor=white)](https://fonts.google.com/specimen/DM+Mono)

## Project Structure

```text
moodwave/
├── .github/
├── blender-assets/
│   └── moodwave-turntable/
├── docs/
├── music/
├── public/
│   ├── assets/
│   ├── guitar/
│   ├── samples/
│   │   ├── guitar/
│   │   └── piano/
│   └── studio/
├── server/
│   ├── data/
│   └── routes/
├── tests/
├── .env.example
├── .gitignore
├── app.js
├── database.sql
├── er_model_schema.sql
├── LIVE_STREAMS_GUIDE.md
├── migrate_database.sql
├── package-lock.json
├── package.json
├── PRODUCTION_READINESS.md
├── README.md
├── upgrade.sql
└── vercel.json
```

- [blender-assets/moodwave-turntable/](blender-assets/moodwave-turntable/) — Source `.blend` file, exported `.glb` turntable model, and preview render.
- [docs/](docs/) — Project documentation, including migration notes.
- [music/](music/) — Directory for authorized local audio files served by the app.
- [public/](public/) — Static HTML pages, stylesheets, shared playback/library scripts, service worker, brand SVGs, PWA icons, and web manifest.
- [public/assets/](public/assets/) — Runtime 3D model and poster images served to the browser.
- [public/guitar/](public/guitar/) — Guitar-related static resources.
- [public/samples/](public/samples/) — Sample audio directories split into `guitar/` and `piano/`.
- [public/studio/](public/studio/) — Interactive 3D piano and guitar studio modules, DSP pitch detection, MIDI handling, and practice engine.
- [server/](server/) — Express 5 app setup, database pool, validation, and static/Three.js addon serving.
- [server/data/](server/data/) — Static JSON metadata used by server routes.
- [server/routes/](server/routes/) — API endpoints for auth, catalog pagination, live listings, guitar data, and external embed metadata.
- [tests/](tests/) — Automated baseline, playback, library, recommendation, DSP, studio, security, and backend tests.
- [app.js](app.js) and [vercel.json](vercel.json) — Serverless Express entrypoint and bundled asset config for Vercel deployments.
- [database.sql](database.sql), [migrate_database.sql](migrate_database.sql), [upgrade.sql](upgrade.sql), and [er_model_schema.sql](er_model_schema.sql) — SQL schema and migration scripts.
- [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) — QA results, measured DSP benchmarks, and environment notes.

## Install & Run Locally

```bash
npm install
cp .env.example .env   # configure DB_HOST, DB_USER, DB_NAME, DB_PASSWORD as needed
npm start              # starts MoodWave on http://localhost:3000 (or $PORT)
```

Verify syntax and tests:

```bash
npm run check
npm test
```

Health checks: `/livez` (process liveness), `/readyz` (env + database readiness), `/healthz` (database connectivity). Without MySQL credentials configured, the static frontend, `Ambient Preview` synth, visualizer, and 3D instrument studio still run.

## Install as an App (PWA)

MoodWave is installable on desktop and mobile over **HTTPS** or **`localhost`**:

- **Desktop (Chrome / Edge):** Click **Install** in the navbar or the address bar install icon.
- **Android (Chrome / Edge):** Tap **Install** in the navbar or browser menu (**Add to Home screen**). Plain LAN HTTP URLs will not trigger the native install prompt.
- **iPhone / iPad (Safari):** Tap **Share → Add to Home Screen**.

## Deploy to Vercel

The Express 5 app is exported via [app.js](app.js) with Three.js static assets traced in [vercel.json](vercel.json). Set `DB_HOST`, `DB_USER`, `DB_NAME`, and `DB_PASSWORD` in your Vercel project environment variables if you want MySQL-backed accounts and live listings enabled.

## Music on this device

Open Player → Library and pick audio you have permission to use. On phones, choose multiple files with the system picker. Browsers cannot silently enumerate a phone's music library or read protected streaming downloads. Where available, Choose folder includes subfolders and Rescan checks the last authorized folder for additions. Grant read access again if asked. Other browsers require selecting the folder or files again. There is no background watcher.

The installed app opens the player. Use HTTPS or localhost and let the service worker finish installing online before going offline. Audio copies and supported MP3 covers stay in IndexedDB. Track details, tags, favorites, playlists and progress stay in this site's browser profile. People sharing a profile share these copies. Clearing site data or browser eviction can remove them. Keep originals. Remove deletes the local copy only.

Import accepts supported audio up to 64 MB per file. Identical bytes are deduplicated even after renaming. Standard ID3v2.3/4 title, artist and JPEG/PNG cover frames are supported with filename fallback. Mood ordering prioritizes manual tags and estimates similarity from the opening audio. It does not determine emotions. Use Library to select a mood and Queue to browse matching local music.
