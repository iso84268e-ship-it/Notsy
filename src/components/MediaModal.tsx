import React, { useState } from 'react';
import { FileImage, Loader2, Upload, X } from 'lucide-react';
import type { LanguageCode } from '../types/notsy';
import type { Translations } from '../i18n/translations';
import { analyzeUploadedMedia } from '../services/api';

interface MediaModalProps {
  open: boolean;
  t: Translations;
  lang: LanguageCode;
  onSaveAsNote: (title: string, content: string) => void;
  onClose: () => void;
}

export const MediaModal: React.FC<MediaModalProps> = ({
  open,
  t,
  lang,
  onSaveAsNote,
  onClose,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const detectKind = (mime: string): 'image' | 'video' | 'document' | 'audio' => {
    if (mime.startsWith('image/')) return 'image';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
    return 'document';
  };

  const handleAnalyze = async () => {
    if (!file || loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const res = await analyzeUploadedMedia({
        data: base64,
        mimeType: file.type || 'application/octet-stream',
        kind: detectKind(file.type),
        prompt,
        uiLanguage: lang,
      });
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
      onSaveAsNote(cleanTitle, res.content);
      setFile(null);
      setPrompt('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={t.mediaAnalyzer}
    >
      <div
        className="w-full max-w-md rounded-lg border overflow-hidden"
        style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b" style={{ borderColor: 'var(--rules)' }}>
          <div className="flex items-center gap-2">
            <FileImage className="w-5 h-5" style={{ color: 'var(--pen-blue)' }} />
            <h2 className="font-notebook-title text-xl font-bold">{t.mediaAnalyzer}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label={t.close} className="p-2 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm leading-6" style={{ color: 'var(--muted)' }}>
            {t.mediaUploadDesc}
          </p>

          <label
            className="flex flex-col items-center justify-center p-6 border border-dashed rounded-md cursor-pointer text-center hover:opacity-80"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
          >
            <Upload className="w-6 h-6 mb-2" style={{ color: 'var(--pen-blue)' }} />
            <span className="text-sm font-medium">{file ? file.name : t.mediaUploadTitle}</span>
            <span className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
              PNG, JPG, PDF, MP4, MP3 (max 15 MB)
            </span>
            <input
              type="file"
              accept="image/*,video/*,audio/*,application/pdf"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t.mediaPromptPlaceholder}
            className="w-full px-3 py-2 text-sm rounded-md border bg-transparent focus:outline-none"
            style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
          />

          {errorMsg && (
            <div
              className="p-3 rounded border text-xs"
              style={{ borderColor: 'var(--margin-red)', backgroundColor: 'rgba(229,86,107,0.08)' }}
              role="alert"
            >
              {errorMsg}
            </div>
          )}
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
            type="button"
            onClick={handleAnalyze}
            disabled={!file || loading}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{t.analyzeMedia}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
