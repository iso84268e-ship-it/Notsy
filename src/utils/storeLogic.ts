import type { Insight, Note, SidebarFilter } from '../types/notsy';
import { computeSourceHash } from './notebookUtils';
import { normalizeText } from './quoteMatcher';

export function isInsightStale(insight: Insight | undefined, currentContent: string): boolean {
  if (!insight) return true;
  return insight.sourceHash !== computeSourceHash(currentContent);
}

export function filterAndSortNotes(
  notes: Note[],
  filter: SidebarFilter,
  searchQuery: string
): Note[] {
  const normQuery = normalizeText(searchQuery);

  const filtered = notes.filter((note) => {
    // Filter by sidebar bucket
    if (filter.type === 'trash') {
      if (!note.deletedAt) return false;
    } else if (filter.type === 'archive') {
      if (note.deletedAt || !note.isArchived) return false;
    } else if (filter.type === 'pinned') {
      if (note.deletedAt || note.isArchived || !note.isPinned) return false;
    } else if (filter.type === 'notebook') {
      if (note.deletedAt || note.isArchived || note.notebookId !== filter.notebookId) return false;
    } else if (filter.type === 'tag') {
      if (note.deletedAt || note.isArchived || !note.tags.includes(filter.tag)) return false;
    } else {
      // 'all'
      if (note.deletedAt || note.isArchived) return false;
    }

    if (!normQuery) return true;

    const haystackParts = [
      note.title,
      note.content,
      ...note.tags,
      ...note.keySentences,
      ...note.insights.map((i) => i.content),
    ];
    const haystack = normalizeText(haystackParts.join(' '));
    return haystack.includes(normQuery);
  });

  return filtered.sort((a, b) => {
    if (filter.type !== 'trash' && a.isPinned !== b.isPinned) {
      return a.isPinned ? -1 : 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

export function collectTagCounts(notes: Note[]): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const note of notes) {
    if (note.deletedAt || note.isArchived) continue;
    for (const raw of note.tags) {
      const tag = raw.trim();
      if (!tag) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function pushHistory<T>(stack: T[], item: T, maxLen = 40): T[] {
  if (stack.length > 0 && stack[stack.length - 1] === item) return stack;
  const next = [...stack, item];
  return next.length > maxLen ? next.slice(next.length - maxLen) : next;
}

export function getLatestInsight(note: Note, kind: Insight['kind']): Insight | undefined {
  for (let i = note.insights.length - 1; i >= 0; i--) {
    if (note.insights[i].kind === kind) return note.insights[i];
  }
  return undefined;
}
