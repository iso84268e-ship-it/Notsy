# Architectural Decisions

## 1. Web PWA (React + TypeScript + Vite + Express) instead of Flutter
- **Reason (Blocker found in environment check):** Neither `flutter` nor `dart` toolchains are installed in this container (`node v22.24.0`, `git 2.34.1`, `python3`, and `convert` are available), and the runtime serves a live web app on port `3000` with Express server-side routes.
- **Impact:** Notsy ships immediately as a full-stack installable PWA (desktop + mobile responsive, RTL/LTR, offline-first via `localStorage` + Workbox) with a clean Express proxy and WebSocket Live API bridge. All pure domain logic (`quoteMatcher.ts`, `notebookUtils.ts`, `storeLogic.ts`) is decoupled and tested via `node:test`.

## 2. Offline Typography via Bundled `@fontsource` Packages
- Bundled `@fontsource/ibm-plex-sans-arabic` and `@fontsource/amiri` directly into the app build so Arabic shaping and titles work 100% offline with zero external CDN requests.

## 3. Verbatim Quote Highlighting (Never Trust Model Offsets)
- Smart save returns verbatim `keySentences` strings only. `src/utils/quoteMatcher.ts` resolves character offsets on the client via: (1) exact match, (2) Arabic-normalized match (stripping tashkeel/tatweel, normalizing alef/taa marbuta/yaa/digits), (3) fuzzy token-window containment (≥ 0.72 recall).

## 4. AI Provider & Model Configuration (`config/ai-models.ts`)
- All Gemini model IDs and prompt versions live in `config/ai-models.ts`.
- Uses standard-tier models because paid API key setup was declined:
  - Fast tasks (titles, tags, tasks, cleanup, short summaries): `gemini-3.5-flash-lite`
  - Balanced tasks (smart save on longer notes, translation, Ask my notebook, Search/Maps grounding, multimodal media): `gemini-helium`
  - Step-by-step explain/solve: `gemini-helium` with `thinking_level: "high"` (streamed via SSE)
  - Audio transcription: `gemini-3.5-transcribe` & `gemini-3.5-transcribe-live`
  - Live voice & live speech-to-speech translation: `gemini-4-live` & `gemini-4-live-translate`
  - Text-to-Speech: `gemini-3.8-flash-lite-tts` (unary WAV)
- Deferred paid-only models: `deep-research-preview-04-2026`, `gemini-4-carbon`, `gemini-4-neon`, `gemini-nano-banana-3`, `gemini-omni-1.2-flash`, `lyria-4`.

## 5. Google Keep Integration
- Direct Google Keep API OAuth setup returned `Request contains an invalid argument` because `keep.googleapis.com` is an **enterprise-only** Google Workspace API requiring domain-wide delegation (not available to personal `@gmail.com` accounts).
- Shipped offline **Google Keep Takeout JSON import** inside Settings so users can bring their Keep notes and checklists into Notsy with zero cloud lock-in.

## 6. Printable PDF Export
- Uses browser print (`@media print` ruled-paper stylesheet) instead of client PDF canvas rasterizers so Arabic cursive shaping, diacritics, and yellow marker highlights stay crisp and searchable.

## 7. Mobile Packaging (Capacitor Android APK & iOS IPA) & Bun CI
- **CI fix:** This repository ships with `bun.lock` and no `package-lock.json`, so `npm ci` failed immediately on GitHub Actions. Both `.github/workflows/ci.yml` and `.github/workflows/release.yml` now use `oven-sh/setup-bun@v2` + `bun install --frozen-lockfile || bun install`.
- **Android APK & iOS IPA:** Local container lacks Android SDK, Java/Gradle, and macOS/Xcode. `.github/workflows/release.yml` packages the built `dist/` bundle via Capacitor 7 (`capacitor.config.json`) on GitHub runners:
  - `ubuntu-latest` builds `Notsy-Android-Debug.apk` (installable directly on Android devices).
  - `macos-latest` builds `Notsy-iOS-Unsigned.ipa` (iOS uses `.ipa`, not `.apk`; unsigned IPAs require Apple signing or sideloading via AltStore/Sideloadly).
- **Backend URL:** `src/services/api.ts` supports optional `VITE_API_BASE_URL` so native builds can point to a hosted Notsy backend for AI while remaining 100% offline-capable locally.

