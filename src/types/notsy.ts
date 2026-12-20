export type ThemeMode = 'system' | 'light' | 'dark';
export type LanguageCode = 'ar' | 'en';
export type NumeralSystem = 'western' | 'arabic';
export type SpeechLang = 'device' | 'ar-EG' | 'ar-SA' | 'en-US';

export type InsightKind =
  | 'smart_save'
  | 'summary'
  | 'tasks'
  | 'explain'
  | 'translate'
  | 'cleanup';

export interface HighlightSpan {
  quote: string;
  start: number;
  end: number;
  matchType: 'exact' | 'normalized' | 'fuzzy';
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface Insight {
  id: string;
  noteId: string;
  kind: InsightKind;
  content: string;
  model: string;
  promptVersion: string;
  sourceHash: string;
  createdAt: string;
  items?: TaskItem[];
  meta?: {
    targetLang?: 'ar' | 'en';
    keySentences?: string[];
    suggestedTitle?: string;
    suggestedTags?: string[];
  };
}

export interface Notebook {
  id: string;
  name: string;
  isPrivate: boolean;
  color: 'blue' | 'amber' | 'rose' | 'teal' | 'slate';
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  notebookId: string;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  isArchived: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  revision: number;
  keySentences: string[];
  insights: Insight[];
  origin?: 'local' | 'voice' | 'paste' | 'keep' | 'media';
}

export interface AppSettings {
  theme: ThemeMode;
  language: LanguageCode;
  numerals: NumeralSystem;
  speechLang: SpeechLang;
  aiEnabled: boolean;
  onboardingDone: boolean;
}

export interface GroundingSource {
  url: string;
  title?: string;
}

export interface MapsPlace {
  name?: string;
  url: string;
  reviewSnippets?: string[];
}

export interface NoteReference {
  noteId: string;
  title: string;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  mode?: 'notebook' | 'search' | 'maps' | 'research';
  noteRefs?: NoteReference[];
  sources?: GroundingSource[];
  places?: MapsPlace[];
  model?: string;
}

export interface WorkspaceBackup {
  app: 'Notsy';
  schemaVersion: 1;
  exportedAt: string;
  notebooks: Notebook[];
  notes: Note[];
  settings: AppSettings;
}

export type SidebarFilter =
  | { type: 'all' }
  | { type: 'pinned' }
  | { type: 'archive' }
  | { type: 'trash' }
  | { type: 'notebook'; notebookId: string }
  | { type: 'tag'; tag: string };
