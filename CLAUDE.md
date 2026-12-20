# CLAUDE.md / AGENTS.md Guide — Notsy (نوتسي)

## Commands
- `npm run dev` — start Express + Vite + `/ws/live` WebSocket bridge on port `3000`
- `npm test` — run deterministic `node:test` unit tests (`npx --yes tsx --test src/utils/*.test.ts`)
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm run build` — build production Vite PWA bundle

## Architecture Rules
- All AI model IDs live in `config/ai-models.ts`.
- Never import `@google/genai` in client code (`src/`). Route through `server.ts` (`/api/ai/*` and `/ws/live`).
- Never log note content on the server.
- Never trust model-provided highlight offsets; resolve quotes with `src/utils/quoteMatcher.ts`.
- Pure notebook logic lives in `src/utils/` with unit tests in `src/utils/notsy.test.ts`.
- Always honor the per-notebook `isPrivate` flag and global `settings.aiEnabled` switch.
- Support both Arabic (`dir="rtl"`) and English (`dir="ltr"`) and Light ("Notebook") / Dark ("Night desk").
