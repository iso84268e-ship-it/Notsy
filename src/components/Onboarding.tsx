import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Globe } from 'lucide-react';
import type { LanguageCode } from '../types/notsy';
import type { Translations } from '../i18n/translations';
import { NotsyLogo } from './NotsyLogo';

interface OnboardingProps {
  t: Translations;
  lang: LanguageCode;
  onToggleLang: () => void;
  onFinish: () => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({
  t,
  lang,
  onToggleLang,
  onFinish,
}) => {
  const [step, setStep] = useState(0);
  const current = t.onboarding[step];
  const isLast = step === t.onboarding.length - 1;
  const NextIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6"
      style={{ backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
    >
      <div className="w-full max-w-lg border rounded-lg overflow-hidden" style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)' }}>
        <div
          className="flex items-center justify-between px-6 py-4 border-b"
          style={{ borderColor: 'var(--rules)' }}
        >
          <div className="flex items-center gap-2.5">
            <NotsyLogo size={28} />
            <span className="font-notebook-title text-xl font-bold leading-none">
              {t.appName}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleLang}
              className="flex items-center gap-1.5 text-sm px-2.5 py-1.5 rounded-md cursor-pointer transition-colors hover:opacity-80"
              style={{ color: 'var(--muted)' }}
              aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              <Globe className="w-4 h-4" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>
            <button
              type="button"
              onClick={onFinish}
              className="text-sm font-medium px-2.5 py-1.5 rounded-md cursor-pointer hover:underline"
              style={{ color: 'var(--muted)' }}
            >
              {t.skip}
            </button>
          </div>
        </div>

        {/* Ruled notebook preview inside onboarding */}
        <div className="relative flex min-h-[260px]">
          <div
            className="w-14 shrink-0 flex flex-col items-center pt-6 select-none border-e"
            style={{ borderColor: 'var(--margin-line)', color: 'var(--margin-red)' }}
            dir="ltr"
          >
            <span className="text-lg font-semibold tabular-nums leading-tight">
              {step + 1}
            </span>
            <span className="text-xs opacity-80 tabular-nums">/ 3</span>
          </div>
          <div className="flex-1 ruled-paper px-6 py-6 flex flex-col justify-between">
            <div>
              <h1
                className="font-notebook-title text-2xl sm:text-3xl font-bold mb-4 leading-snug"
                style={{ color: 'var(--ink)' }}
              >
                {current.title}
              </h1>
              <p className="text-base leading-8" style={{ color: 'var(--ink)' }}>
                {step === 1 ? (
                  <span className="marker-highlight-animate">{current.body}</span>
                ) : (
                  current.body
                )}
              </p>
            </div>

            <div className="pt-6 text-sm" style={{ color: 'var(--muted)' }}>
              {t.tagline}
            </div>
          </div>
        </div>

        <div
          className="flex items-center justify-between px-6 py-4 border-t"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          <div className="flex items-center gap-2" aria-label={`Step ${step + 1} of 3`}>
            {t.onboarding.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setStep(i)}
                aria-label={`Go to step ${i + 1}`}
                className="h-2 rounded-full transition-all cursor-pointer"
                style={{
                  width: i === step ? 24 : 8,
                  backgroundColor: i === step ? 'var(--pen-blue)' : 'var(--rules)',
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => (isLast ? onFinish() : setStep((s) => s + 1))}
            className="flex items-center gap-2 px-5 py-2.5 rounded-md text-sm font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
          >
            <span>{isLast ? t.startWriting : t.next}</span>
            <NextIcon className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
