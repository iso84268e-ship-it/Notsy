import React, { useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';

interface PasteModalProps {
  open: boolean;
  t: Translations;
  onSubmit: (text: string) => void;
  onClose: () => void;
}

export const PasteModal: React.FC<PasteModalProps> = ({ open, t, onSubmit, onClose }) => {
  const [text, setText] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSubmit(text.trim());
    setText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={t.pasteModalTitle}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-lg border overflow-hidden"
        style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b" style={{ borderColor: 'var(--rules)' }}>
          <div className="flex items-center gap-2">
            <ClipboardPaste className="w-5 h-5" style={{ color: 'var(--pen-blue)' }} />
            <h2 className="font-notebook-title text-xl font-bold">{t.pasteModalTitle}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="p-2 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-sm leading-6" style={{ color: 'var(--muted)' }}>
            {t.pasteModalDesc}
          </p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            dir="auto"
            autoFocus
            rows={7}
            placeholder={t.pasteModalPlaceholder}
            className="w-full ruled-paper-textarea px-3 py-1 rounded border text-sm focus:outline-none"
            style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
          />
        </div>

        <div
          className="flex items-center justify-end gap-2 px-5 py-3.5 border-t"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-md border cursor-pointer"
            style={{ borderColor: 'var(--rules)' }}
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={!text.trim()}
            className="px-4 py-2 text-xs font-medium rounded-md cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
          >
            {t.pasteModalAction}
          </button>
        </div>
      </form>
    </div>
  );
};
