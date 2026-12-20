import type { GroundingSource, MapsPlace, TaskItem } from '../types/notsy';

export interface SmartSaveResult {
  title: string;
  tags: string[];
  keySentences: string[];
  model: string;
  promptVersion: string;
}

export interface ActionResult {
  content: string;
  items?: TaskItem[];
  targetLang?: 'ar' | 'en';
  model: string;
  promptVersion: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

export function wsUrl(path: string): string {
  if (API_BASE) {
    const base = API_BASE.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${base}${path}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${path}`;
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // Fallback below
  }
  return `Request failed (${res.status}). Your note is still saved locally.`;
}

export async function runSmartSave(
  text: string,
  uiLanguage: 'ar' | 'en',
  signal?: AbortSignal
): Promise<SmartSaveResult> {
  const res = await fetch(apiUrl('/api/ai/smart-save'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, uiLanguage }),
    signal,
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return res.json();
}

export async function runNoteAction(
  action: 'summarize' | 'tasks' | 'translate' | 'cleanup',
  text: string,
  uiLanguage: 'ar' | 'en',
  targetLang?: 'ar' | 'en',
  signal?: AbortSignal
): Promise<ActionResult> {
  const res = await fetch(apiUrl('/api/ai/action'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, text, uiLanguage, targetLang }),
    signal,
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return res.json();
}

export async function streamExplainNote(
  text: string,
  uiLanguage: 'ar' | 'en',
  callbacks: {
    onMeta?: (meta: { model: string; promptVersion: string }) => void;
    onDelta: (chunk: string) => void;
  },
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(apiUrl('/api/ai/explain'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, uiLanguage }),
    signal,
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  if (!res.body) throw new Error('No response stream received.');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n\n');
    buffer = lines.pop() ?? '';

    for (const block of lines) {
      const dataLine = block.split('\n').find((l) => l.startsWith('data:'));
      if (!dataLine) continue;
      const jsonStr = dataLine.slice(5).trim();
      if (!jsonStr) continue;
      const evt = JSON.parse(jsonStr) as {
        type: 'meta' | 'delta' | 'done' | 'error';
        text?: string;
        model?: string;
        promptVersion?: string;
        error?: string;
      };
      if (evt.type === 'meta' && evt.model && evt.promptVersion) {
        callbacks.onMeta?.({ model: evt.model, promptVersion: evt.promptVersion });
      } else if (evt.type === 'delta' && evt.text) {
        callbacks.onDelta(evt.text);
      } else if (evt.type === 'error') {
        throw new Error(evt.error || 'Explain stream failed.');
      }
    }
  }
}

export async function askAssistant(payload: {
  question: string;
  mode: 'notebook' | 'search' | 'maps';
  uiLanguage: 'ar' | 'en';
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  notes?: Array<{ id: string; title: string; content: string }>;
  location?: { latitude: number; longitude: number };
}): Promise<{
  text: string;
  sources?: GroundingSource[];
  places?: MapsPlace[];
  model?: string;
}> {
  const res = await fetch(apiUrl('/api/ai/ask'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return res.json();
}

export async function synthesizeSpeech(
  text: string,
  voice: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr' = 'Kore',
  language?: string
): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const res = await fetch(apiUrl('/api/ai/tts'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice, language }),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return res.json();
}

export async function transcribeAudioFile(
  data: string,
  mimeType: string,
  language?: string
): Promise<{ transcript: string; model: string }> {
  const res = await fetch(apiUrl('/api/ai/transcribe'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data, mimeType, language }),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return res.json();
}

export async function analyzeUploadedMedia(payload: {
  data: string;
  mimeType: string;
  kind: 'image' | 'video' | 'document' | 'audio';
  prompt?: string;
  uiLanguage: 'ar' | 'en';
}): Promise<{ content: string; model: string }> {
  const res = await fetch(apiUrl('/api/ai/analyze-media'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await readErrorMessage(res));
  return res.json();
}
