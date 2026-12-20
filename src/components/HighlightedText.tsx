import React from 'react';
import { buildHighlightedSegments } from '../utils/quoteMatcher';
import { detectParagraphDir } from '../utils/notebookUtils';

interface HighlightedTextProps {
  text: string;
  keySentences: string[];
  animateHighlights?: boolean;
  defaultDir?: 'rtl' | 'ltr';
  onToggleCheckboxLine?: (lineIndex: number) => void;
}

function renderSegments(
  lineText: string,
  quotes: string[],
  animate: boolean
): React.ReactNode {
  const { segments } = buildHighlightedSegments(lineText, quotes);
  return segments.map((seg, idx) =>
    seg.highlighted ? (
      <mark
        key={idx}
        className={animate ? 'marker-highlight-animate' : 'marker-highlight'}
        style={animate ? { animationDelay: `${Math.min((seg.quoteIndex ?? 0) * 110, 400)}ms` } : undefined}
      >
        {seg.text}
      </mark>
    ) : (
      <React.Fragment key={idx}>{seg.text}</React.Fragment>
    )
  );
}

export const HighlightedText: React.FC<HighlightedTextProps> = ({
  text,
  keySentences,
  animateHighlights = false,
  defaultDir = 'rtl',
  onToggleCheckboxLine,
}) => {
  const lines = text.split('\n');

  return (
    <div className="space-y-0">
      {lines.map((line, lineIdx) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={lineIdx} className="h-8" aria-hidden="true" />;
        }

        const dir = detectParagraphDir(line, defaultDir);

        // Headings (# / ## / ###)
        const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
        if (headingMatch) {
          const level = headingMatch[1].length;
          const content = headingMatch[2];
          return (
            <div
              key={lineIdx}
              dir={dir}
              className={`font-notebook-title font-bold leading-8 ${
                level === 1 ? 'text-2xl' : level === 2 ? 'text-xl' : 'text-lg'
              }`}
              style={{ color: 'var(--ink)' }}
            >
              {renderSegments(content, keySentences, animateHighlights)}
            </div>
          );
        }

        // Checkbox lines (- [ ] / - [x])
        const checkboxMatch = line.match(/^[-*]\s+\[([ xX])\]\s*(.*)$/);
        if (checkboxMatch) {
          const checked = checkboxMatch[1].toLowerCase() === 'x';
          const content = checkboxMatch[2];
          return (
            <label
              key={lineIdx}
              dir={dir}
              className="flex items-start gap-2.5 min-h-[32px] leading-8 cursor-pointer select-none"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleCheckboxLine?.(lineIdx)}
                className="mt-2 h-4 w-4 rounded accent-[#2F3FE4] cursor-pointer shrink-0"
              />
              <span
                className={checked ? 'line-through opacity-60' : ''}
                style={{ color: 'var(--ink)' }}
              >
                {renderSegments(content, keySentences, animateHighlights)}
              </span>
            </label>
          );
        }

        // Bullet lines (- / *)
        const bulletMatch = line.match(/^[-*]\s+(.*)$/);
        if (bulletMatch) {
          const content = bulletMatch[1];
          return (
            <div key={lineIdx} dir={dir} className="flex items-start gap-2.5 leading-8">
              <span className="mt-0.5 select-none" style={{ color: 'var(--pen-blue)' }} aria-hidden="true">
                •
              </span>
              <span className="flex-1" style={{ color: 'var(--ink)' }}>
                {renderSegments(content, keySentences, animateHighlights)}
              </span>
            </div>
          );
        }

        return (
          <p key={lineIdx} dir={dir} className="leading-8 m-0" style={{ color: 'var(--ink)' }}>
            {renderSegments(line, keySentences, animateHighlights)}
          </p>
        );
      })}
    </div>
  );
};
