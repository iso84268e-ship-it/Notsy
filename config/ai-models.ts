/**
 * Single configuration file for all AI model IDs and prompt versions.
 * Switch providers or model versions here without editing route or UI code.
 *
 * NOTE: Paid-only models (gemini-4-carbon, gemini-4-neon, gemini-nano-banana-3,
 * gemini-omni-1.2-flash, lyria-4, deep-research-preview-04-2026) require a
 * billing-enabled API key. This deployment uses standard-tier models by default.
 */

export const AI_PROVIDER = 'gemini' as const;

export const AI_MODELS = {
  /** Fast, low-latency model for titles, tags, quick cleanup, and concise summaries */
  fast: 'gemini-3.5-flash-lite',
  /** Balanced default model for smart save, translation, chat, grounding, and multimodal analysis */
  balanced: 'gemini-helium',
  /** Step-by-step explain/solve using high reasoning depth on gemini-helium */
  reasoning: 'gemini-helium',
  /** Pre-recorded audio file transcription (requires v1beta audioAi client) */
  transcribe: 'gemini-3.5-transcribe',
  /** Live streaming microphone transcription (requires v1beta liveAi client) */
  transcribeLive: 'gemini-3.5-transcribe-live',
  /** Live bidirectional voice conversation (requires v1beta liveAi client) */
  liveVoice: 'gemini-4-live',
  /** Live speech-to-speech translation (requires v1beta liveAi client) */
  liveTranslate: 'gemini-4-live-translate',
  /** Single-speaker fast Text-to-Speech (requires v1beta audioAi client) */
  ttsFast: 'gemini-3.8-flash-lite-tts',
  /** Expressive / multi-speaker Text-to-Speech (requires v1beta audioAi client) */
  ttsExpressive: 'gemini-3.8-flash-tts',
} as const;

export const PROMPT_VERSIONS = {
  smartSave: 'smart-save-v1.0.0',
  summarize: 'summarize-v1.0.0',
  tasks: 'tasks-v1.0.0',
  explain: 'explain-v1.0.0',
  translate: 'translate-v1.0.0',
  cleanup: 'cleanup-v1.0.0',
  askNotebook: 'ask-notebook-v1.0.0',
  mediaAnalyze: 'media-analyze-v1.0.0',
  research: 'research-v1.0.0',
} as const;

export const RATE_LIMITS = {
  maxRequestsPerMinute: 45,
  maxNoteChars: 60000,
  chunkChars: 14000,
  maxUploadBytes: 15 * 1024 * 1024,
} as const;
