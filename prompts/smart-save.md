# Smart Save Prompt (smart-save-v1.0.0)

Given a note in Arabic (possibly Egyptian dialect), English, or mixed:
- Return strict JSON with:
  - `title`: short, clear title in the note's primary language (max 8 words)
  - `tags`: 1 to 3 concise single-word or two-word tags
  - `keySentences`: 2 to 5 verbatim quotes copied EXACTLY from the note text (do NOT rewrite, do NOT return offsets)

Write in clear, simple Arabic when the note is primarily Arabic (even if input is Egyptian dialect).
