import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  CheckSquare,
  Download,
  Eraser,
  Eye,
  FileText,
  Highlighter,
  Languages,
  Lightbulb,
  Loader2,
  Lock,
  PenLine,
  Pin,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  Insight,
  LanguageCode,
  Note,
  Notebook,
  NumeralSystem,
  TaskItem,
} from '../types/notsy';
import type { Translations } from '../i18n/translations';
import {
  computeSourceHash,
  detectParagraphDir,
  exportNoteToMarkdown,
  formatMarginDate,
  formatNumerals,
} from '../utils/notebookUtils';
import { getLatestInsight, isInsightStale } from '../utils/storeLogic';
import {
  runNoteAction,
  runSmartSave,
  streamExplainNote,
  synthesizeSpeech,
} from '../services/api';
import { HighlightedText } from './HighlightedText';

interface EditorPaneProps {
  note: Note | null;
  notebook: Notebook | undefined;
  notebooks: Notebook[];
  t: Translations;
  lang: LanguageCode;
  numerals: NumeralSystem;
  aiEnabled: boolean;
  isOnline: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onBackMobile?: () => void;
  onUpdateNote: (id: string, patch: Partial<Note>, recordUndo?: boolean) => void;
  onAddInsight: (noteId: string, insight: Insight) => void;
  onToggleTask: (noteId: string, insightId: string, taskId: string) => void;
  onMoveToTrash: (id: string) => void;
  onRestore: (id: string) => void;
  onDeleteForever: (id: string) => void;
  onToggleNotebookPrivacy: (notebookId: string) => void;
  onNewNote: () => void;
}

export const EditorPane: React.FC<EditorPaneProps> = ({
  note,
  notebook,
  notebooks,
  t,
  lang,
  numerals,
  aiEnabled,
  isOnline,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onBackMobile,
  onUpdateNote,
  onAddInsight,
  onToggleTask,
  onMoveToTrash,
  onRestore,
  onDeleteForever,
  onToggleNotebookPrivacy,
  onNewNote,
}) => {
  const [viewMode, setViewMode] = useState<'edit' | 'highlight'>('highlight');
  const [animateKey, setAnimateKey] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [showTagInput, setShowTagInput] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [confirmDeleteForever, setConfirmDeleteForever] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const prevNoteIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (note?.id !== prevNoteIdRef.current) {
      prevNoteIdRef.current = note?.id ?? null;
      setErrorMsg(null);
      setStreamingText('');
      setConfirmDeleteForever(false);
      // Open empty notes in edit mode, notes with highlights in highlighted view
      if (note && note.content.trim().length === 0) {
        setViewMode('edit');
      } else if (note && note.keySentences.length > 0) {
        setViewMode('highlight');
      } else {
        setViewMode('edit');
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
        setIsSpeaking(false);
      }
    }
  }, [note]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  if (!note) {
    return (
      <main
        className="flex-1 flex flex-col items-center justify-center p-8 text-center"
        style={{ backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
      >
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mb-4 border"
          style={{ borderColor: 'var(--rules)', color: 'var(--pen-blue)' }}
        >
          <PenLine className="w-7 h-7" />
        </div>
        <h2 className="font-notebook-title text-2xl font-bold mb-2">{t.emptyNotesTitle}</h2>
        <p className="text-sm mb-6 max-w-sm" style={{ color: 'var(--muted)' }}>
          {t.tagline}
        </p>
        <button
          type="button"
          onClick={onNewNote}
          className="px-5 py-2.5 rounded-md text-sm font-medium cursor-pointer hover:opacity-90 transition-opacity"
          style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
        >
          {t.emptyNotesAction}
        </button>
      </main>
    );
  }

  const isPrivate = Boolean(notebook?.isPrivate);
  const canUseAi = aiEnabled && !isPrivate && !note.deletedAt;
  const marginDate = formatMarginDate(note.updatedAt, lang, numerals);
  const titleDir = detectParagraphDir(note.title || note.content, lang === 'ar' ? 'rtl' : 'ltr');
  const bodyDir = detectParagraphDir(note.content, lang === 'ar' ? 'rtl' : 'ltr');

  const summaryInsight = getLatestInsight(note, 'summary');
  const tasksInsight = getLatestInsight(note, 'tasks');
  const explainInsight = getLatestInsight(note, 'explain');
  const translateInsight = getLatestInsight(note, 'translate');

  const handleAiGuard = (): boolean => {
    if (!aiEnabled) {
      setErrorMsg(t.aiEnabledDesc);
      return false;
    }
    if (isPrivate) {
      setErrorMsg(t.privateBlockedDesc);
      return false;
    }
    if (!isOnline) {
      setErrorMsg(t.offlineBadge);
      return false;
    }
    if (!note.content.trim()) {
      setErrorMsg(lang === 'ar' ? 'اكتب بعض النص أولاً قبل التحليل.' : 'Write some text first before running AI.');
      return false;
    }
    return true;
  };

  const handleSmartSave = async () => {
    if (!handleAiGuard()) return;
    setErrorMsg(null);
    setBusyAction('smart_save');
    try {
      const result = await runSmartSave(note.content, lang);
      const nextTags = Array.from(new Set([...note.tags, ...result.tags])).slice(0, 5);
      onUpdateNote(
        note.id,
        {
          title: note.title.trim() ? note.title : result.title,
          tags: nextTags,
          keySentences: result.keySentences,
        },
        true
      );
      onAddInsight(note.id, {
        id: `ins-${Date.now()}`,
        noteId: note.id,
        kind: 'smart_save',
        content: result.keySentences.join('\n'),
        model: result.model,
        promptVersion: result.promptVersion,
        sourceHash: computeSourceHash(note.content),
        createdAt: new Date().toISOString(),
        meta: {
          suggestedTitle: result.title,
          suggestedTags: result.tags,
          keySentences: result.keySentences,
        },
      });
      setAnimateKey((k) => k + 1);
      setViewMode('highlight');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Smart save failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAction = async (action: 'summarize' | 'tasks' | 'translate' | 'cleanup') => {
    if (!handleAiGuard()) return;
    setErrorMsg(null);
    setBusyAction(action);
    try {
      const detectedLang = detectParagraphDir(note.content) === 'rtl' ? 'ar' : 'en';
      const targetLang = action === 'translate' ? (detectedLang === 'ar' ? 'en' : 'ar') : undefined;
      const result = await runNoteAction(action, note.content, lang, targetLang);

      if (action === 'cleanup') {
        onUpdateNote(note.id, { content: result.content }, true);
        onAddInsight(note.id, {
          id: `ins-${Date.now()}`,
          noteId: note.id,
          kind: 'cleanup',
          content: result.content,
          model: result.model,
          promptVersion: result.promptVersion,
          sourceHash: computeSourceHash(result.content),
          createdAt: new Date().toISOString(),
        });
      } else {
        onAddInsight(note.id, {
          id: `ins-${Date.now()}`,
          noteId: note.id,
          kind: action === 'summarize' ? 'summary' : action,
          content: result.content,
          model: result.model,
          promptVersion: result.promptVersion,
          sourceHash: computeSourceHash(note.content),
          createdAt: new Date().toISOString(),
          items: result.items as TaskItem[] | undefined,
          meta: result.targetLang ? { targetLang: result.targetLang } : undefined,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExplain = async () => {
    if (!handleAiGuard()) return;
    setErrorMsg(null);
    setBusyAction('explain');
    setStreamingText('');
    let accumulated = '';
    let metaModel = 'gemini-helium';
    let metaPrompt = 'explain-v1.0.0';

    try {
      await streamExplainNote(note.content, lang, {
        onMeta: (m) => {
          metaModel = m.model;
          metaPrompt = m.promptVersion;
        },
        onDelta: (chunk) => {
          accumulated += chunk;
          setStreamingText(accumulated);
        },
      });
      if (accumulated.trim()) {
        onAddInsight(note.id, {
          id: `ins-${Date.now()}`,
          noteId: note.id,
          kind: 'explain',
          content: accumulated.trim(),
          model: metaModel,
          promptVersion: metaPrompt,
          sourceHash: computeSourceHash(note.content),
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Explain failed.');
    } finally {
      setStreamingText('');
      setBusyAction(null);
    }
  };

  const handleReadAloud = async () => {
    if (isSpeaking && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setIsSpeaking(false);
      return;
    }
    if (!handleAiGuard()) return;
    setBusyAction('tts');
    setErrorMsg(null);
    try {
      const sample = note.content.slice(0, 3500);
      const { audioBase64, mimeType } = await synthesizeSpeech(
        sample,
        'Kore',
        detectParagraphDir(sample) === 'rtl' ? 'ar-EG' : 'en-US'
      );
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      audioRef.current = audio;
      setIsSpeaking(true);
      audio.onended = () => {
        setIsSpeaking(false);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setIsSpeaking(false);
        audioRef.current = null;
      };
      await audio.play();
    } catch (err) {
      setIsSpeaking(false);
      setErrorMsg(err instanceof Error ? err.message : 'Could not read note aloud.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleMarkdownCheckbox = (lineIdx: number) => {
    const lines = note.content.split('\n');
    const line = lines[lineIdx];
    if (!line) return;
    if (/^[-*]\s+\[ \]/.test(line)) {
      lines[lineIdx] = line.replace(/\[ \]/, '[x]');
    } else if (/^[-*]\s+\[[xX]\]/.test(line)) {
      lines[lineIdx] = line.replace(/\[[xX]\]/, '[ ]');
    }
    onUpdateNote(note.id, { content: lines.join('\n') }, true);
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tagDraft.trim().replace(/^#/, '');
    if (!cleaned) return;
    if (!note.tags.includes(cleaned)) {
      onUpdateNote(note.id, { tags: [...note.tags, cleaned] }, true);
    }
    setTagDraft('');
    setShowTagInput(false);
  };

  const handleExportMd = () => {
    const md = exportNoteToMarkdown(note, notebook?.name);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(note.title || 'notsy-note').replace(/[^\w\u0600-\u06FF-]+/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const wordCount = note.content.trim() ? note.content.trim().split(/\s+/).length : 0;

  return (
    <main
      className="flex-1 flex flex-col min-w-0 h-full overflow-hidden print-full"
      style={{ backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
    >
      {/* Editor Toolbar */}
      <div
        className="no-print flex items-center justify-between gap-2 px-4 py-2.5 border-b shrink-0 flex-wrap"
        style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {onBackMobile && (
            <button
              type="button"
              onClick={onBackMobile}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-md cursor-pointer"
              style={{ color: 'var(--ink)' }}
              aria-label={lang === 'ar' ? 'رجوع' : 'Back'}
            >
              <ArrowLeft className={`w-5 h-5 ${lang === 'ar' ? 'rotate-180' : ''}`} />
            </button>
          )}

          {/* Notebook selector */}
          <select
            value={note.notebookId}
            onChange={(e) => onUpdateNote(note.id, { notebookId: e.target.value }, true)}
            aria-label={t.notebooks}
            disabled={Boolean(note.deletedAt)}
            className="text-sm font-medium bg-transparent rounded-md px-2 py-1.5 border cursor-pointer max-w-[160px] truncate"
            style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
          >
            {notebooks.map((nb) => (
              <option key={nb.id} value={nb.id} style={{ backgroundColor: 'var(--paper)', color: 'var(--ink)' }}>
                {nb.isPrivate ? '🔒 ' : ''}
                {nb.name}
              </option>
            ))}
          </select>

          <span className="hidden sm:inline text-xs tabular-nums px-2" style={{ color: 'var(--muted)' }}>
            {formatNumerals(wordCount, numerals)} {lang === 'ar' ? 'كلمة' : 'words'} · {t.savedLocally}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Edit / Highlight view switch */}
          {!note.deletedAt && (
            <div
              className="flex items-center p-0.5 rounded-md border me-1"
              style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
            >
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: viewMode === 'edit' ? 'var(--paper)' : 'transparent',
                  color: viewMode === 'edit' ? 'var(--ink)' : 'var(--muted)',
                }}
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>{t.editMode}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('highlight');
                  setAnimateKey((k) => k + 1);
                }}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: viewMode === 'highlight' ? 'var(--paper)' : 'transparent',
                  color: viewMode === 'highlight' ? 'var(--ink)' : 'var(--muted)',
                }}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{t.highlightMode}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label={t.undo}
            title={t.undo}
            className="p-2 rounded-md cursor-pointer disabled:opacity-30 hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--muted)' }}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label={t.redo}
            title={t.redo}
            className="p-2 rounded-md cursor-pointer disabled:opacity-30 hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--muted)' }}
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleExportMd}
            aria-label={t.exportMd}
            title={t.exportMd}
            className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--muted)' }}
          >
            <Download className="w-4 h-4" />
          </button>

          {!note.deletedAt ? (
            <>
              <button
                type="button"
                onClick={() => onUpdateNote(note.id, { isPinned: !note.isPinned }, true)}
                aria-label={note.isPinned ? t.unpinNote : t.pinNote}
                title={note.isPinned ? t.unpinNote : t.pinNote}
                className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: note.isPinned ? 'var(--pen-blue)' : 'var(--muted)' }}
              >
                <Pin className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateNote(note.id, { isArchived: !note.isArchived }, true)}
                aria-label={note.isArchived ? t.unarchiveNote : t.archiveNote}
                title={note.isArchived ? t.unarchiveNote : t.archiveNote}
                className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: note.isArchived ? 'var(--pen-blue)' : 'var(--muted)' }}
              >
                <Archive className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onMoveToTrash(note.id)}
                aria-label={t.moveToTrash}
                title={t.moveToTrash}
                className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                style={{ color: 'var(--margin-red)' }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onRestore(note.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.restore}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteForever(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer border"
                style={{ borderColor: 'var(--margin-red)', color: 'var(--margin-red)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.deleteForever}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Confirm Permanent Delete bar */}
      {confirmDeleteForever && (
        <div
          className="no-print flex items-center justify-between gap-3 px-4 py-2.5 border-b text-sm"
          style={{ borderColor: 'var(--margin-red)', backgroundColor: 'rgba(229, 86, 107, 0.08)' }}
        >
          <span>{lang === 'ar' ? 'حذف هذه الملاحظة نهائياً؟' : 'Delete this note permanently?'}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDeleteForever(false)}
              className="px-3 py-1 text-xs rounded border cursor-pointer"
              style={{ borderColor: 'var(--rules)' }}
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={() => onDeleteForever(note.id)}
              className="px-3 py-1 text-xs rounded text-white cursor-pointer"
              style={{ backgroundColor: 'var(--margin-red)' }}
            >
              {t.deleteForever}
            </button>
          </div>
        </div>
      )}

      {/* Privacy indicator & Live AI-sending notice */}
      {isPrivate && !note.deletedAt && (
        <div
          className="no-print flex items-center justify-between gap-3 px-4 py-2.5 border-b text-sm"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 shrink-0" style={{ color: 'var(--margin-red)' }} />
            <span className="truncate" style={{ color: 'var(--ink)' }}>
              <strong>{t.privateBlockedTitle}:</strong> {t.privateBlockedDesc}
            </span>
          </div>
          {notebook && (
            <button
              type="button"
              onClick={() => onToggleNotebookPrivacy(notebook.id)}
              className="text-xs font-medium underline shrink-0 cursor-pointer"
              style={{ color: 'var(--pen-blue)' }}
            >
              {lang === 'ar' ? 'إيقاف الخصوصية' : 'Turn off'}
            </button>
          )}
        </div>
      )}

      {busyAction && (
        <div
          className="no-print flex items-center gap-2 px-4 py-2 border-b text-xs font-medium"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'rgba(255, 224, 77, 0.25)', color: 'var(--ink)' }}
          role="status"
          aria-live="polite"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" style={{ color: 'var(--pen-blue)' }} />
          <span>{t.sendingToAi}…</span>
        </div>
      )}

      {errorMsg && (
        <div
          className="no-print flex items-center justify-between gap-3 px-4 py-2.5 border-b text-sm"
          style={{ borderColor: 'var(--margin-red)', backgroundColor: 'rgba(229, 86, 107, 0.1)', color: 'var(--ink)' }}
          role="alert"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label={t.close}
            className="p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* One-Tap AI Actions Bar */}
      {!note.deletedAt && (
        <div
          className="no-print flex items-center gap-1.5 px-4 py-2 border-b overflow-x-auto notebook-scroll shrink-0"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          <button
            type="button"
            onClick={handleSmartSave}
            disabled={Boolean(busyAction) || !canUseAi}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>{t.smartSave}</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction('summarize')}
            disabled={Boolean(busyAction) || !canUseAi}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 hover:opacity-80"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t.summarize}</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction('tasks')}
            disabled={Boolean(busyAction) || !canUseAi}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 hover:opacity-80"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{t.tasks}</span>
          </button>

          <button
            type="button"
            onClick={handleExplain}
            disabled={Boolean(busyAction) || !canUseAi}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 hover:opacity-80"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>{t.explain}</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction('translate')}
            disabled={Boolean(busyAction) || !canUseAi}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 hover:opacity-80"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>{t.translate}</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction('cleanup')}
            disabled={Boolean(busyAction) || !canUseAi}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 hover:opacity-80"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>{t.cleanup}</span>
          </button>

          <button
            type="button"
            onClick={handleReadAloud}
            disabled={(Boolean(busyAction) && busyAction !== 'tts') || (!isSpeaking && !canUseAi)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 hover:opacity-80"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: isSpeaking ? 'var(--margin-red)' : 'var(--ink)' }}
          >
            {isSpeaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{isSpeaking ? t.stopAudio : t.readAloud}</span>
          </button>
        </div>
      )}

      {/* Main Scrollable Ruled Notebook Page */}
      <div className="flex-1 overflow-y-auto notebook-scroll flex">
        {/* Red Diary Margin Column */}
        <div
          className="w-14 sm:w-16 shrink-0 flex flex-col items-center pt-7 select-none border-e"
          style={{ borderColor: 'var(--margin-line)', color: 'var(--margin-red)' }}
        >
          <span className="font-notebook-title text-2xl sm:text-3xl font-bold tabular-nums leading-none">
            {marginDate.day}
          </span>
          <span className="text-[11px] font-medium mt-1 opacity-90">{marginDate.month}</span>
        </div>

        {/* Paper Body */}
        <div className="flex-1 min-w-0 max-w-4xl px-5 sm:px-8 py-6 pb-24">
          {/* Title */}
          <input
            type="text"
            value={note.title}
            dir={titleDir}
            readOnly={Boolean(note.deletedAt)}
            onChange={(e) => onUpdateNote(note.id, { title: e.target.value }, false)}
            placeholder={t.noteTitlePlaceholder}
            aria-label={t.noteTitlePlaceholder}
            className="w-full bg-transparent border-0 focus:outline-none font-notebook-title text-2xl sm:text-4xl font-bold leading-snug mb-2"
            style={{ color: 'var(--ink)' }}
          />

          {/* Unboxed clean metadata tags row */}
          <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs mb-5" style={{ color: 'var(--muted)' }}>
            {note.tags.length > 0 &&
              note.tags.map((tag, i) => (
                <React.Fragment key={tag}>
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span className="inline-flex items-center gap-1 group">
                    <span>#{tag}</span>
                    {!note.deletedAt && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNote(note.id, { tags: note.tags.filter((x) => x !== tag) }, true)
                        }
                        aria-label={`Remove tag ${tag}`}
                        className="opacity-40 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                </React.Fragment>
              ))}

            {!note.deletedAt &&
              (showTagInput ? (
                <form onSubmit={handleAddTag} className="inline-flex items-center gap-1">
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    placeholder={t.addTag}
                    autoFocus
                    onBlur={() => {
                      if (!tagDraft.trim()) setShowTagInput(false);
                    }}
                    className="text-xs px-2 py-0.5 rounded border bg-transparent focus:outline-none w-28"
                    style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
                  />
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTagInput(true)}
                  className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                  style={{ color: 'var(--pen-blue)' }}
                >
                  <Plus className="w-3 h-3" />
                  <span>{t.addTag}</span>
                </button>
              ))}
          </div>

          {/* Ruled Composer or Highlighted Reader */}
          {viewMode === 'edit' && !note.deletedAt ? (
            <textarea
              value={note.content}
              dir={bodyDir}
              onChange={(e) => onUpdateNote(note.id, { content: e.target.value }, false)}
              placeholder={t.noteBodyPlaceholder}
              aria-label={t.noteBodyPlaceholder}
              className="w-full min-h-[384px] ruled-paper-textarea border-0 focus:outline-none resize-y text-base"
              style={{ color: 'var(--ink)' }}
              rows={14}
            />
          ) : (
            <div
              key={`${note.id}-${animateKey}`}
              className="min-h-[256px] ruled-paper text-base cursor-text"
              onDoubleClick={() => !note.deletedAt && setViewMode('edit')}
            >
              {note.content.trim() ? (
                <HighlightedText
                  text={note.content}
                  keySentences={note.keySentences}
                  animateHighlights={animateKey > 0}
                  defaultDir={bodyDir}
                  onToggleCheckboxLine={note.deletedAt ? undefined : handleToggleMarkdownCheckbox}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setViewMode('edit')}
                  className="leading-8 cursor-text text-start w-full"
                  style={{ color: 'var(--muted)' }}
                >
                  {t.noteBodyPlaceholder}
                </button>
              )}
            </div>
          )}

          {/* Key Points List (underneath highlighted note) */}
          {note.keySentences.length > 0 && (
            <section className="mt-8 pt-5 border-t" style={{ borderColor: 'var(--rules)' }}>
              <div className="flex items-center gap-2 mb-3">
                <Highlighter className="w-4 h-4" style={{ color: 'var(--pen-blue)' }} />
                <h3 className="font-notebook-title text-lg font-bold">{t.keyPoints}</h3>
              </div>
              <ul className="space-y-2.5 text-sm leading-7">
                {note.keySentences.map((kp, i) => (
                  <li
                    key={i}
                    dir={detectParagraphDir(kp, bodyDir)}
                    className="flex items-start gap-2.5"
                  >
                    <span
                      className="mt-2.5 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: 'var(--pen-blue)' }}
                      aria-hidden="true"
                    />
                    <span className="marker-highlight">{kp}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Streaming Explain output */}
          {streamingText && (
            <section className="mt-6 pt-5 border-t" style={{ borderColor: 'var(--rules)' }}>
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 animate-pulse" style={{ color: 'var(--pen-blue)' }} />
                <h3 className="font-notebook-title text-lg font-bold">{t.explain}</h3>
              </div>
              <div
                dir={detectParagraphDir(streamingText, bodyDir)}
                className="text-sm leading-7 whitespace-pre-wrap p-4 rounded-md border"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
              >
                {streamingText}
              </div>
            </section>
          )}

          {/* Stored Separate AI Insights */}
          {(summaryInsight || tasksInsight || explainInsight || translateInsight) && (
            <section className="mt-8 pt-5 border-t space-y-5" style={{ borderColor: 'var(--rules)' }}>
              <h3 className="text-xs font-semibold tracking-wide" style={{ color: 'var(--muted)' }}>
                {t.insights}
              </h3>

              {/* Summary */}
              {summaryInsight && (
                <div
                  className="p-4 rounded-md border"
                  style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <FileText className="w-4 h-4" style={{ color: 'var(--pen-blue)' }} />
                      <span>{t.summarize}</span>
                    </div>
                    {isInsightStale(summaryInsight, note.content) && canUseAi && (
                      <button
                        type="button"
                        onClick={() => handleAction('summarize')}
                        className="flex items-center gap-1 text-xs underline cursor-pointer"
                        style={{ color: 'var(--margin-red)' }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t.regenerate}</span>
                      </button>
                    )}
                  </div>
                  <div
                    dir={detectParagraphDir(summaryInsight.content, bodyDir)}
                    className="text-sm leading-7 whitespace-pre-wrap"
                  >
                    {summaryInsight.content}
                  </div>
                </div>
              )}

              {/* Tasks */}
              {tasksInsight && tasksInsight.items && tasksInsight.items.length > 0 && (
                <div
                  className="p-4 rounded-md border"
                  style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <CheckSquare className="w-4 h-4" style={{ color: 'var(--pen-blue)' }} />
                      <span>{t.tasks}</span>
                    </div>
                    {isInsightStale(tasksInsight, note.content) && canUseAi && (
                      <button
                        type="button"
                        onClick={() => handleAction('tasks')}
                        className="flex items-center gap-1 text-xs underline cursor-pointer"
                        style={{ color: 'var(--margin-red)' }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t.regenerate}</span>
                      </button>
                    )}
                  </div>
                  <ul className="space-y-2">
                    {tasksInsight.items.map((task) => (
                      <li key={task.id}>
                        <label
                          dir={detectParagraphDir(task.text, bodyDir)}
                          className="flex items-start gap-2.5 text-sm leading-6 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={task.done}
                            onChange={() => onToggleTask(note.id, tasksInsight.id, task.id)}
                            className="mt-1 h-4 w-4 rounded accent-[#2F3FE4] cursor-pointer shrink-0"
                          />
                          <span className={task.done ? 'line-through opacity-55' : ''}>
                            {task.text}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Explain / Solve */}
              {explainInsight && !streamingText && (
                <div
                  className="p-4 rounded-md border"
                  style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Lightbulb className="w-4 h-4" style={{ color: 'var(--pen-blue)' }} />
                      <span>{t.explain}</span>
                    </div>
                    {isInsightStale(explainInsight, note.content) && canUseAi && (
                      <button
                        type="button"
                        onClick={handleExplain}
                        className="flex items-center gap-1 text-xs underline cursor-pointer"
                        style={{ color: 'var(--margin-red)' }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t.regenerate}</span>
                      </button>
                    )}
                  </div>
                  <div
                    dir={detectParagraphDir(explainInsight.content, bodyDir)}
                    className="text-sm leading-7 whitespace-pre-wrap"
                  >
                    {explainInsight.content}
                  </div>
                </div>
              )}

              {/* Translation */}
              {translateInsight && (
                <div
                  className="p-4 rounded-md border"
                  style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Languages className="w-4 h-4" style={{ color: 'var(--pen-blue)' }} />
                      <span>
                        {t.translate} ({translateInsight.meta?.targetLang === 'ar' ? 'العربية' : 'English'})
                      </span>
                    </div>
                    {isInsightStale(translateInsight, note.content) && canUseAi && (
                      <button
                        type="button"
                        onClick={() => handleAction('translate')}
                        className="flex items-center gap-1 text-xs underline cursor-pointer"
                        style={{ color: 'var(--margin-red)' }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t.regenerate}</span>
                      </button>
                    )}
                  </div>
                  <div
                    dir={translateInsight.meta?.targetLang === 'ar' ? 'rtl' : 'ltr'}
                    className="text-sm leading-7 whitespace-pre-wrap"
                  >
                    {translateInsight.content}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
};
