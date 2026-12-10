# REP — Offline Workout Tracker PWA

A personal, offline-first strength training tracker built as an installable Progressive Web App (PWA) for iOS Home Screen and mobile browsers.

**Live App:** [https://rep.haki0615.workers.dev](https://rep.haki0615.workers.dev)

> **Project Versions & Goal**  
> - **`v1.0-local` ([`v1-local` branch](../../tree/v1-local) / [`v1.0-local` tag](../../releases/tag/v1.0-local))**: Baseline offline PWA built locally using **Qwen3.8-27B** alongside specialized **Skills** and targeted fine-tuning.  
> - **`v2.1` (`main` branch)**: Upgraded with science-based BMI/goal routine planning, sub-muscle targeting & grip variants, weekly muscle heatmap, monthly attendance calendar, body composition tracking, one-hand quick steppers, and barbell plate calculator.

---

## Screenshots

| Home & Planner | Workout & Plate Calc | Grip & Muscle Map | Heatmap & Calendar |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/home.png" width="195" alt="Home" /> | <img src="docs/screenshots/workout-log.png" width="195" alt="Workout Log" /> | <img src="docs/screenshots/muscle-map.png" width="195" alt="Muscle Map" /> | <img src="docs/screenshots/history.png" width="195" alt="History Heatmap & Calendar" /> |

---

## How to Install & Use Offline

### iPhone / iPad (iOS Safari)
1. Open **[https://rep.haki0615.workers.dev](https://rep.haki0615.workers.dev)** in **Safari** once while online so the Service Worker caches the app shell and exercise data.
2. Tap the **Share** button (`□↑`) at the bottom of Safari.
3. Select **Add to Home Screen** → **Add**.
4. Launch **REP** from your Home Screen. It runs in standalone full-screen mode and works **100% offline** (even in Airplane Mode).

### Android (Chrome)
1. Open **[https://rep.haki0615.workers.dev](https://rep.haki0615.workers.dev)** in **Chrome**.
2. Tap the **⋮** menu → **Add to Home screen** / **Install app**.

### Desktop (Chrome / Edge)
1. Visit **[https://rep.haki0615.workers.dev](https://rep.haki0615.workers.dev)**.
2. Click the **Install** icon in the address bar (or use it directly in the browser).

> **Tip:** All workout logs, routines, favorites, and settings are stored locally in your browser's IndexedDB. Use **Settings → JSON 내보내기 / JSON 복원** to back up or transfer your data between devices.

---

## Features

- **100% Offline PWA**: Workbox Service Worker precaches the app shell and exercise master dataset (`exercises.json`), with on-demand `CacheFirst` caching for exercise illustrations.
- **Local-First Storage (IndexedDB)**: Workouts, sets, routines, favorites, rest timers, and preferences are persisted locally via `idb` — no account or backend required.
- **BMI & Goal Routine Planner**: Enter height, weight (auto BMI calculation), goal (`hypertrophy`, `strength`, `fat_loss`, `beginner`), days/week (`2–6`), and equipment environment (`gym`, `home`, `bodyweight`) to generate balanced multi-day routines offline.
- **Supersets & Smart Targets**: Pair exercises into supersets (no rest between paired exercises; timer starts after the pair completes) and get weight, rep, and rest-time recommendations tailored to your profile when starting new exercises.
- **Sub-Muscle Targeting & Grip Variants**: Separates back (`등 상부` / `광배근` / `등 하부`), chest (`상부` / `하부`), and shoulders (`전면` / `측면` / `후면`), with interactive grip switching (`와이드 오버그립` / `뉴트럴` / `언더그립` / `클로즈`) that updates the MuscleMap, linked grip photos, and substitute recommendations in real time.
- **One-Hand Steppers & Barbell Plate Calculator**: Adjust weights (`±2.5kg` / `±5lb`) and reps (`±1회`) with one thumb without opening the keyboard, plus automatic per-side plate breakdowns for barbell exercises (`20kg bar + per side`).
- **Weekly Heatmap, Monthly Calendar & Replay**: Visualizes muscles targeted this week via `MuscleMap`, tracks monthly workout attendance, and lets you replay or save any past session as a routine.
- **Body Composition & BMI Tracker**: Log weight, height (auto BMI), skeletal muscle mass (SMM), and body fat trends with interactive SVG charts.
- **Improved Substitutes & 416+ Exercises**: Scored substitute engine matching sub-muscles, movement pattern, compound/isolation category, and equipment diversity, plus Korean gym machine filters (`머신`, `프리웨이트`, `케이블`, `맨몸`).
- **Rest Timer & Global RestBar**: `endTime`-based timer with iOS-unlocked Web Audio alerts and a persistent bottom `RestBar` across tabs.
- **Exercise Library & Muscle Map**: Bilingual search (Korean/English), equipment and muscle-group filters, substitute exercise suggestions, and interactive SVG muscle highlighting via `@emmorts/body-muscles`.
- **JSON Backup & Restore**: Export and restore your entire workout database as a single JSON file.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, React Router (`HashRouter` with keep-alive tabs)
- **Storage & PWA**: `idb` (IndexedDB), `vite-plugin-pwa` (Workbox)
- **Tooling & Tests**: Vite, Oxlint, Vitest (`jsdom` + `fake-indexeddb`)

---

## Getting Started

```bash
npm install
npm run dev      # Start local dev server
npm run lint     # Run linter (oxlint)
npx vitest run   # Run test suite (106 tests)
npm run build    # Build production bundle (dist/)
```

---

## Deployment (Cloudflare Pages / Workers)

Since REP is a purely static PWA, it can be deployed with zero watermarks on Cloudflare via **GitHub integration** or **Direct Upload**:

- **Build command**: `npm run build`
- **Build output directory**: `dist`

---

## Third-party Credits

- **@emmorts/body-muscles v2.1.1** — SVG muscle illustration map (`src/components/MuscleMap.tsx`)
  - License: Apache-2.0 (see `node_modules/@emmorts/body-muscles/LICENSE` and `NOTICE`)
  - Copyright: EmMorts (fork of `vulovix/body-muscles`)
