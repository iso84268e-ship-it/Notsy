import type { LanguageCode, Note, Notebook, NumeralSystem } from '../types/notsy';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/**
 * Deterministic fast hash (dual FNV-1a) for caching AI insights by note source text.
 */
export function computeSourceHash(text: string): string {
  const input = text.trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

/**
 * Automatically detects RTL vs LTR for a single paragraph so mixed Arabic/English notes flow naturally.
 */
export function detectParagraphDir(paragraph: string, fallback: 'rtl' | 'ltr' = 'rtl'): 'rtl' | 'ltr' {
  const trimmed = paragraph.trim();
  if (!trimmed) return fallback;

  let arabicCount = 0;
  let latinCount = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (
      (code >= 0x0600 && code <= 0x06ff) ||
      (code >= 0x0750 && code <= 0x077f) ||
      (code >= 0x08a0 && code <= 0x08ff) ||
      (code >= 0xfb50 && code <= 0xfdff) ||
      (code >= 0xfe70 && code <= 0xfeff)
    ) {
      arabicCount++;
    } else if ((code >= 0x0041 && code <= 0x005a) || (code >= 0x0061 && code <= 0x007a)) {
      latinCount++;
    }
  }

  if (arabicCount === 0 && latinCount === 0) return fallback;
  return arabicCount >= latinCount ? 'rtl' : 'ltr';
}

/**
 * Converts digits between Western (123) and Arabic-Indic (١٢٣).
 */
export function formatNumerals(value: string | number, mode: NumeralSystem): string {
  const str = String(value);
  if (mode === 'arabic') {
    return str.replace(/[0-9]/g, (d) => ARABIC_DIGITS[Number(d)]);
  }
  return str.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

const AR_MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];
const EN_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
];

export function formatMarginDate(
  isoDate: string,
  lang: LanguageCode,
  numerals: NumeralSystem
): { day: string; month: string } {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return { day: formatNumerals(1, numerals), month: lang === 'ar' ? 'يناير' : 'JAN' };
  }
  return {
    day: formatNumerals(String(d.getDate()).padStart(2, '0'), numerals),
    month: lang === 'ar' ? AR_MONTHS[d.getMonth()] : EN_MONTHS[d.getMonth()],
  };
}

export function isExpiredFromTrash(
  deletedAt: string | null,
  retentionDays = 30,
  nowMs = Date.now()
): boolean {
  if (!deletedAt) return false;
  const deletedMs = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedMs)) return false;
  return nowMs - deletedMs >= retentionDays * 24 * 60 * 60 * 1000;
}

export function daysLeftInTrash(
  deletedAt: string | null,
  retentionDays = 30,
  nowMs = Date.now()
): number {
  if (!deletedAt) return retentionDays;
  const deletedMs = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedMs)) return retentionDays;
  const elapsedDays = (nowMs - deletedMs) / (24 * 60 * 60 * 1000);
  return Math.max(0, Math.ceil(retentionDays - elapsedDays));
}

/**
 * Splits long text into paragraph-aligned chunks for map-reduce summarization.
 */
export function chunkLongText(text: string, maxChars = 14000): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const paragraphs = trimmed.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      for (let i = 0; i < para.length; i += maxChars) {
        chunks.push(para.slice(i, i + maxChars));
      }
      continue;
    }
    const nextLen = current ? current.length + 2 + para.length : para.length;
    if (nextLen > maxChars && current) {
      chunks.push(current.trim());
      current = para;
    } else {
      current = current ? `${current}\n\n${para}` : para;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

/**
 * Exports a single note as clean Markdown with frontmatter, highlights, and insights.
 */
export function exportNoteToMarkdown(note: Note, notebookName = 'Notebook'): string {
  const lines: string[] = [
    '---',
    `title: "${note.title.replace(/"/g, '\\"')}"`,
    `notebook: "${notebookName.replace(/"/g, '\\"')}"`,
    `tags: [${note.tags.map((t) => `"${t}"`).join(', ')}]`,
    `created: ${note.createdAt}`,
    `updated: ${note.updatedAt}`,
    '---',
    '',
    `# ${note.title || 'Untitled note'}`,
    '',
    note.content,
  ];

  if (note.keySentences.length > 0) {
    lines.push('', '## Key Points', '');
    for (const kp of note.keySentences) {
      lines.push(`- ${kp}`);
    }
  }

  for (const ins of note.insights) {
    if (ins.kind === 'smart_save') continue;
    lines.push('', `## ${ins.kind.toUpperCase()} (${ins.model})`, '');
    if (ins.items && ins.items.length > 0) {
      for (const item of ins.items) {
        lines.push(`- [${item.done ? 'x' : ' '}] ${item.text}`);
      }
    } else {
      lines.push(ins.content);
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function exportWorkspaceToMarkdown(notebooks: Notebook[], notes: Note[]): string {
  const nbMap = new Map(notebooks.map((n) => [n.id, n.name]));
  return notes
    .filter((n) => !n.deletedAt)
    .map((n) => exportNoteToMarkdown(n, nbMap.get(n.notebookId) ?? 'Notebook'))
    .join('\n\n---\n\n');
}

interface RawKeepNote {
  title?: string;
  textContent?: string;
  listContent?: Array<{ text?: string; isChecked?: boolean }>;
  labels?: Array<{ name?: string }>;
  isPinned?: boolean;
  isArchived?: boolean;
  isTrashed?: boolean;
  userEditedTimestampUsec?: number;
  createdTimestampUsec?: number;
}

/**
 * Parses Google Keep Takeout JSON (single note object or array of notes) into Notsy notes.
 */
export function parseKeepTakeoutJson(
  rawJson: string,
  targetNotebookId: string
): Note[] {
  const parsed: unknown = JSON.parse(rawJson);
  const items: RawKeepNote[] = Array.isArray(parsed)
    ? (parsed as RawKeepNote[])
    : parsed && typeof parsed === 'object'
      ? [parsed as RawKeepNote]
      : [];

  const nowIso = new Date().toISOString();
  const imported: Note[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || typeof item !== 'object') continue;

    let content = (item.textContent ?? '').trim();
    if (!content && Array.isArray(item.listContent) && item.listContent.length > 0) {
      content = item.listContent
        .map((li) => `- [${li.isChecked ? 'x' : ' '}] ${(li.text ?? '').trim()}`)
        .join('\n');
    }

    const title = (item.title ?? '').trim() || content.split('\n')[0]?.slice(0, 60) || 'Imported Keep Note';
    if (!title && !content) continue;

    const updatedIso =
      typeof item.userEditedTimestampUsec === 'number' && item.userEditedTimestampUsec > 0
        ? new Date(Math.floor(item.userEditedTimestampUsec / 1000)).toISOString()
        : nowIso;
    const createdIso =
      typeof item.createdTimestampUsec === 'number' && item.createdTimestampUsec > 0
        ? new Date(Math.floor(item.createdTimestampUsec / 1000)).toISOString()
        : updatedIso;

    const tags = Array.isArray(item.labels)
      ? item.labels
          .map((l) => (l?.name ?? '').trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];

    imported.push({
      id: `keep-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      notebookId: targetNotebookId,
      title,
      content,
      tags,
      isPinned: Boolean(item.isPinned),
      isArchived: Boolean(item.isArchived),
      deletedAt: item.isTrashed ? nowIso : null,
      createdAt: createdIso,
      updatedAt: updatedIso,
      revision: 1,
      keySentences: [],
      insights: [],
      origin: 'keep',
    });
  }

  return imported;
}
