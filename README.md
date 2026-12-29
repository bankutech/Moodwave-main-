# MoodWave

MoodWave is a web-based music player, mood discovery app, and 3D instrument studio. It pairs a multi-page vanilla HTML/CSS/JS frontend with an Express 5 and MySQL backend, using local Three.js scenes and the Web Audio API for real-time audio visualization and interactive piano/guitar practice.

## Interesting Techniques

- **Real-time FFT and pitch detection** — Uses the [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) (`AudioContext` and `AnalyserNode`) to drive audio-reactive 3D visuals from live frequency data and perform monophonic pitch detection with parabolic interpolation, confidence scoring, and cents deviation in [public/studio/practice.js](public/studio/practice.js) and [public/mw-sound-world.js](public/mw-sound-world.js).
- **Custom GLSL shaders and 3D interaction** — Drives dual-layer wave terrain and particles with custom [WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API) shaders, procedural instrument geometry, raycast key/fret picking, and explicit GPU resource disposal in [public/mw-sound-world.js](public/mw-sound-world.js), [public/studio/piano3d.js](public/studio/piano3d.js), and [public/studio/fretboard3d.js](public/studio/fretboard3d.js).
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
├── ANTIGRAVITY_10_PROMPT_QUEUE.md
├── database.sql
├── er_model_schema.sql
├── LIVE_STREAMS_GUIDE.md
├── migrate_database.sql
├── MySQL.session.sql
├── package-lock.json
├── package.json
├── PRODUCTION_READINESS.md
├── README.md
└── upgrade.sql
```

- [blender-assets/moodwave-turntable/](blender-assets/moodwave-turntable/) — Source `.blend` file, exported `.glb` turntable model, and preview render.
- [docs/](docs/) — Project documentation, including migration notes.
- [music/](music/) — Directory for authorized local audio files served by the app.
- [public/](public/) — Static HTML pages, stylesheets, shared playback/library scripts, service worker, brand SVGs, and web manifest.
- [public/assets/](public/assets/) — Runtime 3D model and poster images served to the browser.
- [public/guitar/](public/guitar/) — Guitar-related static resources.
- [public/samples/](public/samples/) — Sample audio directories split into `guitar/` and `piano/`.
- [public/studio/](public/studio/) — Interactive 3D piano and guitar studio modules, DSP pitch detection, MIDI handling, and practice engine.
- [server/](server/) — Express 5 app setup, database pool, validation, and static/Three.js addon serving.
- [server/data/](server/data/) — Static JSON metadata used by server routes.
- [server/routes/](server/routes/) — API endpoints for auth, catalog pagination, live listings, guitar data, and retired external embed metadata.
- [tests/](tests/) — Automated unit, playback, library, recommendation, DSP, studio, security, and backend tests.
- [database.sql](database.sql), [migrate_database.sql](migrate_database.sql), [upgrade.sql](upgrade.sql), and [er_model_schema.sql](er_model_schema.sql) — SQL schema and migration scripts.
- [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) — Current QA results, measured DSP benchmarks, and remaining blockers.
