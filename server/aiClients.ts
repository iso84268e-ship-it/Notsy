import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;

export function hasApiKey(): boolean {
  return typeof process.env.GEMINI_API_KEY === 'string' && process.env.GEMINI_API_KEY.trim().length > 0;
}

/** Shared Gemini Interactions client for text, JSON, grounding, and multimodal input */
export const ai = new GoogleGenAI({
  apiKey: apiKey ?? '',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

/** Dedicated v1beta client for TTS and pre-recorded audio transcription */
export const audioAi = new GoogleGenAI({
  apiKey: apiKey ?? '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

/** Dedicated v1beta client for Live API WebSocket sessions */
export const liveAi = new GoogleGenAI({
  apiKey: apiKey ?? '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export interface ApiErrorInfo {
  status: number;
  message: string;
}

export function formatUpstreamError(err: unknown): ApiErrorInfo {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'AI rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (lower.includes('timeout') || lower.includes('aborted')) {
    return {
      status: 504,
      message: 'The AI request timed out. Please try again with a shorter note.',
    };
  }
  return {
    status: 502,
    message: raw.slice(0, 220) || 'AI service returned an error. Your note is safely saved locally.',
  };
}
