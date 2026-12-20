# Setup & Deployment

## Local Development

1. Install dependencies: `bun install` (or `npm install`)
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. Start the server: `bun run dev` (serves UI, `/api/*`, and `/ws/live` on port `3000`).

## GitHub Actions: Web, Android APK & iOS IPA

Every push to `main`, manual **Actions → Build & Release → Run workflow**, or `v*.*.*` tag builds:

- **`Notsy-Web-PWA`** (`notsy-web-*.tar.gz` + checksums)
- **`Notsy-Android-APK`** (`Notsy-Android-Debug.apk` — install directly on any Android phone)
- **`Notsy-iOS-IPA`** (`Notsy-iOS-Unsigned.ipa` — iOS does not use `.apk`; unsigned `.ipa` requires sideloading via AltStore/Sideloadly or signing with an Apple Developer account to install on an iPhone)

### Optional: Connecting the mobile APK/IPA to AI features
By default, mobile builds work 100% offline as a local notebook. To enable AI actions inside the APK/IPA, host the Notsy server (with `GEMINI_API_KEY` on the server) and set the GitHub Repository Variable `VITE_API_BASE_URL` (e.g. `https://your-notsy-server.com`) under **Settings → Secrets and variables → Actions → Variables**.

### Instant install without sideloading (Android & iPhone)
Open the live web app in **Chrome (Android)** and tap **Install app**, or in **Safari (iPhone)** and tap **Share → Add to Home Screen**.

## Optional Paid Models

To enable paid-only features (`deep-research-preview-04-2026`, `gemini-4-carbon`, `gemini-nano-banana-3`, `gemini-omni-1.2-flash`, `lyria-4`), attach a billing-enabled `GEMINI_API_KEY` in **Settings > Secrets** and update `config/ai-models.ts`.
