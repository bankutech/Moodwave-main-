# MoodWave — Production Readiness & Recruiter Evidence

**Date:** 28 December 2026
**Checkout:** `C:\Development\Projects\moodwave\Moodwave-main--master` (`master`, base commit `1dbd01f`)
**Status:** **Demo / Local-Verification Ready** (NOT live-production certified — see External Blockers below).
**Design Lock:** Existing visual design (layout, typography, colors, animations, navigation, 6 mood screens, and studio identity) preserved unchanged.

---

## 1. Final Gate Results (Exact Commands & Evidence)

| Gate | Status | Command / Evidence |
|---|---|---|
| JS syntax check | **PASS** | `npm run check` → exit `0` |
| Production dependency audit | **PASS** | `npm audit --omit=dev --json` → `0` vulnerabilities (`92` prod deps) |
| Isolated synthetic + Playwright suite (`8` files) | **PASS** | `node --test --test-concurrency=1 tests/baseline.test.js tests/playback.test.js tests/library.test.js tests/recommend.test.js tests/studio.test.js tests/dsp.test.js tests/security.test.js tests/backend.test.js` → `32/32` pass (`0` fail, `0` skipped, `9.28s`) |
| External audio extraction retired (MW-01) | **PASS** | `GET /api/audio/stream` → `410 Gone`; `@distube/ytdl-core` removed from `server/routes/external.js`; metadata-only `GET /api/audio/embed` returns official embed URL (`extraction: false`) |
| Path traversal, CSP & fail-closed auth | **PASS** | `tests/security.test.js`: `/.env`, `/package.json`, `/server/index.js`, `/music/../server/index.js`, `/%2e%2e/package.json` blocked; CSP `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `nosniff`, no `x-powered-by`; unauthenticated `/api/me/library`, `/api/favorites/1`, `DELETE /api/live-streams/1` return `401` |
| Validation & concurrency (MW-08) | **PASS** | `validate.text` rejects whitespace-only required strings (`400`); `server/db.js` + `server/routes/auth.js` map `ER_DUP_ENTRY` → `409` |
| Readiness vs liveness & fallback transparency (MW-06) | **PASS** | `/livez` → `200 { ok: true }`; `/healthz` → `503 { ok: false, database: false }` when DB down; `/songs` sets `X-MoodWave-Catalog: degraded-static` and honors `limit`/`offset`; `/api/live-streams` returns `503` instead of empty `[]` |
| Offline cache safety & ranges (MW-09) | **PASS** | `public/sw.js` deletes only `moodwave-`-prefixed caches, supports `MW_CLEAR_AUDIO_CACHE` purge on sign-out, returns `206` (including suffix `bytes=-N`) and `416` for unsatisfiable ranges |
| Canonical IDs, library sync & ratings (MW-02/03/04) | **PASS** | `public/mw-merge.js` merges tracks by normalized `pathname` + sorted non-`v` query and playlists by canonical `id`; `public/mw-account.js` confirms `body.data`, retries `409` up to `2` times, clears `mw:ratings` and `mw:guitar` on sign-out |
| Playback engine (Playwright + synthetic sine WAVs) | **PASS** | `tests/playback.test.js` (`5.38s`): play, `currentTime` advance, seek, next/prev queue order, volume, cross-page mini-player resume (`happy.html` → `about.html`), keyboard `m`/`n`, missing-file `data-state="error"` (`▶`), `0` page errors |
| Studio DSP & resource teardown (MW-11) | **PASS** | `tests/dsp.test.js` + `tests/studio.test.js`: `A4` calibration (`432/440/442 Hz`), original `pentatonic-drill`, metronome/BPM controls, full mic/analyser/MIDI/metronome teardown, `document.hidden` render pause, full Three.js geometry/material/texture disposal |
| Disposable MySQL migration & integration (`tests/api.test.js`, `tests/browser.test.js`) | **UNRUN** | No disposable MySQL instance was available in this environment; user's configured DB was intentionally untouched |
| Live physical microphone & hardware MIDI | **UNRUN** | Hardware-dependent; tested with deterministic synthetic sine buffers only |
| Real-GPU WebGL FPS profiling | **UNRUN** | Headless Chromium used SwiftShader software WebGL; FPS intentionally not reported |

---

## 2. Measured Metrics (Real Runs Only)

### DSP Monophonic Pitch Detection (`tests/dsp.test.js`)
- **Dataset:** `90` synthetic monophonic sine trials (`15` MIDI notes `40–76` × `44.1 kHz` & `48 kHz` × `432/440/442 Hz`, `2048`-sample frame)
- **Median absolute error:** `4` cents
- **p95 absolute error:** `13` cents
- **Median frame latency:** `16.41 ms`
- **p95 frame latency:** `23.15 ms`
- **Silence / low-noise false positives:** `0 / 20`

### Browser Views & 5× Studio Tab Cycle (Playwright Chromium, Synthetic Fixtures)
| View | Viewport | DOM Load | JS Heap | Overflow | Page Errors |
|---|---|---|---|---|---|
| `index.html` | `1366×768` | `509 ms` | `2.17 MB` | `false` | `0` |
| `happy.html` | `1366×768` | `226 ms` | `1.70 MB` | `false` | `0` |
| `discover.html` | `1366×768` | `232 ms` | `1.93 MB` | `false` | `0` |
| `studio.html` | `1366×768` | `473 ms` | `7.38 MB` | `false` | `0` |
| `studio.html` | `390×844` | `826 ms` | `7.38 MB` | `false` | `0` |
| `happy.html` | `390×844` | `307 ms` | `1.85 MB` | `false` | `0` |

- **5× repeated studio tab cycle (`piano ↔ guitar`, `1366×768`):** JS heap `10.67` → `11.69` → `11.28` → `10.65` → `11.48 MB` (`0` errors; steady heap, no runaway leak observed).
- **Before / After screenshots:** Stored in conversation artifact directories `before_screenshots/` (Order 01) and `after_screenshots/` (Order 09) using synthetic fixtures only (zero private or copyrighted titles).

---

## 3. Reproducible Local Setup

1. Install dependencies: `npm ci` (Node `>=18`; verified locally on Node `v26.15.0`).
2. Run syntax and isolated synthetic verification (no DB required):
   ```powershell
   npm run check
   node --test --test-concurrency=1 tests/baseline.test.js tests/playback.test.js tests/library.test.js tests/recommend.test.js tests/studio.test.js tests/dsp.test.js tests/security.test.js tests/backend.test.js
   ```
3. For a **fresh disposable MySQL database** only, follow `docs/MIGRATIONS.md` (`database.sql` → `upgrade.sql` → `migrate_database.sql`), set `.env` with disposable credentials, then run `npm test`.

---

## 4. Honest Resume Bullets (Evidence-Backed)

- Built and hardened **MoodWave**, a Node.js/Express 5, MySQL, and vanilla JS music practice & mood-playback app featuring a Three.js 3D guitar studio, Web Audio sample playback, and MIDI/monophonic DSP feedback.
- Implemented deterministic 3-way library sync with canonical playlist/track IDs, `1–5` star ratings, `409` optimistic-concurrency retry, and account-scoped offline service worker caching (`206`/`416` byte-range support).
- Tuned an autocorrelation monophonic pitch detector with parabolic interpolation and `A4` reference calibration (`432/440/442 Hz`), achieving `4` cents median / `13` cents p95 error across `90` synthetic sine trials (`44.1`/`48 kHz`) with `0/20` silence false positives.
- Retired unauthorized external audio extraction (`410 Gone`), enforced CSP/path-traversal protections, and added `32` automated unit/API/Playwright regression tests (`0` prod dependency vulnerabilities).

---

## 5. 90-Second Demo Script

- **0–15s:** Open `index.html` and highlight the mood-adaptive design, local-library positioning, and `studio.html` differentiator.
- **15–40s:** Switch to **Guitar Studio**, start **Minor Pentatonic Drill** with the built-in **Metronome** and `A4=440Hz` calibration pill, show 3D fretboard feedback and honest monophonic DSP note.
- **40–60s:** Open `discover.html`, switch between **Recommended / Default / A–Z / Favourites**, show explainable ranking reasons and playlist **Rename / Reorder / Rate**.
- **60–75s:** Play a synthetic tone on `happy.html`, navigate to `about.html`, show seamless cross-page mini-player resume and keyboard controls (`M` mute, `N` next).
- **75–90s:** Show `GET /api/audio/stream` returning `410`, `/healthz` returning `503` when DB is down, and the `32/32` passing test run + DSP benchmark output.

---

## 6. External Blockers & Remaining Limitations

- **Disposable MySQL required** to execute `tests/api.test.js`, `tests/browser.test.js`, and fresh schema migration validation against a live DB engine.
- **Public catalog audit (`public/songs.json`):** Metadata entries reference third-party track names; replace with 100% original/public-domain entries before any public deployment.
- **Dependency cleanup:** `@distube/ytdl-core` is no longer imported by `server/routes/external.js`, and can be removed from `package.json` when desired.
- **No push/deploy** performed; repository remains local with clean diff (`17` modified files, `10` new test/module/doc files, `0` deletions).

---

## 7. MoodWave 11 — Immersive 3D Studio Signature Experience

**Status:** **PASS** (local headless Chromium + SwiftShader WebGL; real-GPU FPS **UNRUN**)

### What Was Upgraded (Preserving Existing Design Language)
- **`public/studio/engine.js`:** Added passive `getMasterSpectrum(out)` tap (`AnalyserNode`, `fftSize=64`, `smoothingTimeConstant=0.78`) off the master audio bus — zero microphone capture, zero raw uploads, returns `false` when silent so visuals stay completely calm/flat during silence.
- **`public/studio/fretboard3d.js`:**
  - Procedural `CanvasTexture` rosewood grain (`512×128`) + `MeshPhysicalMaterial` lacquer `clearcoat` on the fretboard, headstock, and bridge body (zero external image fetches).
  - Authored headstock, 6 chrome tuning pegs/posts, bridge saddle, matte shadow-receiving studio desk, acoustic wall foam wedges, and flanking near-field studio monitors with power LEDs.
  - `PCFSoftShadowMap` directional key light, hemisphere fill, `ACESFilmicToneMapping`, and restrained magenta/cyan rim lights reacting **only** to real `getMasterSpectrum()` energy or plucked string energy.
  - 20-bar 3D FFT spectrum rail directly driven by real audio output (`scale.y = 0.06` flat when silent).
  - Smooth lerped camera transitions for `player`, **`performance`** (low 3/4 hero angle), `top`, and `bridge` presets; snaps immediately under `prefers-reduced-motion: reduce`.
- **`public/studio.html` & `public/studio.css`:** Added matching `Performance` preset button (`data-cam="performance"`) and deepened the Piano `.keys-shell` lacquered fallboard glow/shadow.

### Captured Screenshots (Real Browser, Zero Page Errors, Zero Overflow)
| Shot | Viewport | JS Heap | Overflow | Errors |
|---|---|---|---|---|
| `studio_3d_screenshots/01-guitar-player-1440x900.png` (silent, flat spectrum) | `1440×900` | `12.01 MB` | `false` | `0` |
| `studio_3d_screenshots/02-guitar-performance-1440x900.png` (live strum FFT spike) | `1440×900` | `14.00 MB` | `false` | `0` |
| `studio_3d_screenshots/03-piano-1440x900.png` | `1440×900` | `13.48 MB` | `false` | `0` |
| `studio_3d_screenshots/04-guitar-performance-390x844.png` | `390×844` | `14.45 MB` | `false` | `0` |

### 10–15 Second Demo Walkthrough (Recordable for Instagram / Reel)
1. **0–3s:** Open `studio.html#guitar` in **Player View** — calm obsidian studio, wood-grain rosewood neck, chrome tuners, monitors, flat spectrum rail.
2. **3–6s:** Click **Performance** — smooth cinematic camera glide down to the dramatic 3/4 hero angle.
3. **6–11s:** Click **Strum ↓** (or play an original exercise) — strings vibrate, gold pluck pulse fires, and the 20-bar magenta→cyan 3D spectrum spikes live from the real Web Audio output while rim lights bloom subtly.
4. **11–14s:** Switch to **Piano** or **Practice Mode** — show the lacquered ivory keyboard or Minor Pentatonic Drill with `A4=440Hz` calibration and measured cents feedback.

---

## 8. MoodWave 12 — Homepage Signature 3D Audio Sculpture

**Status:** **PASS** (headless Chromium + SwiftShader WebGL; real-GPU FPS **UNRUN**)

- **Exact reference preserved:** `"Music for every state of mind."` headline, MoodWave navigation, eyebrow, subhead, centered `GET STARTED →` (`mood.html`) and `EXPLORE →` (`discover.html`) CTAs, corner coordinates, and vignette remain untouched.
- **3D Audio Sculpture (`public/mw-hero-wave3d.js`):**
  - Replaced the flat 2D waveform with a **2-row × 68-column (`136`-bar) Three.js `InstancedMesh` sculpture** using `MeshPhysicalMaterial` (`metalness: 0.52`, `roughness: 0.24`, `clearcoat: 0.72`), magenta→violet→cyan instance color grading, reflective dark floor plane, and motivated purple/blue rim lights.
  - Smooth pointer/touch camera parallax, DPR capped `<= 2`, `document.hidden` pause, `prefers-reduced-motion` static mode, 2D canvas fallback if WebGL is unavailable, and full disposal on `pagehide`.
  - **No autoplay:** decorative idle wave only; explicit **▶ Sound preview** (`#heroToneBtn`) plays a generic Web Audio harmonic chord and drives **real `AnalyserNode` FFT amplitudes** (stopping cleanly returns bars to calm state).
- **Captured Screenshots (Zero Overflow, Zero Page Errors):**
  - `home_3d_screenshots/01-home-1366x768.png` (`1366×768`, heap `9.34 MB`, `ctaHref=mood.html`)
  - `home_3d_screenshots/02-home-1440x900-active.png` (`1440×900`, active FFT preview `aria-pressed="true"` → stopped `"false"`, heap `8.76 MB`)
  - `home_3d_screenshots/03-home-390x844.png` (`390×844` mobile, heap `9.39 MB`)
- **Polish:** Increased `#bars` opacity from `0.42` → `0.62` for clearer metallic depth under the protective text vignette.
