import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import { z } from 'zod';
import { ai, audioAi, liveAi, hasApiKey, formatUpstreamError } from './server/aiClients.ts';
import { rateLimitMiddleware } from './server/rateLimit.ts';
import { AI_MODELS, PROMPT_VERSIONS, RATE_LIMITS } from './config/ai-models.ts';
import { chunkLongText } from './src/utils/notebookUtils.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '20mb' }));

// CORS for local / PWA web builds
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: hasApiKey(),
    models: {
      fast: AI_MODELS.fast,
      balanced: AI_MODELS.balanced,
      transcribe: AI_MODELS.transcribe,
      transcribeLive: AI_MODELS.transcribeLive,
      liveVoice: AI_MODELS.liveVoice,
      liveTranslate: AI_MODELS.liveTranslate,
      tts: AI_MODELS.ttsFast,
    },
  });
});

// Schemas
const smartSaveInputSchema = z.object({
  text: z.string().min(1).max(RATE_LIMITS.maxNoteChars),
  currentTitle: z.string().max(200).optional(),
  uiLanguage: z.enum(['ar', 'en']).default('ar'),
});

const smartSaveOutputSchema = z.object({
  title: z.string().min(1).max(120),
  tags: z.array(z.string().min(1).max(40)).min(1).max(3),
  keySentences: z.array(z.string().min(3).max(400)).max(6),
});

const actionInputSchema = z.object({
  action: z.enum(['summarize', 'tasks', 'translate', 'cleanup']),
  text: z.string().min(1).max(RATE_LIMITS.maxNoteChars),
  targetLang: z.enum(['ar', 'en']).optional(),
  uiLanguage: z.enum(['ar', 'en']).default('ar'),
});

const explainInputSchema = z.object({
  text: z.string().min(1).max(RATE_LIMITS.maxNoteChars),
  uiLanguage: z.enum(['ar', 'en']).default('ar'),
});

const askInputSchema = z.object({
  question: z.string().min(1).max(4000),
  mode: z.enum(['notebook', 'search', 'maps']).default('notebook'),
  uiLanguage: z.enum(['ar', 'en']).default('ar'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(8000),
      })
    )
    .max(20)
    .optional(),
  notes: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        content: z.string().max(6000),
      })
    )
    .max(25)
    .optional(),
  location: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
    })
    .optional(),
});

const ttsInputSchema = z.object({
  text: z.string().min(1).max(5000),
  voice: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).default('Kore'),
  language: z.string().max(20).optional(),
});

const transcribeInputSchema = z.object({
  data: z.string().min(10),
  mimeType: z.string().min(5).max(80),
  language: z.string().max(20).optional(),
});

const mediaAnalyzeSchema = z.object({
  data: z.string().min(10),
  mimeType: z.string().min(5).max(80),
  kind: z.enum(['image', 'video', 'document', 'audio']),
  prompt: z.string().max(2000).optional(),
  uiLanguage: z.enum(['ar', 'en']).default('ar'),
});

function requireApiKey(res: express.Response): boolean {
  if (!hasApiKey()) {
    res.status(503).json({
      error: 'AI is not configured on this server (missing GEMINI_API_KEY). Offline notebook features continue to work.',
    });
    return false;
  }
  return true;
}

// Never log note content — only route name, status, and duration
function logMetric(route: string, status: number, startedAt: number): void {
  console.info(`[notsy-api] ${route} ${status} ${Date.now() - startedAt}ms`);
}

// --- 1. Smart Save (title + 1-3 tags + verbatim key sentences) ---
app.post('/api/ai/smart-save', rateLimitMiddleware, async (req, res) => {
  const startedAt = Date.now();
  if (!requireApiKey(res)) return;

  const parsed = smartSaveInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please add some note text before running Smart save.' });
    return;
  }

  const { text, uiLanguage } = parsed.data;
  const snippet = text.length > 16000 ? `${text.slice(0, 12000)}\n...\n${text.slice(-4000)}` : text;

  const systemInstruction = [
    'You are Notsy, a calm notebook assistant for Arabic (including Egyptian dialect) and English notes.',
    'Analyze the note and return strictly valid JSON matching the requested schema.',
    'Rules:',
    '1. title: concise, clear title (max 7 words) in the note primary language. For Egyptian dialect notes, use clear simple Arabic.',
    '2. tags: 1 to 3 short topic tags (no # prefix) in the note primary language.',
    '3. keySentences: 2 to 5 VERBATIM sentences or key phrases copied character-for-character from the note text.',
    '   NEVER paraphrase keySentences. NEVER include character offsets.',
    `Fallback UI language if ambiguous: ${uiLanguage === 'ar' ? 'Arabic' : 'English'}.`,
  ].join('\n');

  const jsonSchema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      tags: { type: 'array', items: { type: 'string' } },
      keySentences: { type: 'array', items: { type: 'string' } },
    },
    required: ['title', 'tags', 'keySentences'],
  };

  try {
    let lastError: unknown;
    const model = text.length < 1800 ? AI_MODELS.fast : AI_MODELS.balanced;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const interaction = await ai.interactions.create({
          model,
          input: snippet,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: jsonSchema,
          },
          store: false,
        });

        const rawJson = (interaction.output_text ?? '').trim();
        const candidate = JSON.parse(rawJson);
        const validated = smartSaveOutputSchema.parse(candidate);
        logMetric('/api/ai/smart-save', 200, startedAt);
        res.json({
          ...validated,
          model,
          promptVersion: PROMPT_VERSIONS.smartSave,
        });
        return;
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError;
  } catch (err) {
    const info = formatUpstreamError(err);
    logMetric('/api/ai/smart-save', info.status, startedAt);
    res.status(info.status).json({ error: info.message });
  }
});

// --- 2. One-Tap Actions (summarize w/ map-reduce, tasks JSON, translate, cleanup) ---
app.post('/api/ai/action', rateLimitMiddleware, async (req, res) => {
  const startedAt = Date.now();
  if (!requireApiKey(res)) return;

  const parsed = actionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid action request. Ensure your note is not empty.' });
    return;
  }

  const { action, text, targetLang, uiLanguage } = parsed.data;

  try {
    if (action === 'summarize') {
      const chunks = chunkLongText(text, RATE_LIMITS.chunkChars);
      let summaryText = '';
      if (chunks.length > 1) {
        const partials: string[] = [];
        for (const chunk of chunks.slice(0, 6)) {
          const part = await ai.interactions.create({
            model: AI_MODELS.fast,
            input: chunk,
            system_instruction:
              'Summarize this section in 2-3 concise bullet points in the same language as the input. Write clear simple Arabic for dialect input.',
            store: false,
          });
          if (part.output_text) partials.push(part.output_text.trim());
        }
        const reduced = await ai.interactions.create({
          model: AI_MODELS.balanced,
          input: partials.join('\n\n'),
          system_instruction:
            'Combine these section summaries into one clean, non-redundant summary (max 5 bullet points) in the input language.',
          store: false,
        });
        summaryText = (reduced.output_text ?? '').trim();
      } else {
        const interaction = await ai.interactions.create({
          model: AI_MODELS.fast,
          input: text,
          system_instruction:
            'Summarize this note concisely in 2 to 5 crisp bullets (or 1 short paragraph if the note is brief). Match the note language; write clear simple Arabic for Egyptian dialect input.',
          store: false,
        });
        summaryText = (interaction.output_text ?? '').trim();
      }

      logMetric('/api/ai/action:summarize', 200, startedAt);
      res.json({
        content: summaryText,
        model: chunks.length > 1 ? AI_MODELS.balanced : AI_MODELS.fast,
        promptVersion: PROMPT_VERSIONS.summarize,
      });
      return;
    }

    if (action === 'tasks') {
      const interaction = await ai.interactions.create({
        model: AI_MODELS.fast,
        input: text,
        system_instruction:
          'Extract concrete, actionable tasks/to-dos from this note. Return strictly JSON matching the schema. Write each task concisely in the note language. If no explicit tasks exist, propose up to 3 practical next steps.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: { type: 'array', items: { type: 'string' } },
            },
            required: ['items'],
          },
        },
        store: false,
      });
      const json = JSON.parse((interaction.output_text ?? '{"items":[]}').trim());
      const items = z.array(z.string().min(1)).max(15).parse(json.items ?? []);
      logMetric('/api/ai/action:tasks', 200, startedAt);
      res.json({
        content: items.map((t) => `- [ ] ${t}`).join('\n'),
        items: items.map((t, i) => ({ id: `task-${Date.now()}-${i}`, text: t, done: false })),
        model: AI_MODELS.fast,
        promptVersion: PROMPT_VERSIONS.tasks,
      });
      return;
    }

    if (action === 'translate') {
      const dest = targetLang || (uiLanguage === 'ar' ? 'en' : 'ar');
      const interaction = await ai.interactions.create({
        model: AI_MODELS.balanced,
        input: text,
        system_instruction:
          dest === 'ar'
            ? 'Translate this text into natural, clear, easy-to-read Arabic. Preserve Markdown headings, bullet lists, checkboxes, and math formulas.'
            : 'Translate this text (including any Egyptian Arabic expressions) into natural, accurate English. Preserve Markdown headings, bullet lists, checkboxes, and math formulas.',
        store: false,
      });
      logMetric('/api/ai/action:translate', 200, startedAt);
      res.json({
        content: (interaction.output_text ?? '').trim(),
        targetLang: dest,
        model: AI_MODELS.balanced,
        promptVersion: PROMPT_VERSIONS.translate,
      });
      return;
    }

    // cleanup
    const interaction = await ai.interactions.create({
      model: AI_MODELS.fast,
      input: text,
      system_instruction:
        'Clean up this dictated or messy text: fix punctuation, spelling, line breaks, and remove filler words (like um, uh, يعني, إم, آه). Keep the speaker wording, dialect nuance, and meaning intact. Return ONLY the cleaned text.',
      store: false,
    });
    logMetric('/api/ai/action:cleanup', 200, startedAt);
    res.json({
      content: (interaction.output_text ?? '').trim(),
      model: AI_MODELS.fast,
      promptVersion: PROMPT_VERSIONS.cleanup,
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    logMetric(`/api/ai/action:${action}`, info.status, startedAt);
    res.status(info.status).json({ error: info.message });
  }
});

// --- 3. Streamed Explain / Solve (high thinking on gemini-helium) ---
app.post('/api/ai/explain', rateLimitMiddleware, async (req, res) => {
  const startedAt = Date.now();
  if (!requireApiKey(res)) return;

  const parsed = explainInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please add note content before running Explain / Solve.' });
    return;
  }

  const { text, uiLanguage } = parsed.data;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent({ type: 'meta', model: AI_MODELS.reasoning, promptVersion: PROMPT_VERSIONS.explain });

  try {
    const stream = await ai.interactions.create({
      model: AI_MODELS.reasoning,
      input: text,
      system_instruction: [
        'You are a patient, crystal-clear tutor inside the Notsy notebook.',
        'If the note contains a question, math/physics problem, or task, solve it step by step with numbered steps and verify the final answer.',
        'If the note is an explanation, concept, or meeting text, break down the core idea simply with an example.',
        'Answer in the note language (use clear, simple Arabic for Arabic/Egyptian input; English for English input).',
        `Default language if mixed equally: ${uiLanguage === 'ar' ? 'Arabic' : 'English'}.`,
      ].join('\n'),
      generation_config: {
        thinking_level: 'high',
      },
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        sendEvent({ type: 'delta', text: event.delta.text });
      }
    }

    sendEvent({ type: 'done' });
    logMetric('/api/ai/explain', 200, startedAt);
  } catch (err) {
    const info = formatUpstreamError(err);
    logMetric('/api/ai/explain', info.status, startedAt);
    sendEvent({ type: 'error', error: info.message });
  } finally {
    res.end();
  }
});

// --- 4. Ask My Notebook + Search Grounding + Maps Grounding ---
app.post('/api/ai/ask', rateLimitMiddleware, async (req, res) => {
  const startedAt = Date.now();
  if (!requireApiKey(res)) return;

  const parsed = askInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please type a question to ask.' });
    return;
  }

  const { question, mode, uiLanguage, history = [], notes = [], location } = parsed.data;

  try {
    const historyBlock =
      history.length > 0
        ? history.map((m) => `${m.role === 'user' ? 'User' : 'Notsy'}: ${m.text}`).join('\n')
        : '';

    if (mode === 'maps') {
      const mapsTool: { type: 'google_maps'; latitude?: number; longitude?: number } = {
        type: 'google_maps',
      };
      if (location) {
        mapsTool.latitude = location.latitude;
        mapsTool.longitude = location.longitude;
      }

      const interaction = await ai.interactions.create({
        model: AI_MODELS.balanced,
        input: historyBlock ? `${historyBlock}\nUser: ${question}` : question,
        system_instruction: `You are Notsy's helpful place guide. Answer clearly in ${uiLanguage === 'ar' ? 'Arabic' : 'English'} using live Google Maps results.`,
        tools: [mapsTool],
        store: false,
      });

      const placesByUrl = new Map<string, { name?: string; url: string; reviewSnippets?: string[] }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'google_maps_result') {
          for (const resItem of step.result ?? []) {
            for (const place of resItem.places ?? []) {
              if (place.url) {
                const snippets = Array.isArray(place.review_snippets)
                  ? place.review_snippets.map((s) => (typeof s === 'string' ? s : JSON.stringify(s))).slice(0, 2)
                  : undefined;
                placesByUrl.set(place.url, {
                  name: place.name,
                  url: place.url,
                  reviewSnippets: snippets,
                });
              }
            }
          }
        } else if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'place_citation' && ann.url && !placesByUrl.has(ann.url)) {
                  placesByUrl.set(ann.url, {
                    name: ann.name,
                    url: ann.url,
                  });
                } else if (ann.type === 'url_citation' && ann.url && !placesByUrl.has(ann.url)) {
                  placesByUrl.set(ann.url, {
                    name: ann.title,
                    url: ann.url,
                  });
                }
              }
            }
          }
        }
      }

      logMetric('/api/ai/ask:maps', 200, startedAt);
      res.json({
        text: (interaction.output_text ?? '').trim(),
        places: Array.from(placesByUrl.values()),
        model: AI_MODELS.balanced,
      });
      return;
    }

    if (mode === 'search') {
      const interaction = await ai.interactions.create({
        model: AI_MODELS.balanced,
        input: historyBlock ? `${historyBlock}\nUser: ${question}` : question,
        system_instruction: `You are Notsy's web research assistant. Answer clearly in ${uiLanguage === 'ar' ? 'Arabic' : 'English'} (matching the question language) using up-to-date Google Search results and cite facts faithfully.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });

      const sourcesMap = new Map<string, { url: string; title?: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !sourcesMap.has(ann.url)) {
                  sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      logMetric('/api/ai/ask:search', 200, startedAt);
      res.json({
        text: (interaction.output_text ?? '').trim(),
        sources: Array.from(sourcesMap.values()),
        model: AI_MODELS.balanced,
      });
      return;
    }

    // mode === 'notebook'
    const context =
      notes.length > 0
        ? notes
            .map((n) => `--- NOTE [${n.id}]: ${n.title} ---\n${n.content}`)
            .join('\n\n')
        : '(No non-private notes matched this query yet.)';

    const interaction = await ai.interactions.create({
      model: AI_MODELS.balanced,
      input: `Here are the user's relevant notebook pages:\n\n${context}\n\n${historyBlock ? `Conversation so far:\n${historyBlock}\n\n` : ''}User question: ${question}`,
      system_instruction: [
        'You are Notsy, answering strictly from the user notebook pages provided.',
        'If the answer is in a note, mention the note title naturally so the user can jump straight to it.',
        'If the notes do not contain the answer, say so honestly instead of inventing details.',
        `Answer in the language of the question (fallback: ${uiLanguage === 'ar' ? 'Arabic' : 'English'}).`,
      ].join('\n'),
      store: false,
    });

    logMetric('/api/ai/ask:notebook', 200, startedAt);
    res.json({
      text: (interaction.output_text ?? '').trim(),
      model: AI_MODELS.balanced,
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    logMetric(`/api/ai/ask:${mode}`, info.status, startedAt);
    res.status(info.status).json({ error: info.message });
  }
});

// --- 5. Text-to-Speech (unary WAV via v1beta audioAi) ---
app.post('/api/ai/tts', rateLimitMiddleware, async (req, res) => {
  const startedAt = Date.now();
  if (!requireApiKey(res)) return;

  const parsed = ttsInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Text is empty or too long to read aloud.' });
    return;
  }

  const { text, voice, language } = parsed.data;
  try {
    const interaction = await audioAi.interactions.create({
      model: AI_MODELS.ttsFast,
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style: 'Warm, calm, clear notebook reader',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            ...(language ? { language } : {}),
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No audio was returned from the speech service.' });
      return;
    }

    logMetric('/api/ai/tts', 200, startedAt);
    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      model: AI_MODELS.ttsFast,
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    logMetric('/api/ai/tts', info.status, startedAt);
    res.status(info.status).json({ error: info.message });
  }
});

// --- 6. Pre-recorded Audio Transcription (via v1beta audioAi) ---
app.post('/api/ai/transcribe', rateLimitMiddleware, async (req, res) => {
  const startedAt = Date.now();
  if (!requireApiKey(res)) return;

  const parsed = transcribeInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please upload a valid audio recording.' });
    return;
  }

  const { data, mimeType, language } = parsed.data;
  const approxBytes = (data.length * 3) / 4;
  if (approxBytes > RATE_LIMITS.maxUploadBytes) {
    res.status(413).json({ error: 'Audio file is too large (max 15 MB).' });
    return;
  }

  try {
    const langHint =
      language && language !== 'device'
        ? ` The speaker is likely speaking ${language}.`
        : '';
    const interaction = await audioAi.interactions.create({
      model: AI_MODELS.transcribe,
      input: [
        {
          type: 'audio',
          data,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: `Transcribe this audio verbatim in its original language (keep Arabic in Arabic script and English in English script).${langHint}`,
        },
      ],
      store: false,
    });

    logMetric('/api/ai/transcribe', 200, startedAt);
    res.json({
      transcript: (interaction.output_text ?? '').trim(),
      model: AI_MODELS.transcribe,
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    logMetric('/api/ai/transcribe', info.status, startedAt);
    res.status(info.status).json({ error: info.message });
  }
});

// --- 7. Multimodal Media Analysis (Image / Video / Document / Audio) ---
app.post('/api/ai/analyze-media', rateLimitMiddleware, async (req, res) => {
  const startedAt = Date.now();
  if (!requireApiKey(res)) return;

  const parsed = mediaAnalyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please attach a supported file (image, video, PDF, or audio).' });
    return;
  }

  const { data, mimeType, kind, prompt, uiLanguage } = parsed.data;
  const approxBytes = (data.length * 3) / 4;
  if (approxBytes > RATE_LIMITS.maxUploadBytes) {
    res.status(413).json({ error: 'File exceeds the 15 MB limit.' });
    return;
  }

  try {
    const defaultPrompt =
      uiLanguage === 'ar'
        ? 'استخرج أي نص واضح من الملف ولخّص النقاط الأساسية بشكل مرتب.'
        : 'Extract any visible/spoken text and summarize the key points cleanly.';

    const interaction = await ai.interactions.create({
      model: AI_MODELS.balanced,
      input: [
        {
          type: kind,
          data,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: (prompt ?? '').trim() || defaultPrompt,
        },
      ],
      store: false,
    });

    logMetric(`/api/ai/analyze-media:${kind}`, 200, startedAt);
    res.json({
      content: (interaction.output_text ?? '').trim(),
      model: AI_MODELS.balanced,
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    logMetric(`/api/ai/analyze-media:${kind}`, info.status, startedAt);
    res.status(info.status).json({ error: info.message });
  }
});

// --- HTTP Server + Live API WebSocket Bridge (/ws/live) ---
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  try {
    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname !== '/ws/live') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } catch {
    socket.destroy();
  }
});

wss.on('connection', async (clientWs: WebSocket, req: http.IncomingMessage) => {
  if (!hasApiKey()) {
    clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on the server.' }));
    clientWs.close();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const mode = url.searchParams.get('mode') || 'transcribe';
  const lang = url.searchParams.get('lang') || 'ar-EG';
  const targetLang = url.searchParams.get('target') || 'en';

  let closed = false;
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

  const safeSend = (payload: Record<string, unknown>) => {
    if (!closed && clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  try {
    if (mode === 'translate') {
      // Dedicated speech-to-speech translator pipeline (no tools, no thinkingConfig)
      liveSession = await liveAi.live.connect({
        model: AI_MODELS.liveTranslate,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode: targetLang,
            echoTargetLanguage: false,
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ inputTranscript: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ outputTranscript: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }
            if (content?.interrupted) safeSend({ interrupted: true });
          },
          onerror: (err) => {
            safeSend({ error: err?.message || 'Live translation error' });
          },
          onclose: () => {
            safeSend({ status: 'closed' });
          },
        },
      });
    } else if (mode === 'voice') {
      // Real-time bidirectional voice conversation with gemini-4-live
      liveSession = await liveAi.live.connect({
        model: AI_MODELS.liveVoice,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          systemInstruction:
            'You are Notsy, a warm, concise voice notebook companion. Help the user brainstorm, capture notes, explain ideas, and speak naturally in Egyptian Arabic or English matching what they speak.',
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              safeSend({ inputTranscript: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              safeSend({ outputTranscript: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }
            if (content?.interrupted) safeSend({ interrupted: true });
          },
          onerror: (err) => {
            safeSend({ error: err?.message || 'Live voice error' });
          },
          onclose: () => {
            safeSend({ status: 'closed' });
          },
        },
      });
    } else {
      // Live speech-to-text transcription with gemini-3.5-transcribe-live
      const languageCodes = lang && lang !== 'device' ? [lang] : [];
      liveSession = await liveAi.live.connect({
        model: AI_MODELS.transcribeLive,
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes,
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.interimInputTranscription?.text) {
              safeSend({ interimTranscript: content.interimInputTranscription.text });
            }
            if (content?.inputTranscription?.text) {
              safeSend({ transcript: content.inputTranscription.text });
            }
          },
          onerror: (err) => {
            safeSend({ error: err?.message || 'Live transcription error' });
          },
          onclose: () => {
            safeSend({ status: 'closed' });
          },
        },
      });
    }

    safeSend({ status: 'ready', mode });

    clientWs.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text && mode === 'voice') {
          liveSession.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // Ignore malformed client frames
      }
    });
  } catch (err) {
    const info = formatUpstreamError(err);
    safeSend({ error: info.message });
    clientWs.close();
  }

  clientWs.on('close', () => {
    closed = true;
    try {
      liveSession?.close();
    } catch {
      // Ignore close race
    }
  });
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.info(`[notsy] server listening on http://localhost:${PORT} (ai=${hasApiKey() ? 'ready' : 'offline'})`);
  });
}

startServer().catch((err) => {
  console.error('[notsy] failed to start server:', err);
  process.exit(1);
});
