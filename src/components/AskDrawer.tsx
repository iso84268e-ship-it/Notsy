import React, { useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Send,
  X,
} from 'lucide-react';
import type { ChatMessage, LanguageCode, Note, Notebook } from '../types/notsy';
import type { Translations } from '../i18n/translations';
import { detectParagraphDir } from '../utils/notebookUtils';
import { normalizeText } from '../utils/quoteMatcher';
import { askAssistant } from '../services/api';

interface AskDrawerProps {
  open: boolean;
  t: Translations;
  lang: LanguageCode;
  notes: Note[];
  notebooks: Notebook[];
  aiEnabled: boolean;
  onJumpToNote: (noteId: string) => void;
  onClose: () => void;
}

export const AskDrawer: React.FC<AskDrawerProps> = ({
  open,
  t,
  lang,
  notes,
  notebooks,
  aiEnabled,
  onJumpToNote,
  onClose,
}) => {
  const [mode, setMode] = useState<'notebook' | 'search' | 'maps'>('notebook');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const privateIds = new Set(notebooks.filter((nb) => nb.isPrivate).map((nb) => nb.id));
  const searchableNotes = notes.filter((n) => !n.deletedAt && !privateIds.has(n.notebookId));

  const findRelevantNotes = (query: string) => {
    const tokens = normalizeText(query).split(' ').filter((tok) => tok.length >= 2);
    const scored = searchableNotes.map((n) => {
      const hay = normalizeText(`${n.title} ${n.content} ${n.tags.join(' ')}`);
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      return { note: n, score };
    });
    const matched = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
    const picked = matched.length > 0 ? matched.slice(0, 6) : scored.slice(0, 5);
    return picked.map((p) => p.note);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || loading) return;
    if (!aiEnabled) {
      setErrorMsg(t.aiEnabledDesc);
      return;
    }

    setErrorMsg(null);
    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      mode,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);

    try {
      let location: { latitude: number; longitude: number } | undefined;
      if (mode === 'maps' && 'geolocation' in navigator) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 })
          );
          location = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        } catch {
          // Optional geolocation fallback
        }
      }

      const relevant = mode === 'notebook' ? findRelevantNotes(q) : [];
      const res = await askAssistant({
        question: q,
        mode,
        uiLanguage: lang,
        history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
        notes: relevant.map((n) => ({
          id: n.id,
          title: n.title || 'Untitled',
          content: n.content.slice(0, 2500),
        })),
        location,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.text,
        mode,
        createdAt: new Date().toISOString(),
        sources: res.sources,
        places: res.places,
        model: res.model,
        noteRefs:
          mode === 'notebook'
            ? relevant.map((n) => ({
                noteId: n.id,
                title: n.title || (lang === 'ar' ? 'بدون عنوان' : 'Untitled'),
                snippet: n.content.slice(0, 80),
              }))
            : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-label={t.askNotebook}
    >
      <div
        className="w-full max-w-md h-full border-s flex flex-col"
        style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
      >
        <div
          className="flex items-center justify-between px-4 py-3.5 border-b"
          style={{ borderColor: 'var(--rules)' }}
        >
          <h2 className="font-notebook-title text-xl font-bold">{t.askNotebook}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div
          className="grid grid-cols-3 gap-1 p-2 border-b"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          {(
            [
              { id: 'notebook', label: t.modeNotebook, icon: BookOpen },
              { id: 'search', label: t.modeSearch, icon: Globe },
              { id: 'maps', label: t.modeMaps, icon: MapPin },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: mode === id ? 'var(--paper)' : 'transparent',
                color: mode === id ? 'var(--pen-blue)' : 'var(--muted)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Thread */}
        <div className="flex-1 overflow-y-auto notebook-scroll p-4 space-y-4">
          {messages.length === 0 && (
            <div className="text-sm leading-7 py-8 text-center" style={{ color: 'var(--muted)' }}>
              {mode === 'notebook'
                ? lang === 'ar'
                  ? 'اسأل أي سؤال عن ملاحظاتك غير الخاصة، وهيرد عليك نوتسي مع روابط للصفحات.'
                  : 'Ask anything about your non-private notes and jump straight to source pages.'
                : mode === 'search'
                  ? lang === 'ar'
                    ? 'ابحث في الويب مباشرةً بمصادر موثّقة وأضف الإجابة لكشكولك.'
                    : 'Search the live web with cited source links.'
                  : lang === 'ar'
                    ? 'اسأل عن أماكن أو مقاهي أو معالم قريبة بروابط خرائط Google.'
                    : 'Ask about places, cafes, or directions with Google Maps links.'}
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                dir={detectParagraphDir(msg.text, lang === 'ar' ? 'rtl' : 'ltr')}
                className="max-w-[92%] px-3.5 py-2.5 rounded-lg text-sm leading-7 whitespace-pre-wrap border"
                style={{
                  borderColor: 'var(--rules)',
                  backgroundColor: msg.role === 'user' ? 'var(--pen-blue)' : 'var(--paper-alt)',
                  color: msg.role === 'user' ? 'var(--cta-text)' : 'var(--ink)',
                }}
              >
                {msg.text}
              </div>

              {/* Local Source Notes */}
              {msg.noteRefs && msg.noteRefs.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--muted)' }}>
                  <span className="font-medium">{t.sourceNotesLabel}:</span>
                  {msg.noteRefs.map((ref) => (
                    <button
                      key={ref.noteId}
                      type="button"
                      onClick={() => {
                        onJumpToNote(ref.noteId);
                        onClose();
                      }}
                      className="underline cursor-pointer hover:opacity-80"
                      style={{ color: 'var(--pen-blue)' }}
                    >
                      {ref.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Search Grounding Citations */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="mt-2 space-y-1 text-xs w-full">
                  <div className="font-medium" style={{ color: 'var(--muted)' }}>
                    {t.sourcesLabel}:
                  </div>
                  {msg.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 underline truncate"
                      style={{ color: 'var(--pen-blue)' }}
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title || src.url}</span>
                    </a>
                  ))}
                </div>
              )}

              {/* Google Maps Place Links */}
              {msg.places && msg.places.length > 0 && (
                <div className="mt-2 space-y-1.5 text-xs w-full">
                  <div className="font-medium" style={{ color: 'var(--muted)' }}>
                    {t.placesLabel}:
                  </div>
                  {msg.places.map((pl, i) => (
                    <a
                      key={i}
                      href={pl.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 underline"
                      style={{ color: 'var(--pen-blue)' }}
                    >
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{pl.name || pl.url}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--pen-blue)' }} />
              <span>{t.sendingToAi}…</span>
            </div>
          )}

          {errorMsg && (
            <div
              className="p-3 rounded border text-xs"
              style={{ borderColor: 'var(--margin-red)', backgroundColor: 'rgba(229,86,107,0.08)' }}
              role="alert"
            >
              {errorMsg}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 p-3 border-t"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.askPlaceholder}
            aria-label={t.askPlaceholder}
            className="flex-1 px-3 py-2 text-sm rounded-md border bg-transparent focus:outline-none"
            style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label={t.send}
            className="p-2.5 rounded-md cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
