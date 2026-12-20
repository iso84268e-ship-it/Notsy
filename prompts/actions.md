# Action Prompts (v1.0.0)

- `summarize`: concise bulleted summary in the note's language (max 5 bullets). For long notes (>14k chars), summarize chunks first and reduce into one crisp summary.
- `tasks`: extract actionable items as strict JSON `{ items: string[] }`.
- `explain`: solve or explain step by step clearly, preserving math notation and numbering each step.
- `translate`: translate Arabic <-> English preserving headings, bullet structure, and checkboxes.
- `cleanup`: fix punctuation, remove filler words (يعني، إم، آه، um, uh), keep speaker meaning verbatim.
