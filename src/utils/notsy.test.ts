import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHighlightedSegments,
  findQuoteSpan,
  mergeHighlightSpans,
  normalizeText,
} from './quoteMatcher';
import {
  chunkLongText,
  computeSourceHash,
  daysLeftInTrash,
  detectParagraphDir,
  exportNoteToMarkdown,
  formatMarginDate,
  formatNumerals,
  isExpiredFromTrash,
  parseKeepTakeoutJson,
} from './notebookUtils';
import { collectTagCounts, filterAndSortNotes, isInsightStale } from './storeLogic';
import type { Note } from '../types/notsy';

test('normalizeText strips Arabic diacritics, tatweel, and normalizes alef/taa marbuta', () => {
  assert.equal(normalizeText('الإِسْكَنْدَرِيَّةُ'), 'الاسكندريه');
  assert.equal(normalizeText('مـــدرسة   العلوم'), 'مدرسه العلوم');
  assert.equal(normalizeText('  Hello   World  '), 'hello world');
});

test('findQuoteSpan finds exact, normalized Arabic, and fuzzy token-window spans', () => {
  const text = 'الاجتماع هيكون يوم التلات الساعة ١٠ الصبح في المكتب الرئيسي عشان نراجع خطة الإطلاق.';
  const exact = findQuoteSpan(text, 'يوم التلات الساعة ١٠ الصبح');
  assert.ok(exact);
  assert.equal(exact.matchType, 'exact');
  assert.equal(text.slice(exact.start, exact.end), 'يوم التلات الساعة ١٠ الصبح');

  // Normalized Arabic (missing hamza, western digits)
  const norm = findQuoteSpan(text, 'نراجع خطه الاطلاق');
  assert.ok(norm);
  assert.equal(norm.matchType, 'normalized');
  assert.equal(text.slice(norm.start, norm.end), 'نراجع خطة الإطلاق');

  // Fuzzy match (slightly varied word)
  const fuzzy = findQuoteSpan(
    'We must finalize the offline caching layer before shipping beta builds to testers.',
    'finalize the offline caching layer before shipping beta'
  );
  assert.ok(fuzzy);
  assert.ok(fuzzy.start >= 0 && fuzzy.end > fuzzy.start);
});

test('buildHighlightedSegments preserves original text verbatim without losing characters', () => {
  const text = 'السطر الأول مهم جدا. والسطر التاني فيه تفاصيل إضافية. Important deadline is Friday.';
  const { segments, matchedSpans, unmatchedQuotes } = buildHighlightedSegments(text, [
    'السطر الأول مهم جدا',
    'Important deadline is Friday',
    'جملة غير موجودة إطلاقا',
  ]);
  assert.equal(segments.map((s) => s.text).join(''), text);
  assert.equal(matchedSpans.length, 2);
  assert.equal(unmatchedQuotes.length, 1);
});

test('mergeHighlightSpans merges overlapping ranges', () => {
  const merged = mergeHighlightSpans([
    { quote: 'a', start: 5, end: 12, matchType: 'exact' },
    { quote: 'b', start: 2, end: 7, matchType: 'exact' },
    { quote: 'c', start: 20, end: 25, matchType: 'exact' },
  ]);
  assert.equal(merged.length, 2);
  assert.deepEqual(
    merged.map((m) => [m.start, m.end]),
    [
      [2, 12],
      [20, 25],
    ]
  );
});

test('detectParagraphDir detects Arabic RTL and English LTR per paragraph', () => {
  assert.equal(detectParagraphDir('السلام عليكم، دي ملاحظة سريعة'), 'rtl');
  assert.equal(detectParagraphDir('Ship the PWA manifest before Friday.'), 'ltr');
  assert.equal(detectParagraphDir('نراجع الـ API endpoints بكره الصبح'), 'rtl');
});

test('formatNumerals converts between Western and Arabic-Indic numerals', () => {
  assert.equal(formatNumerals('2026-12-20', 'arabic'), '٢٠٢٦-١٢-٢٠');
  assert.equal(formatNumerals('١٥', 'western'), '15');
});

test('formatMarginDate formats diary day and month', () => {
  const ar = formatMarginDate('2026-12-20T10:00:00Z', 'ar', 'arabic');
  assert.equal(ar.month, 'ديسمبر');
  assert.equal(ar.day, '٢٠');
  const en = formatMarginDate('2026-12-20T10:00:00Z', 'en', 'western');
  assert.equal(en.month, 'DEC');
  assert.equal(en.day, '20');
});

test('trash retention calculates expiration and days left accurately', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  const tenDaysAgo = new Date(now - 10 * 86400_000).toISOString();
  const thirtyOneDaysAgo = new Date(now - 31 * 86400_000).toISOString();
  assert.equal(isExpiredFromTrash(tenDaysAgo, 30, now), false);
  assert.equal(daysLeftInTrash(tenDaysAgo, 30, now), 20);
  assert.equal(isExpiredFromTrash(thirtyOneDaysAgo, 30, now), true);
  assert.equal(daysLeftInTrash(thirtyOneDaysAgo, 30, now), 0);
});

test('chunkLongText splits long text on paragraph boundaries', () => {
  const longText = ['p'.repeat(50), 'q'.repeat(50), 'r'.repeat(50)].join('\n\n');
  const chunks = chunkLongText(longText, 110);
  assert.equal(chunks.length, 2);
  assert.ok(chunks[0].length <= 110);
  assert.ok(chunks[1].length <= 110);
});

test('parseKeepTakeoutJson converts Google Keep notes and checklists', () => {
  const sample = JSON.stringify([
    {
      title: 'Grocery List',
      listContent: [
        { text: 'Milk', isChecked: true },
        { text: 'Coffee', isChecked: false },
      ],
      labels: [{ name: 'Home' }],
      isPinned: true,
    },
  ]);
  const notes = parseKeepTakeoutJson(sample, 'nb-inbox');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].title, 'Grocery List');
  assert.equal(notes[0].content, '- [x] Milk\n- [ ] Coffee');
  assert.equal(notes[0].isPinned, true);
  assert.equal(notes[0].origin, 'keep');
  assert.deepEqual(notes[0].tags, ['Home']);
});

test('storeLogic filters, sorts pinned first, searches Arabic normalized text, and tracks stale insights', () => {
  const baseNotes: Note[] = [
    {
      id: 'n1',
      notebookId: 'nb1',
      title: 'مشروع التطبيق',
      content: 'خطة الإطلاق الأسبوع الجاي',
      tags: ['شغل'],
      isPinned: false,
      isArchived: false,
      deletedAt: null,
      createdAt: '2026-12-19T10:00:00Z',
      updatedAt: '2026-12-20T09:00:00Z',
      revision: 1,
      keySentences: [],
      insights: [
        {
          id: 'i1',
          noteId: 'n1',
          kind: 'summary',
          content: 'ملخص',
          model: 'gemini-helium',
          promptVersion: 'v1',
          sourceHash: computeSourceHash('خطة الإطلاق الأسبوع الجاي'),
          createdAt: '2026-12-20T09:00:00Z',
        },
      ],
    },
    {
      id: 'n2',
      notebookId: 'nb1',
      title: 'Pinned Study Note',
      content: 'Newton second law F = ma',
      tags: ['study', 'شغل'],
      isPinned: true,
      isArchived: false,
      deletedAt: null,
      createdAt: '2026-12-18T10:00:00Z',
      updatedAt: '2026-12-18T10:00:00Z',
      revision: 1,
      keySentences: [],
      insights: [],
    },
    {
      id: 'n3',
      notebookId: 'nb1',
      title: 'Deleted Note',
      content: 'Gone',
      tags: [],
      isPinned: false,
      isArchived: false,
      deletedAt: '2026-12-20T00:00:00Z',
      createdAt: '2026-12-17T10:00:00Z',
      updatedAt: '2026-12-17T10:00:00Z',
      revision: 1,
      keySentences: [],
      insights: [],
    },
  ];

  const all = filterAndSortNotes(baseNotes, { type: 'all' }, '');
  assert.deepEqual(
    all.map((n) => n.id),
    ['n2', 'n1']
  );

  const searchAr = filterAndSortNotes(baseNotes, { type: 'all' }, 'خطه الاطلاق');
  assert.deepEqual(
    searchAr.map((n) => n.id),
    ['n1']
  );

  const trash = filterAndSortNotes(baseNotes, { type: 'trash' }, '');
  assert.equal(trash.length, 1);
  assert.equal(trash[0].id, 'n3');

  assert.equal(isInsightStale(baseNotes[0].insights[0], 'خطة الإطلاق الأسبوع الجاي'), false);
  assert.equal(isInsightStale(baseNotes[0].insights[0], 'تعديل جديد'), true);

  const tags = collectTagCounts(baseNotes);
  assert.deepEqual(tags[0], { tag: 'شغل', count: 2 });

  const md = exportNoteToMarkdown(baseNotes[1], 'Study');
  assert.ok(md.includes('# Pinned Study Note'));
  assert.ok(md.includes('Newton second law F = ma'));
});
