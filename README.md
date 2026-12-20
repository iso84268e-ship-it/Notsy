# Notsy — نوتسي

**"Write or say anything. Notsy keeps what matters."**
**«اكتب أو قول أي حاجة. نوتسي بيحفظ لك المهم.»**

Notsy is an Arabic-first (RTL, Egyptian Arabic friendly) and English (LTR) offline-first AI notebook inspired by a real paper school notebook: ruled lines, red diary margin dates, bundled offline Arabic typography (`IBM Plex Sans Arabic` + `Amiri`), and animated yellow marker highlights drawn directly across verbatim quotes.

## Quickstart

```bash
npm install
cp .env.example .env   # add GEMINI_API_KEY
npm run dev            # starts Express + Vite + Live WebSocket bridge on http://localhost:3000
```

Run tests, type checks, and production build:

```bash
npm test
npm run lint
npm run build
```

## Features

- **Offline-first notebook:** Notebooks, notes, tags, pin, archive, 30-day trash restore, undo/redo, full-text Arabic-normalized search, and automatic RTL/LTR per paragraph.
- **Three quick entry points:** Write, Speak (live dictation / live voice chat / live translation / audio file transcription), and Paste & understand.
- **Smart save highlighter:** AI returns a title, 1–3 tags, and verbatim key sentences; the client locates exact/normalized/fuzzy spans locally (never trusting model offsets) and sweeps marker highlights in place.
- **One-tap actions:** Summarize (chunked map-reduce for long notes), Tasks checkboxes, Explain / Solve (streamed step-by-step), Translate (Arabic ↔ English), Clean up, and Read aloud (TTS).
- **Privacy controls:** Per-notebook Private lock blocks AI requests, live sending indicator, local export/restore (Markdown, JSON, printable PDF), Google Keep Takeout JSON import, and Delete all data.
- **Installable PWA:** Bundled fonts and Workbox precaching so the notebook works offline.

## Changing App ID & Name

```bash
node scripts/rename-app.mjs --id com.example.mynotsy --name "MyNotsy" --arabic "نوتسي"
```

## Documentation

- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Architectural & toolchain decisions
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System overview & diagram
- [`docs/SETUP.md`](docs/SETUP.md) — Environment, secrets & deployment steps
- [`docs/PROGRESS.md`](docs/PROGRESS.md) — Milestone tracker
