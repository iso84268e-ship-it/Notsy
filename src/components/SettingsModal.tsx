import React, { useState } from 'react';
import {
  Download,
  FileJson,
  FileText,
  Printer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, Note, Notebook, NumeralSystem, SpeechLang, ThemeMode } from '../types/notsy';
import type { Translations } from '../i18n/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SettingsModalProps {
  open: boolean;
  t: Translations;
  settings: AppSettings;
  notebooks: Notebook[];
  notes: Note[];
  onChangeSettings: (patch: Partial<AppSettings>) => void;
  onExportMd: () => void;
  onExportJson: () => void;
  onImportBackup: (json: string) => { ok: boolean; message: string };
  onImportKeep: (json: string) => { ok: boolean; message: string };
  onDeleteAll: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  t,
  settings,
  onChangeSettings,
  onExportMd,
  onExportJson,
  onImportBackup,
  onImportKeep,
  onDeleteAll,
  onClose,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  if (!open) return null;

  const readJsonFile = (file: File, handler: (text: string) => { ok: boolean; message: string }) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = handler(String(reader.result || ''));
        setStatusMsg(res.message);
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Invalid JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={t.settings}
    >
      <div
        className="w-full max-w-lg rounded-lg border overflow-hidden flex flex-col max-h-[90vh]"
        style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b" style={{ borderColor: 'var(--rules)' }}>
          <h2 className="font-notebook-title text-xl font-bold">{t.settings}</h2>
          <button type="button" onClick={onClose} aria-label={t.close} className="p-2 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto notebook-scroll space-y-6 text-sm">
          {statusMsg && (
            <div
              className="p-3 rounded-md border text-xs"
              style={{ borderColor: 'var(--pen-blue)', backgroundColor: 'var(--surface-hover)' }}
            >
              {statusMsg}
            </div>
          )}

          {/* Theme */}
          <div className="space-y-2">
            <label className="font-semibold block">{t.themeLabel}</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'system', label: t.themeSystem },
                  { id: 'light', label: t.themeLight },
                  { id: 'dark', label: t.themeDark },
                ] as Array<{ id: ThemeMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeSettings({ theme: opt.id })}
                  className="px-3 py-2 rounded-md border text-xs font-medium cursor-pointer"
                  style={{
                    borderColor: settings.theme === opt.id ? 'var(--pen-blue)' : 'var(--rules)',
                    backgroundColor: settings.theme === opt.id ? 'var(--surface-active)' : 'transparent',
                    color: settings.theme === opt.id ? 'var(--pen-blue)' : 'var(--ink)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Language & Numerals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="font-semibold block">{t.languageLabel}</label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'ar', label: 'العربية' },
                    { id: 'en', label: 'English' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeSettings({ language: opt.id })}
                    className="px-3 py-2 rounded-md border text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: settings.language === opt.id ? 'var(--pen-blue)' : 'var(--rules)',
                      backgroundColor: settings.language === opt.id ? 'var(--surface-active)' : 'transparent',
                      color: settings.language === opt.id ? 'var(--pen-blue)' : 'var(--ink)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="font-semibold block">{t.numeralsLabel}</label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'western', label: t.numeralsWestern },
                    { id: 'arabic', label: t.numeralsArabic },
                  ] as Array<{ id: NumeralSystem; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeSettings({ numerals: opt.id })}
                    className="px-2 py-2 rounded-md border text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: settings.numerals === opt.id ? 'var(--pen-blue)' : 'var(--rules)',
                      backgroundColor: settings.numerals === opt.id ? 'var(--surface-active)' : 'transparent',
                      color: settings.numerals === opt.id ? 'var(--pen-blue)' : 'var(--ink)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Speech Language */}
          <div className="space-y-2">
            <label className="font-semibold block" htmlFor="speech-lang-select">
              {t.speechLangLabel}
            </label>
            <select
              id="speech-lang-select"
              value={settings.speechLang}
              onChange={(e) => onChangeSettings({ speechLang: e.target.value as SpeechLang })}
              className="w-full px-3 py-2 text-xs rounded-md border bg-transparent"
              style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
            >
              <option value="device">Device default</option>
              <option value="ar-EG">العربية (مصر) ar-EG</option>
              <option value="ar-SA">العربية (السعودية) ar-SA</option>
              <option value="en-US">English (US) en-US</option>
            </select>
          </div>

          {/* AI & Privacy */}
          <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--rules)' }}>
            <h3 className="font-semibold">{t.aiPrivacyLabel}</h3>
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-medium text-xs">{t.aiEnabledLabel}</div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
                  {t.aiEnabledDesc}
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.aiEnabled}
                onChange={(e) => onChangeSettings({ aiEnabled: e.target.checked })}
                className="h-4 w-4 mt-0.5 accent-[#2F3FE4] cursor-pointer shrink-0"
              />
            </label>
            <p className="text-xs leading-5" style={{ color: 'var(--muted)' }}>
              {t.paidStudioNote}
            </p>
          </div>

          {/* Google Keep */}
          <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--rules)' }}>
            <h3 className="font-semibold">{t.keepSectionTitle}</h3>
            <p className="text-xs leading-5" style={{ color: 'var(--muted)' }}>
              {t.keepEnterpriseNote}
            </p>
            <label
              className="inline-flex items-center gap-2 px-3 py-2 rounded-md border text-xs font-medium cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t.importKeep}</span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readJsonFile(f, onImportKeep);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {/* Data & Backup */}
          <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--rules)' }}>
            <h3 className="font-semibold">{t.dataBackupLabel}</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportMd}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium cursor-pointer hover:opacity-80"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{t.exportMd}</span>
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium cursor-pointer hover:opacity-80"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>{t.exportJson}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setTimeout(() => window.print(), 150);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium cursor-pointer hover:opacity-80"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t.printPdf}</span>
              </button>
              <label
                className="flex items-center gap-1.5 px-3 py-2 rounded-md border text-xs font-medium cursor-pointer hover:opacity-80"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.importBackup}</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) readJsonFile(f, onImportBackup);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* PWA Install */}
          {!isInstalled && (isInstallable || isIOS) && (
            <div className="pt-4 border-t space-y-2" style={{ borderColor: 'var(--rules)' }}>
              {isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
                >
                  <Download className="w-4 h-4" />
                  <span>{t.installApp}</span>
                </button>
              ) : (
                <p className="text-xs leading-5" style={{ color: 'var(--muted)' }}>
                  <strong>{t.installIosTitle}:</strong> {t.installIosBody}
                </p>
              )}
            </div>
          )}

          {/* Danger Zone: Delete all data */}
          <div className="pt-4 border-t" style={{ borderColor: 'var(--rules)' }}>
            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:underline"
                style={{ color: 'var(--margin-red)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.deleteAllData}</span>
              </button>
            ) : (
              <div
                className="p-3 rounded-md border space-y-2"
                style={{ borderColor: 'var(--margin-red)', backgroundColor: 'rgba(229,86,107,0.08)' }}
              >
                <p className="text-xs leading-5">{t.deleteAllConfirm}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmWipe(false)}
                    className="px-3 py-1.5 rounded border text-xs cursor-pointer"
                    style={{ borderColor: 'var(--rules)' }}
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteAll();
                      setConfirmWipe(false);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded text-xs text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--margin-red)' }}
                  >
                    {t.deleteAllData}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
