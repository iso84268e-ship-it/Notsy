# Setup & Deployment

## Local Development

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. Start the server: `npm run dev` (serves UI, `/api/*`, and `/ws/live` on port `3000`).

## GitHub Release

1. Push to a new GitHub repository.
2. Tag a release: `git tag v1.0.0 && git push --tags`
3. GitHub Actions (`release.yml`) runs lint, tests, builds the PWA, and attaches `notsy-web-v1.0.0.tar.gz` + `checksums.txt`.

## Optional Paid Models

To enable paid-only features (`deep-research-preview-04-2026`, `gemini-4-carbon`, `gemini-nano-banana-3`, `gemini-omni-1.2-flash`, `lyria-4`), attach a billing-enabled `GEMINI_API_KEY` in **Settings > Secrets** and update `config/ai-models.ts`.
