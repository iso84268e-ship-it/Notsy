import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  ClipboardPaste,
  FileImage,
  Globe,
  Lock,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  PenLine,
  Pin,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  Unlock,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  Insight,
  Note,
  Notebook,
  SidebarFilter,
  WorkspaceBackup,
} from './types/notsy';
import { createSeedData, DEFAULT_SETTINGS } from './data/seedData';
import { getTranslations } from './i18n/translations';
import {
  computeSourceHash,
  daysLeftInTrash,
  exportWorkspaceToMarkdown,
  formatMarginDate,
  formatNumerals,
  isExpiredFromTrash,
  parseKeepTakeoutJson,
} from './utils/notebookUtils';
import {
  collectTagCounts,
  filterAndSortNotes,
  pushHistory,
} from './utils/storeLogic';
import { runSmartSave } from './services/api';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { NotsyLogo } from './components/NotsyLogo';
import { Onboarding } from './components/Onboarding';
import { EditorPane } from './components/EditorPane';
import { VoiceStudioModal } from './components/VoiceStudioModal';
import { AskDrawer } from './components/AskDrawer';
import { MediaModal } from './components/MediaModal';
import { PasteModal } from './components/PasteModal';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_KEY = 'notsy.workspace.v1';

interface StoredState {
  notebooks: Notebook[];
  notes: Note[];
  settings: AppSettings;
}

function loadInitialState(): StoredState {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredState;
      if (Array.isArray(parsed.notebooks) && Array.isArray(parsed.notes) && parsed.settings) {
        const cleanedNotes = parsed.notes.filter((n) => !isExpiredFromTrash(n.deletedAt, 30));
        return {
          notebooks: parsed.notebooks,
          notes: cleanedNotes,
          settings: {
            ...DEFAULT_SETTINGS,
            ...parsed.settings,
            onboardingDone: autostart ? true : Boolean(parsed.settings.onboardingDone),
          },
        };
      }
    }
  } catch {
    // Fallback to seed data
  }

  const seed = createSeedData();
  return {
    notebooks: seed.notebooks,
    notes: seed.notes,
    settings: {
      ...DEFAULT_SETTINGS,
      onboardingDone: autostart,
    },
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const [notebooks, setNotebooks] = useState<Notebook[]>(initial.notebooks);
  const [notes, setNotes] = useState<Note[]>(initial.notes);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);

  const [filter, setFilter] = useState<SidebarFilter>({ type: 'all' });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    initial.notes[0]?.id ?? null
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileShowEditor, setMobileShowEditor] = useState(false);

  // Undo/redo stacks keyed per active note
  const [undoMap, setUndoMap] = useState<Record<string, Note[]>>({});
  const [redoMap, setRedoMap] = useState<Record<string, Note[]>>({});

  // Modals / Drawers
  const [showVoice, setShowVoice] = useState(false);
  const [showAsk, setShowAsk] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showNewNotebook, setShowNewNotebook] = useState(false);
  const [newNotebookName, setNewNotebookName] = useState('');
  const [newNotebookPrivate, setNewNotebookPrivate] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const isOnline = useOnlineStatus();
  const t = getTranslations(settings.language);

  // Sync HTML lang/dir and dark mode class
  useEffect(() => {
    const html = document.documentElement;
    html.lang = settings.language;
    html.dir = settings.language === 'ar' ? 'rtl' : 'ltr';

    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark =
      settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
    html.classList.toggle('dark', isDark);
  }, [settings.language, settings.theme]);

  // Persist locally on every change (offline-first)
  useEffect(() => {
    try {
      const payload: StoredState = { notebooks, notes, settings };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [notebooks, notes, settings]);

  // Handle PWA shortcut query params (?action=write|speak|paste)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'write') handleCreateNote();
    else if (action === 'speak') setShowVoice(true);
    else if (action === 'paste') setShowPaste(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (key === 'n') {
        e.preventDefault();
        handleCreateNote();
      } else if (key === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebooks, filter]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const visibleNotes = useMemo(
    () => filterAndSortNotes(notes, filter, searchQuery),
    [notes, filter, searchQuery]
  );

  const tagCounts = useMemo(() => collectTagCounts(notes), [notes]);
  const selectedNote = notes.find((n) => n.id === selectedNoteId) ?? null;
  const activeNotebook = selectedNote
    ? notebooks.find((nb) => nb.id === selectedNote.notebookId)
    : undefined;

  const trashCount = notes.filter((n) => Boolean(n.deletedAt)).length;
  const archiveCount = notes.filter((n) => !n.deletedAt && n.isArchived).length;
  const pinnedCount = notes.filter((n) => !n.deletedAt && !n.isArchived && n.isPinned).length;
  const allCount = notes.filter((n) => !n.deletedAt && !n.isArchived).length;

  const getTargetNotebookId = () => {
    if (filter.type === 'notebook') return filter.notebookId;
    return notebooks[0]?.id ?? 'nb-daily';
  };

  const handleCreateNote = (content = '', title = '', origin: Note['origin'] = 'local') => {
    const now = new Date().toISOString();
    const note: Note = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      notebookId: getTargetNotebookId(),
      title,
      content,
      tags: [],
      isPinned: false,
      isArchived: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      revision: 1,
      keySentences: [],
      insights: [],
      origin,
    };
    setNotes((prev) => [note, ...prev]);
    setSelectedNoteId(note.id);
    if (filter.type === 'trash' || filter.type === 'archive') {
      setFilter({ type: 'all' });
    }
    setMobileShowEditor(true);
    return note;
  };

  const handlePasteUnderstand = async (text: string) => {
    const created = handleCreateNote(text, '', 'paste');
    const nb = notebooks.find((n) => n.id === created.notebookId);
    if (!settings.aiEnabled || nb?.isPrivate || !isOnline) return;

    try {
      const res = await runSmartSave(text, settings.language);
      setNotes((prev) =>
        prev.map((n) =>
          n.id === created.id
            ? {
                ...n,
                title: res.title,
                tags: res.tags,
                keySentences: res.keySentences,
                insights: [
                  {
                    id: `ins-${Date.now()}`,
                    noteId: n.id,
                    kind: 'smart_save',
                    content: res.keySentences.join('\n'),
                    model: res.model,
                    promptVersion: res.promptVersion,
                    sourceHash: computeSourceHash(text),
                    createdAt: new Date().toISOString(),
                    meta: {
                      suggestedTitle: res.title,
                      suggestedTags: res.tags,
                      keySentences: res.keySentences,
                    },
                  },
                ],
                updatedAt: new Date().toISOString(),
              }
            : n
        )
      );
      showToast(settings.language === 'ar' ? 'تم التنظيم وتمييز النقاط المهمة' : 'Note organized with highlights');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Saved locally (AI unavailable).');
    }
  };

  const handleUpdateNote = (id: string, patch: Partial<Note>, recordUndo = false) => {
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n;
        if (recordUndo) {
          setUndoMap((m) => ({ ...m, [id]: pushHistory(m[id] ?? [], n) }));
          setRedoMap((m) => ({ ...m, [id]: [] }));
        }
        return {
          ...n,
          ...patch,
          revision: n.revision + 1,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const handleUndo = () => {
    if (!selectedNote) return;
    const stack = undoMap[selectedNote.id] ?? [];
    if (stack.length === 0) return;
    const prevSnapshot = stack[stack.length - 1];
    setUndoMap((m) => ({ ...m, [selectedNote.id]: stack.slice(0, -1) }));
    setRedoMap((m) => ({
      ...m,
      [selectedNote.id]: pushHistory(m[selectedNote.id] ?? [], selectedNote),
    }));
    setNotes((prev) => prev.map((n) => (n.id === selectedNote.id ? prevSnapshot : n)));
  };

  const handleRedo = () => {
    if (!selectedNote) return;
    const stack = redoMap[selectedNote.id] ?? [];
    if (stack.length === 0) return;
    const nextSnapshot = stack[stack.length - 1];
    setRedoMap((m) => ({ ...m, [selectedNote.id]: stack.slice(0, -1) }));
    setUndoMap((m) => ({
      ...m,
      [selectedNote.id]: pushHistory(m[selectedNote.id] ?? [], selectedNote),
    }));
    setNotes((prev) => prev.map((n) => (n.id === selectedNote.id ? nextSnapshot : n)));
  };

  const handleAddInsight = (noteId: string, insight: Insight) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? {
              ...n,
              insights: [...n.insights.filter((i) => i.kind !== insight.kind), insight],
              updatedAt: new Date().toISOString(),
            }
          : n
      )
    );
  };

  const handleToggleTask = (noteId: string, insightId: string, taskId: string) => {
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id !== noteId) return n;
        return {
          ...n,
          insights: n.insights.map((ins) => {
            if (ins.id !== insightId || !ins.items) return ins;
            return {
              ...ins,
              items: ins.items.map((item) =>
                item.id === taskId ? { ...item, done: !item.done } : item
              ),
            };
          }),
          updatedAt: new Date().toISOString(),
        };
      })
    );
  };

  const handleMoveToTrash = (id: string) => {
    const now = new Date().toISOString();
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, deletedAt: now, isPinned: false } : n))
    );
    showToast(settings.language === 'ar' ? 'نُقلت إلى سلة المهملات (30 يوماً للاسترجاع)' : 'Moved to trash (30-day restore)');
  };

  const handleRestore = (id: string) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, deletedAt: null } : n)));
  };

  const handleDeleteForever = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (selectedNoteId === id) setSelectedNoteId(null);
  };

  const handleCreateNotebook = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newNotebookName.trim();
    if (!name) return;
    const now = new Date().toISOString();
    const colors: Notebook['color'][] = ['blue', 'amber', 'rose', 'teal', 'slate'];
    const nb: Notebook = {
      id: `nb-${Date.now()}`,
      name,
      isPrivate: newNotebookPrivate,
      color: colors[notebooks.length % colors.length],
      createdAt: now,
      updatedAt: now,
    };
    setNotebooks((prev) => [...prev, nb]);
    setFilter({ type: 'notebook', notebookId: nb.id });
    setNewNotebookName('');
    setNewNotebookPrivate(false);
    setShowNewNotebook(false);
  };

  const handleToggleNotebookPrivacy = (notebookId: string) => {
    setNotebooks((prev) =>
      prev.map((nb) => (nb.id === notebookId ? { ...nb, isPrivate: !nb.isPrivate } : nb))
    );
  };

  const handleExportMdAll = () => {
    const md = exportWorkspaceToMarkdown(notebooks, notes);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notsy-notes-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJsonBackup = () => {
    const backup: WorkspaceBackup = {
      app: 'Notsy',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      notebooks,
      notes,
      settings,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `notsy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (rawJson: string): { ok: boolean; message: string } => {
    const parsed = JSON.parse(rawJson) as Partial<WorkspaceBackup>;
    if (!Array.isArray(parsed.notebooks) || !Array.isArray(parsed.notes)) {
      return { ok: false, message: 'Invalid Notsy backup format.' };
    }
    setNotebooks(parsed.notebooks);
    setNotes(parsed.notes);
    if (parsed.settings) setSettings((s) => ({ ...s, ...parsed.settings }));
    setSelectedNoteId(parsed.notes[0]?.id ?? null);
    return {
      ok: true,
      message: `Restored ${parsed.notes.length} note(s) and ${parsed.notebooks.length} notebook(s).`,
    };
  };

  const handleImportKeep = (rawJson: string): { ok: boolean; message: string } => {
    const imported = parseKeepTakeoutJson(rawJson, getTargetNotebookId());
    if (imported.length === 0) {
      return { ok: false, message: 'No Google Keep notes found in this JSON file.' };
    }
    setNotes((prev) => [...imported, ...prev]);
    setSelectedNoteId(imported[0].id);
    return { ok: true, message: `Imported ${imported.length} note(s) from Google Keep.` };
  };

  const handleDeleteAll = () => {
    const seed = createSeedData();
    const blankNotebook: Notebook = {
      id: `nb-${Date.now()}`,
      name: settings.language === 'ar' ? 'دفتر جديد' : 'My Notebook',
      isPrivate: false,
      color: 'blue',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setNotebooks([blankNotebook]);
    setNotes([]);
    setSelectedNoteId(null);
    setSettings({ ...DEFAULT_SETTINGS, language: settings.language, theme: settings.theme, onboardingDone: true });
    localStorage.removeItem(STORAGE_KEY);
    showToast(settings.language === 'ar' ? 'تم حذف كل البيانات محلياً' : 'All local data deleted');
    void seed;
  };

  if (!settings.onboardingDone) {
    return (
      <Onboarding
        t={t}
        lang={settings.language}
        onToggleLang={() =>
          setSettings((s) => ({ ...s, language: s.language === 'ar' ? 'en' : 'ar' }))
        }
        onFinish={() => setSettings((s) => ({ ...s, onboardingDone: true }))}
      />
    );
  }

  const toggleTheme = () => {
    const htmlIsDark = document.documentElement.classList.contains('dark');
    setSettings((s) => ({ ...s, theme: htmlIsDark ? 'light' : 'dark' }));
  };

  const sidebarBtnStyle = (active: boolean) => ({
    backgroundColor: active ? 'var(--surface-active)' : 'transparent',
    color: active ? 'var(--pen-blue)' : 'var(--ink)',
  });

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
    >
      {/* Top Bar */}
      <header
        className="no-print h-14 px-3 sm:px-4 border-b flex items-center justify-between gap-4 shrink-0"
        style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle sidebar"
            className="hidden lg:flex p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--muted)' }}
          >
            <Menu className="w-5 h-5" />
          </button>
          <NotsyLogo size={26} />
          <span className="font-notebook-title text-xl font-bold leading-none whitespace-nowrap shrink-0">
            {t.appName}
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAsk(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-md text-xs font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
            style={{ color: 'var(--ink)' }}
            aria-label={t.askNotebook}
          >
            <MessageSquare className="w-4 h-4" style={{ color: 'var(--pen-blue)' }} />
            <span className="hidden sm:inline">{t.askNotebook}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMedia(true)}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-md text-xs font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
            style={{ color: 'var(--ink)' }}
            aria-label={t.mediaAnalyzer}
            title={t.mediaAnalyzer}
          >
            <FileImage className="w-4 h-4" style={{ color: 'var(--muted)' }} />
            <span className="hidden md:inline">{t.mediaAnalyzer}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setSettings((s) => ({ ...s, language: s.language === 'ar' ? 'en' : 'ar' }))
            }
            aria-label={settings.language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            className="flex items-center gap-1 px-2 py-2 rounded-md text-xs font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
            style={{ color: 'var(--muted)' }}
          >
            <Globe className="w-4 h-4" />
            <span>{settings.language === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--muted)' }}
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label={t.settings}
            className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            style={{ color: 'var(--muted)' }}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Three-Pane Desktop / Single-Column Mobile Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Pane 1: Notebooks Sidebar (Desktop) */}
        {sidebarOpen && (
          <aside
            className="no-print hidden lg:flex flex-col w-60 shrink-0 border-e overflow-y-auto notebook-scroll p-3"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
          >
            <nav className="space-y-0.5 text-sm">
              <button
                type="button"
                onClick={() => setFilter({ type: 'all' })}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md cursor-pointer font-medium"
                style={sidebarBtnStyle(filter.type === 'all')}
              >
                <span className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4" />
                  <span>{t.allNotes}</span>
                </span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  {formatNumerals(allCount, settings.numerals)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFilter({ type: 'pinned' })}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md cursor-pointer font-medium"
                style={sidebarBtnStyle(filter.type === 'pinned')}
              >
                <span className="flex items-center gap-2.5">
                  <Pin className="w-4 h-4" />
                  <span>{t.pinned}</span>
                </span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  {formatNumerals(pinnedCount, settings.numerals)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFilter({ type: 'archive' })}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md cursor-pointer font-medium"
                style={sidebarBtnStyle(filter.type === 'archive')}
              >
                <span className="flex items-center gap-2.5">
                  <Archive className="w-4 h-4" />
                  <span>{t.archive}</span>
                </span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  {formatNumerals(archiveCount, settings.numerals)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFilter({ type: 'trash' })}
                className="w-full flex items-center justify-between px-3 py-2 rounded-md cursor-pointer font-medium"
                style={sidebarBtnStyle(filter.type === 'trash')}
              >
                <span className="flex items-center gap-2.5">
                  <Trash2 className="w-4 h-4" />
                  <span>{t.trash}</span>
                </span>
                <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                  {formatNumerals(trashCount, settings.numerals)}
                </span>
              </button>
            </nav>

            {/* Notebooks List */}
            <div className="mt-6 pt-4 border-t" style={{ borderColor: 'var(--rules)' }}>
              <div className="flex items-center justify-between px-3 mb-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                  {t.notebooks}
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewNotebook((v) => !v)}
                  aria-label={t.newNotebook}
                  className="p-1 rounded cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                  style={{ color: 'var(--pen-blue)' }}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {showNewNotebook && (
                <form onSubmit={handleCreateNotebook} className="px-2 mb-3 space-y-2">
                  <input
                    type="text"
                    value={newNotebookName}
                    onChange={(e) => setNewNotebookName(e.target.value)}
                    placeholder={t.notebookNamePlaceholder}
                    autoFocus
                    className="w-full px-2.5 py-1.5 text-xs rounded border bg-transparent focus:outline-none"
                    style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
                  />
                  <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--muted)' }}>
                    <input
                      type="checkbox"
                      checked={newNotebookPrivate}
                      onChange={(e) => setNewNotebookPrivate(e.target.checked)}
                      className="accent-[#2F3FE4]"
                    />
                    <span>{t.privateNotebook}</span>
                  </label>
                  <div className="flex gap-1.5">
                    <button
                      type="submit"
                      className="flex-1 py-1.5 text-xs font-medium rounded text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--pen-blue)' }}
                    >
                      {t.create}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewNotebook(false)}
                      className="px-2.5 py-1.5 text-xs rounded border cursor-pointer"
                      style={{ borderColor: 'var(--rules)' }}
                    >
                      {t.cancel}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-0.5 text-sm">
                {notebooks.map((nb) => {
                  const active = filter.type === 'notebook' && filter.notebookId === nb.id;
                  const count = notes.filter(
                    (n) => !n.deletedAt && !n.isArchived && n.notebookId === nb.id
                  ).length;
                  return (
                    <div
                      key={nb.id}
                      className="flex items-center justify-between rounded-md px-2 py-1.5 group"
                      style={sidebarBtnStyle(active)}
                    >
                      <button
                        type="button"
                        onClick={() => setFilter({ type: 'notebook', notebookId: nb.id })}
                        className="flex-1 flex items-center gap-2 text-start min-w-0 cursor-pointer"
                      >
                        <span className="truncate font-medium">{nb.name}</span>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleNotebookPrivacy(nb.id)}
                          aria-label={`${nb.name}: ${t.privateNotebook}`}
                          title={t.privateHint}
                          className="p-1 cursor-pointer opacity-70 hover:opacity-100"
                          style={{ color: nb.isPrivate ? 'var(--margin-red)' : 'var(--muted)' }}
                        >
                          {nb.isPrivate ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <span className="text-xs tabular-nums w-4 text-end" style={{ color: 'var(--muted)' }}>
                          {formatNumerals(count, settings.numerals)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tags List */}
            {tagCounts.length > 0 && (
              <div className="mt-6 pt-4 border-t" style={{ borderColor: 'var(--rules)' }}>
                <div className="px-3 mb-2 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
                  {t.tags}
                </div>
                <div className="space-y-0.5 text-sm">
                  {tagCounts.map(({ tag, count }) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setFilter({ type: 'tag', tag })}
                      className="w-full flex items-center justify-between px-3 py-1.5 rounded-md cursor-pointer"
                      style={sidebarBtnStyle(filter.type === 'tag' && filter.tag === tag)}
                    >
                      <span className="truncate" dir="auto">#{tag}</span>
                      <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                        {formatNumerals(count, settings.numerals)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Pane 2: Entry Actions + Note List */}
        <section
          className={`no-print flex-col w-full lg:w-80 xl:w-[340px] shrink-0 border-e overflow-hidden ${
            mobileShowEditor ? 'hidden lg:flex' : 'flex'
          }`}
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)' }}
        >
          {/* Three Entry Points: Write, Speak, Paste & understand */}
          <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--rules)' }}>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleCreateNote()}
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity min-h-[58px]"
                style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
              >
                <PenLine className="w-4 h-4" />
                <span className="whitespace-nowrap">{t.write}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowVoice(true)}
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md text-xs font-medium border cursor-pointer hover:opacity-80 min-h-[58px]"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)', color: 'var(--ink)' }}
              >
                <Mic className="w-4 h-4" style={{ color: 'var(--margin-red)' }} />
                <span className="whitespace-nowrap">{t.speak}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPaste(true)}
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-md text-xs font-medium border cursor-pointer hover:opacity-80 min-h-[58px]"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)', color: 'var(--ink)' }}
              >
                <ClipboardPaste className="w-4 h-4" style={{ color: 'var(--pen-blue)' }} />
                <span className="truncate max-w-full">{settings.language === 'ar' ? 'الصق وافهم' : 'Paste'}</span>
              </button>
            </div>

            {/* Search bar */}
            <div className="relative">
              <Search
                className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none"
                style={{ color: 'var(--muted)' }}
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="w-full ps-9 pe-8 py-2 text-sm rounded-md border bg-transparent focus:outline-none"
                style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 -translate-y-1/2 end-2 p-1 cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Mobile horizontal quick filter tabs */}
            <div className="flex lg:hidden items-center gap-1 overflow-x-auto notebook-scroll pt-0.5">
              {(
                [
                  { f: { type: 'all' as const }, label: t.allNotes },
                  { f: { type: 'pinned' as const }, label: t.pinned },
                  { f: { type: 'archive' as const }, label: t.archive },
                  { f: { type: 'trash' as const }, label: t.trash },
                ]
              ).map(({ f, label }) => (
                <button
                  key={f.type}
                  type="button"
                  onClick={() => setFilter(f)}
                  className="px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap cursor-pointer"
                  style={sidebarBtnStyle(filter.type === f.type)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Trash retention banner */}
          {filter.type === 'trash' && (
            <div
              className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 text-xs"
              style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)', color: 'var(--muted)' }}
            >
              <span>{t.trashNotice}</span>
              {trashCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setNotes((prev) => prev.filter((n) => !n.deletedAt));
                    setSelectedNoteId(null);
                  }}
                  className="font-semibold underline shrink-0 cursor-pointer"
                  style={{ color: 'var(--margin-red)' }}
                >
                  {t.emptyTrash}
                </button>
              )}
            </div>
          )}

          {/* Notes List (hairline rules, red diary date margin) */}
          <div className="flex-1 overflow-y-auto notebook-scroll">
            {visibleNotes.length === 0 ? (
              <div className="p-8 text-center text-sm" style={{ color: 'var(--muted)' }}>
                <p className="mb-4">
                  {filter.type === 'trash'
                    ? t.emptyTrashTitle
                    : filter.type === 'archive'
                      ? t.emptyArchiveTitle
                      : t.emptyNotesTitle}
                </p>
                {filter.type !== 'trash' && filter.type !== 'archive' && (
                  <button
                    type="button"
                    onClick={() => handleCreateNote()}
                    className="px-4 py-2 rounded-md text-xs font-medium cursor-pointer"
                    style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
                  >
                    {t.emptyNotesAction}
                  </button>
                )}
              </div>
            ) : (
              visibleNotes.map((n) => {
                const selected = n.id === selectedNoteId;
                const d = formatMarginDate(n.updatedAt, settings.language, settings.numerals);
                const nb = notebooks.find((item) => item.id === n.notebookId);
                const preview = n.content.replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim();

                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setSelectedNoteId(n.id);
                      setMobileShowEditor(true);
                    }}
                    className="w-full flex items-stretch text-start border-b transition-colors cursor-pointer"
                    style={{
                      borderColor: 'var(--rules)',
                      backgroundColor: selected ? 'var(--surface-active)' : 'transparent',
                    }}
                  >
                    {/* Red Diary Margin Column */}
                    <div
                      className="w-12 shrink-0 flex flex-col items-center justify-center py-3 border-e select-none"
                      style={{ borderColor: 'var(--margin-line)', color: 'var(--margin-red)' }}
                    >
                      <span className="text-sm font-bold tabular-nums leading-none">{d.day}</span>
                      <span className="text-[10px] mt-0.5 opacity-90">{d.month.slice(0, 4)}</span>
                    </div>

                    <div className="flex-1 min-w-0 px-3.5 py-3">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        {n.isPinned && (
                          <Pin className="w-3 h-3 shrink-0" style={{ color: 'var(--pen-blue)' }} />
                        )}
                        {nb?.isPrivate && (
                          <Lock className="w-3 h-3 shrink-0" style={{ color: 'var(--margin-red)' }} />
                        )}
                        <span className="font-notebook-title font-bold text-base truncate" dir="auto">
                          {n.title || (settings.language === 'ar' ? 'ملاحظة بدون عنوان' : 'Untitled note')}
                        </span>
                      </div>

                      <p
                        className="text-xs line-clamp-2 leading-5 mb-1.5"
                        style={{ color: 'var(--muted)' }}
                        dir="auto"
                      >
                        {preview || t.noteBodyPlaceholder}
                      </p>

                      {/* Clean unboxed metadata */}
                      <div
                        className="flex items-center gap-1.5 text-[11px] truncate"
                        style={{ color: 'var(--muted)' }}
                      >
                        {n.deletedAt ? (
                          <span style={{ color: 'var(--margin-red)' }}>
                            {t.trashDaysLeft(
                              formatNumerals(daysLeftInTrash(n.deletedAt), settings.numerals)
                            )}
                          </span>
                        ) : (
                          <>
                            <span dir="auto">{nb?.name}</span>
                            {n.tags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate" dir="auto">
                                  {n.tags.slice(0, 2).map((tg) => `#${tg}`).join(' ')}
                                </span>
                              </>
                            )}
                            {n.keySentences.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {formatNumerals(n.keySentences.length, settings.numerals)}★
                                </span>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Pane 3: Ruled Notebook Editor */}
        <div
          className={`flex-1 min-w-0 h-full ${
            mobileShowEditor ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <EditorPane
            note={selectedNote}
            notebook={activeNotebook}
            notebooks={notebooks}
            t={t}
            lang={settings.language}
            numerals={settings.numerals}
            aiEnabled={settings.aiEnabled}
            isOnline={isOnline}
            canUndo={(selectedNote && (undoMap[selectedNote.id]?.length ?? 0) > 0) || false}
            canRedo={(selectedNote && (redoMap[selectedNote.id]?.length ?? 0) > 0) || false}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onBackMobile={() => setMobileShowEditor(false)}
            onUpdateNote={handleUpdateNote}
            onAddInsight={handleAddInsight}
            onToggleTask={handleToggleTask}
            onMoveToTrash={handleMoveToTrash}
            onRestore={handleRestore}
            onDeleteForever={handleDeleteForever}
            onToggleNotebookPrivacy={handleToggleNotebookPrivacy}
            onNewNote={() => handleCreateNote()}
          />
        </div>
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div
          className="no-print fixed bottom-4 start-4 z-40 flex items-center gap-2 px-3.5 py-2 rounded-md border text-xs font-medium"
          style={{
            borderColor: 'var(--margin-red)',
            backgroundColor: 'var(--paper)',
            color: 'var(--ink)',
          }}
        >
          <WifiOff className="w-3.5 h-3.5" style={{ color: 'var(--margin-red)' }} />
          <span>{t.offlineBadge}</span>
        </div>
      )}

      {/* Toast feedback */}
      {toastMsg && (
        <div
          className="no-print fixed bottom-4 end-4 z-40 px-4 py-2.5 rounded-md text-xs font-medium text-white"
          style={{ backgroundColor: 'var(--ink)' }}
          role="status"
          aria-live="polite"
        >
          {toastMsg}
        </div>
      )}

      {/* Modals & Drawers */}
      <VoiceStudioModal
        open={showVoice}
        t={t}
        lang={settings.language}
        speechLang={settings.speechLang}
        hasActiveNote={Boolean(selectedNote && !selectedNote.deletedAt)}
        onChangeSpeechLang={(speechLang) => setSettings((s) => ({ ...s, speechLang }))}
        onInsertText={(txt) => {
          if (!selectedNote) return;
          handleUpdateNote(
            selectedNote.id,
            { content: `${selectedNote.content}${selectedNote.content ? '\n\n' : ''}${txt}` },
            true
          );
        }}
        onCreateNote={(txt, title) => handleCreateNote(txt, title ?? '', 'voice')}
        onClose={() => setShowVoice(false)}
      />

      <AskDrawer
        open={showAsk}
        t={t}
        lang={settings.language}
        notes={notes}
        notebooks={notebooks}
        aiEnabled={settings.aiEnabled}
        onJumpToNote={(id) => {
          setSelectedNoteId(id);
          setMobileShowEditor(true);
        }}
        onClose={() => setShowAsk(false)}
      />

      <MediaModal
        open={showMedia}
        t={t}
        lang={settings.language}
        onSaveAsNote={(title, content) => handleCreateNote(content, title, 'media')}
        onClose={() => setShowMedia(false)}
      />

      <PasteModal
        open={showPaste}
        t={t}
        onSubmit={handlePasteUnderstand}
        onClose={() => setShowPaste(false)}
      />

      <SettingsModal
        open={showSettings}
        t={t}
        settings={settings}
        notebooks={notebooks}
        notes={notes}
        onChangeSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
        onExportMd={handleExportMdAll}
        onExportJson={handleExportJsonBackup}
        onImportBackup={handleImportBackup}
        onImportKeep={handleImportKeep}
        onDeleteAll={handleDeleteAll}
        onClose={() => setShowSettings(false)}
      />
    </div>
  );
}
