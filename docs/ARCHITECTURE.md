# Architecture

```mermaid
flowchart LR
  subgraph Client["Notsy Web PWA (React + Vite + Tailwind)"]
    UI["3-Pane / Mobile Notebook UI"]
    Core["Pure Domain Logic\n(quoteMatcher, notebookUtils, storeLogic)"]
    Store["Local Storage + Workbox Offline Cache"]
    UI --> Core
    UI --> Store
  end

  subgraph Server["Express Server Proxy (server.ts)"]
    API["/api/ai/* REST & SSE Routes\n(rateLimit + zod validation)"]
    WS["/ws/live WebSocket Bridge\n(16kHz PCM in / 24kHz PCM out)"]
  end

  subgraph Gemini["Gemini API (Server-Side Key Only)"]
    TXT["gemini-3.5-flash-lite & gemini-helium"]
    AUD["gemini-3.5-transcribe & gemini-3.8-flash-lite-tts (v1beta)"]
    LIVE["gemini-4-live / translate / transcribe-live (v1beta)"]
  end

  UI -- "HTTPS / SSE (never sends API key)" --> API
  UI -- "WebSocket" --> WS
  API --> TXT
  API --> AUD
  WS --> LIVE
```

- **No secrets in client:** `GEMINI_API_KEY` stays strictly in `server.ts` (`process.env.GEMINI_API_KEY`).
- **No content logging:** Server logs only route, HTTP status, and latency (`ms`).
- **Stateless calls:** `store: false` is passed on all Interactions API calls.
