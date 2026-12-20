# Security Policy

- API keys (`GEMINI_API_KEY`) must only reside in server-side environment variables and never be bundled into client assets.
- All AI calls use `store: false` and the server never logs note content.
- Report vulnerabilities privately to the repository maintainers.
