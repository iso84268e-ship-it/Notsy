import type { HighlightSpan } from '../types/notsy';

export interface TextSegment {
  text: string;
  highlighted: boolean;
  matchType?: HighlightSpan['matchType'];
  quoteIndex?: number;
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL_RE = /\u0640/g;
const PUNCT_EDGE_RE = /^[\s.,;:!?،؛؟"'«»()[\]{}\-–—]+|[\s.,;:!?،؛؟"'«»()[\]{}\-–—]+$/g;

/**
 * Normalizes a single character for Arabic/English matching.
 * Returns empty string if the character should be skipped (e.g., tashkeel or tatweel).
 */
export function normalizeChar(ch: string): string {
  if (ch === '\u0640') return '';
  if (/[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(ch)) return '';
  switch (ch) {
    case 'أ':
    case 'إ':
    case 'آ':
    case 'ٱ':
      return 'ا';
    case 'ة':
      return 'ه';
    case 'ى':
    case 'ئ':
      return 'ي';
    case 'ؤ':
      return 'و';
    case '٠': return '0';
    case '١': return '1';
    case '٢': return '2';
    case '٣': return '3';
    case '٤': return '4';
    case '٥': return '5';
    case '٦': return '6';
    case '٧': return '7';
    case '٨': return '8';
    case '٩': return '9';
    default:
      return ch.toLowerCase();
  }
}

/**
 * Normalizes Arabic and English text for search and quote matching.
 */
export function normalizeText(input: string): string {
  let out = '';
  let lastSpace = true;
  const cleaned = input.replace(ARABIC_DIACRITICS_RE, '').replace(TATWEEL_RE, '');
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      if (!lastSpace) {
        out += ' ';
        lastSpace = true;
      }
      continue;
    }
    const norm = normalizeChar(ch);
    if (!norm) continue;
    out += norm;
    lastSpace = false;
  }
  return out.trim();
}

/**
 * Builds normalized text along with an index map back to original string positions.
 */
function buildNormalizedIndexMap(original: string): {
  normalized: string;
  map: number[];
} {
  let normalized = '';
  const map: number[] = [];
  let lastSpace = true;

  for (let i = 0; i < original.length; i++) {
    const ch = original[i];
    if (/\s/.test(ch)) {
      if (!lastSpace) {
        normalized += ' ';
        map.push(i);
        lastSpace = true;
      }
      continue;
    }
    const norm = normalizeChar(ch);
    if (!norm) continue;
    for (let k = 0; k < norm.length; k++) {
      normalized += norm[k];
      map.push(i);
    }
    lastSpace = false;
  }

  // Trim trailing space
  while (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1);
    map.pop();
  }

  return { normalized, map };
}

interface Token {
  norm: string;
  start: number;
  end: number;
}

function tokenizeWithOffsets(text: string): Token[] {
  const tokens: Token[] = [];
  const wordRe = /[\p{L}\p{N}]+/gu;
  let match: RegExpExecArray | null;
  while ((match = wordRe.exec(text)) !== null) {
    const norm = normalizeText(match[0]);
    if (norm.length > 0) {
      tokens.push({
        norm,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }
  return tokens;
}

/**
 * Never trusts model-provided offsets.
 * Finds a verbatim quote inside the note text using:
 * 1. Exact substring match
 * 2. Arabic/case/whitespace normalized match (mapped back to original indices)
 * 3. Fuzzy token-window containment match (>= 0.72 overlap)
 */
export function findQuoteSpan(text: string, rawQuote: string): HighlightSpan | null {
  const quote = rawQuote.trim();
  if (!text || quote.length < 3) return null;

  // 1. Exact match
  const exactIdx = text.indexOf(quote);
  if (exactIdx !== -1) {
    return {
      quote,
      start: exactIdx,
      end: exactIdx + quote.length,
      matchType: 'exact',
    };
  }

  // Try exact match after stripping leading/trailing quote punctuation
  const strippedQuote = quote.replace(PUNCT_EDGE_RE, '');
  if (strippedQuote.length >= 3) {
    const strippedIdx = text.indexOf(strippedQuote);
    if (strippedIdx !== -1) {
      return {
        quote,
        start: strippedIdx,
        end: strippedIdx + strippedQuote.length,
        matchType: 'exact',
      };
    }
  }

  // 2. Normalized match with original index map
  const { normalized: normText, map } = buildNormalizedIndexMap(text);
  const normQuote = normalizeText(strippedQuote || quote);
  if (normQuote.length >= 3) {
    const normIdx = normText.indexOf(normQuote);
    if (normIdx !== -1) {
      const start = map[normIdx];
      const lastNormIdx = normIdx + normQuote.length - 1;
      let end = (map[lastNormIdx] ?? start) + 1;
      // Include trailing diacritics attached to the final matched character
      while (end < text.length && /[\u064B-\u065F\u0670]/.test(text[end])) {
        end++;
      }
      return {
        quote,
        start,
        end: Math.min(end, text.length),
        matchType: 'normalized',
      };
    }
  }

  // 3. Fuzzy token-window match
  const quoteTokens = tokenizeWithOffsets(strippedQuote || quote).map((t) => t.norm);
  if (quoteTokens.length < 2) return null;

  const textTokens = tokenizeWithOffsets(text);
  if (textTokens.length === 0) return null;

  const quoteSet = new Set(quoteTokens);
  const minWin = Math.max(1, Math.floor(quoteTokens.length * 0.75));
  const maxWin = Math.min(textTokens.length, Math.ceil(quoteTokens.length * 1.4) + 2);

  let bestScore = 0;
  let bestStart = -1;
  let bestEnd = -1;

  for (let i = 0; i < textTokens.length; i++) {
    // Quick skip: start token must appear in quote or next token must
    const windowSet = new Set<string>();
    let hits = 0;
    const upper = Math.min(textTokens.length, i + maxWin);
    for (let j = i; j < upper; j++) {
      const tok = textTokens[j].norm;
      if (!windowSet.has(tok)) {
        windowSet.add(tok);
        if (quoteSet.has(tok)) hits++;
      }
      const winLen = j - i + 1;
      if (winLen < minWin) continue;
      if (hits === 0) continue;

      const recall = hits / quoteSet.size;
      const precision = hits / winLen;
      const f1 = (2 * recall * precision) / (recall + precision);
      if (recall >= 0.72 && f1 > bestScore) {
        bestScore = f1;
        bestStart = textTokens[i].start;
        bestEnd = textTokens[j].end;
      }
    }
  }

  if (bestStart !== -1 && bestScore >= 0.72) {
    return {
      quote,
      start: bestStart,
      end: bestEnd,
      matchType: 'fuzzy',
    };
  }

  return null;
}

/**
 * Merges overlapping or adjacent highlight spans into sorted, non-overlapping spans.
 */
export function mergeHighlightSpans(spans: HighlightSpan[]): HighlightSpan[] {
  if (spans.length === 0) return [];
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: HighlightSpan[] = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i];
    const last = merged[merged.length - 1];
    if (curr.start <= last.end) {
      if (curr.end > last.end) {
        last.end = curr.end;
      }
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

/**
 * Segments a string into highlighted and plain runs using verbatim quotes.
 * Reconstructing segments with `.map(s => s.text).join('')` always equals `text`.
 */
export function buildHighlightedSegments(
  text: string,
  quotes: string[]
): { segments: TextSegment[]; matchedSpans: HighlightSpan[]; unmatchedQuotes: string[] } {
  if (!text || !quotes || quotes.length === 0) {
    return {
      segments: text ? [{ text, highlighted: false }] : [],
      matchedSpans: [],
      unmatchedQuotes: [],
    };
  }

  const rawSpans: HighlightSpan[] = [];
  const unmatchedQuotes: string[] = [];

  for (const q of quotes) {
    if (!q || !q.trim()) continue;
    const span = findQuoteSpan(text, q);
    if (span) {
      rawSpans.push(span);
    } else {
      unmatchedQuotes.push(q);
    }
  }

  const merged = mergeHighlightSpans(rawSpans);
  if (merged.length === 0) {
    return {
      segments: [{ text, highlighted: false }],
      matchedSpans: [],
      unmatchedQuotes,
    };
  }

  const segments: TextSegment[] = [];
  let cursor = 0;

  merged.forEach((span, idx) => {
    if (span.start > cursor) {
      segments.push({
        text: text.slice(cursor, span.start),
        highlighted: false,
      });
    }
    segments.push({
      text: text.slice(span.start, span.end),
      highlighted: true,
      matchType: span.matchType,
      quoteIndex: idx,
    });
    cursor = span.end;
  });

  if (cursor < text.length) {
    segments.push({
      text: text.slice(cursor),
      highlighted: false,
    });
  }

  return { segments, matchedSpans: merged, unmatchedQuotes };
}
