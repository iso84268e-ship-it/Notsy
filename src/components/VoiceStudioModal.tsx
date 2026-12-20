import React, { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { LanguageCode, SpeechLang } from '../types/notsy';
import type { Translations } from '../i18n/translations';
import { runNoteAction, transcribeAudioFile } from '../services/api';

type VoiceTab = 'dictate' | 'liveChat' | 'liveTranslate' | 'uploadAudio';

interface VoiceStudioModalProps {
  open: boolean;
  t: Translations;
  lang: LanguageCode;
  speechLang: SpeechLang;
  hasActiveNote: boolean;
  onChangeSpeechLang: (l: SpeechLang) => void;
  onInsertText: (text: string) => void;
  onCreateNote: (text: string, title?: string) => void;
  onClose: () => void;
}

function pcmFloatToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export const VoiceStudioModal: React.FC<VoiceStudioModalProps> = ({
  open,
  t,
  lang,
  speechLang,
  hasActiveNote,
  onChangeSpeechLang,
  onInsertText,
  onCreateNote,
  onClose,
}) => {
  const [tab, setTab] = useState<VoiceTab>('dictate');
  const [isRecording, setIsRecording] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');
  const [outputTranscript, setOutputTranscript] = useState('');
  const [targetLang, setTargetLang] = useState(lang === 'ar' ? 'en' : 'ar');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  const stopSession = () => {
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore
    }
    speechRecRef.current = null;

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;
    setIsRecording(false);
    setInterim('');
  };

  useEffect(() => {
    if (!open) stopSession();
    return () => stopSession();
  }, [open]);

  if (!open) return null;

  const schedulePcm24k = (base64: string) => {
    let ctx = outputCtxRef.current;
    if (!ctx) {
      ctx = new AudioContext({ sampleRate: 24000 });
      outputCtxRef.current = ctx;
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 0x8000;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(src);
    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
    };
  };

  const clearAudioQueue = () => {
    activeSourcesRef.current.forEach((s) => {
      try {
        s.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;
  };

  const startLiveBridge = async (mode: 'transcribe' | 'voice' | 'translate') => {
    setErrorMsg(null);
    setInterim('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        mode,
        lang: speechLang,
        target: targetLang,
      });
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${qs.toString()}`);
      wsRef.current = ws;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      if (mode !== 'transcribe') {
        outputCtxRef.current = new AudioContext({ sampleRate: 24000 });
      }

      ws.onopen = () => {
        setIsRecording(true);
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;
        processor.onaudioprocess = (e) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const b64 = pcmFloatToBase64(e.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ audio: b64 }));
        };
        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            transcript?: string;
            interimTranscript?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            audio?: string;
            interrupted?: boolean;
            error?: string;
          };
          if (msg.error) {
            setErrorMsg(msg.error);
            stopSession();
            return;
          }
          if (msg.interimTranscript) setInterim(msg.interimTranscript);
          if (msg.transcript) {
            setTranscript((prev) => `${prev}${prev ? ' ' : ''}${msg.transcript}`.trim());
            setInterim('');
          }
          if (msg.inputTranscript) {
            setTranscript((prev) => `${prev}${prev ? ' ' : ''}${msg.inputTranscript}`.trim());
          }
          if (msg.outputTranscript) {
            setOutputTranscript((prev) => `${prev}${prev ? ' ' : ''}${msg.outputTranscript}`.trim());
          }
          if (msg.audio) schedulePcm24k(msg.audio);
          if (msg.interrupted) clearAudioQueue();
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        if (mode === 'transcribe') {
          stopSession();
          startNativeSpeechFallback();
        } else {
          setErrorMsg(
            lang === 'ar'
              ? 'تعذر الاتصال بخدمة الصوت المباشر. تأكد من الاتصال بالإنترنت وإعداد المفتاح.'
              : 'Could not connect to the live audio bridge. Please check your connection.'
          );
          stopSession();
        }
      };

      ws.onclose = () => {
        setIsRecording(false);
      };
    } catch (err) {
      if (mode === 'transcribe') {
        startNativeSpeechFallback();
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'الرجاء السماح بالوصول إلى الميكروفون.'
            : 'Please allow microphone access.'
      );
      stopSession();
    }
  };

  const startNativeSpeechFallback = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: {
          resultIndex: number;
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: (e: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (e: {
          resultIndex: number;
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: (e: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setErrorMsg(
        lang === 'ar'
          ? 'المتصفح لا يدعم الإملاء المباشر هنا. يمكنك رفع ملف صوتي من تبويب «رفع ملف صوتي».'
          : 'Live dictation is unavailable in this browser. Try uploading an audio file instead.'
      );
      return;
    }

    const rec = new Rec();
    rec.lang = speechLang === 'device' ? navigator.language || 'ar-EG' : speechLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interimBuf = '';
      let finalBuf = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const chunk = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalBuf += chunk + ' ';
        else interimBuf += chunk;
      }
      if (finalBuf.trim()) {
        setTranscript((prev) => `${prev}${prev ? ' ' : ''}${finalBuf.trim()}`);
      }
      setInterim(interimBuf);
    };
    rec.onerror = (e) => {
      setErrorMsg(`Speech recognition: ${e.error}`);
      setIsRecording(false);
    };
    rec.onend = () => {
      setIsRecording(false);
      setInterim('');
    };
    speechRecRef.current = rec;
    rec.start();
    setIsRecording(true);
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setIsBusy(true);
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Failed to read audio file.'));
        reader.readAsDataURL(file);
      });
      const res = await transcribeAudioFile(base64, file.type || 'audio/mp3', speechLang);
      setTranscript((prev) => `${prev}${prev ? '\n' : ''}${res.transcript}`.trim());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Audio transcription failed.');
    } finally {
      setIsBusy(false);
      e.target.value = '';
    }
  };

  const handleCleanUp = async () => {
    if (!transcript.trim()) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await runNoteAction('cleanup', transcript, lang);
      setTranscript(res.content);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Clean up failed.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleMic = () => {
    if (isRecording) {
      stopSession();
      return;
    }
    if (tab === 'dictate') startLiveBridge('transcribe');
    else if (tab === 'liveChat') startLiveBridge('voice');
    else if (tab === 'liveTranslate') startLiveBridge('translate');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={t.voiceStudio}
    >
      <div
        className="w-full max-w-xl rounded-lg border overflow-hidden flex flex-col max-h-[90vh]"
        style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: 'var(--rules)' }}
        >
          <div className="flex items-center gap-2">
            <Mic className="w-5 h-5" style={{ color: 'var(--pen-blue)' }} />
            <h2 className="font-notebook-title text-xl font-bold">{t.voiceStudio}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSession();
              onClose();
            }}
            aria-label={t.close}
            className="p-2 rounded-md cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          className="flex items-center gap-1 p-2 border-b overflow-x-auto"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          {(
            [
              { id: 'dictate', label: t.voiceTabs.dictate, icon: Mic },
              { id: 'liveChat', label: t.voiceTabs.liveChat, icon: Volume2 },
              { id: 'liveTranslate', label: t.voiceTabs.liveTranslate, icon: Languages },
              { id: 'uploadAudio', label: t.voiceTabs.uploadAudio, icon: Upload },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                stopSession();
                setErrorMsg(null);
                setTab(id);
              }}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: tab === id ? 'var(--paper)' : 'transparent',
                color: tab === id ? 'var(--pen-blue)' : 'var(--muted)',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto notebook-scroll space-y-4">
          {/* Language Picker */}
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              {t.speechLangLabel}
            </label>
            <select
              value={speechLang}
              onChange={(e) => onChangeSpeechLang(e.target.value as SpeechLang)}
              className="text-xs px-2.5 py-1.5 rounded border bg-transparent"
              style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
            >
              <option value="device">Device default</option>
              <option value="ar-EG">العربية (مصر) ar-EG</option>
              <option value="ar-SA">العربية (السعودية) ar-SA</option>
              <option value="en-US">English (US) en-US</option>
            </select>

            {tab === 'liveTranslate' && (
              <>
                <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                  {t.targetLangLabel}
                </label>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded border bg-transparent"
                  style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
                >
                  <option value="en">English (en)</option>
                  <option value="ar">العربية (ar)</option>
                  <option value="fr">Français (fr)</option>
                  <option value="es">Español (es)</option>
                  <option value="de">Deutsch (de)</option>
                </select>
              </>
            )}
          </div>

          {errorMsg && (
            <div
              className="p-3 rounded-md border text-xs"
              style={{ borderColor: 'var(--margin-red)', backgroundColor: 'rgba(229,86,107,0.08)' }}
              role="alert"
            >
              {errorMsg}
            </div>
          )}

          {/* Primary Mic / Upload Control */}
          {tab === 'uploadAudio' ? (
            <label
              className="flex flex-col items-center justify-center p-8 border border-dashed rounded-md cursor-pointer text-center hover:opacity-80"
              style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
            >
              {isBusy ? (
                <Loader2 className="w-7 h-7 animate-spin mb-2" style={{ color: 'var(--pen-blue)' }} />
              ) : (
                <Upload className="w-7 h-7 mb-2" style={{ color: 'var(--pen-blue)' }} />
              )}
              <span className="text-sm font-medium">{t.voiceTabs.uploadAudio}</span>
              <span className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
                MP3, WAV, M4A, WebM (max 15 MB)
              </span>
              <input
                type="file"
                accept="audio/*"
                className="sr-only"
                onChange={handleAudioUpload}
                disabled={isBusy}
              />
            </label>
          ) : (
            <div className="flex flex-col items-center justify-center py-4 gap-3">
              <button
                type="button"
                onClick={handleToggleMic}
                className="w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: isRecording ? 'var(--margin-red)' : 'var(--pen-blue)',
                  color: 'var(--cta-text)',
                }}
                aria-label={isRecording ? t.stopMic : t.startMic}
              >
                {isRecording ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
              </button>
              <span className="text-sm font-medium">
                {isRecording ? t.listening : t.startMic}
              </span>
            </div>
          )}

          {/* Transcript Composer */}
          <div>
            <textarea
              value={`${transcript}${interim ? `${transcript ? ' ' : ''}${interim}` : ''}`}
              onChange={(e) => {
                setInterim('');
                setTranscript(e.target.value);
              }}
              dir="auto"
              rows={5}
              placeholder={
                lang === 'ar'
                  ? 'سيظهر النص هنا أثناء التحدث...'
                  : 'Your live transcript will appear here...'
              }
              className="w-full ruled-paper-textarea px-3 py-1 rounded border text-sm focus:outline-none"
              style={{ borderColor: 'var(--rules)', color: 'var(--ink)' }}
            />
          </div>

          {/* Live Voice / Translate Output Transcript */}
          {(tab === 'liveChat' || tab === 'liveTranslate') && outputTranscript && (
            <div
              className="p-3 rounded-md border text-sm leading-6"
              style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
              dir="auto"
            >
              <div className="text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>
                {tab === 'liveTranslate' ? t.targetLangLabel : t.appName}
              </div>
              {outputTranscript}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t"
          style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper-alt)' }}
        >
          <button
            type="button"
            onClick={handleCleanUp}
            disabled={isBusy || !transcript.trim()}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
          >
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eraser className="w-3.5 h-3.5" />}
            <span>{t.cleanUpTranscript}</span>
          </button>

          <div className="flex items-center gap-2">
            {hasActiveNote && (
              <button
                type="button"
                disabled={!transcript.trim()}
                onClick={() => {
                  onInsertText(transcript.trim());
                  stopSession();
                  onClose();
                }}
                className="px-3 py-2 text-xs font-medium rounded-md border cursor-pointer disabled:opacity-40"
                style={{ borderColor: 'var(--rules)', backgroundColor: 'var(--paper)', color: 'var(--ink)' }}
              >
                {t.insertIntoNote}
              </button>
            )}
            <button
              type="button"
              disabled={!transcript.trim()}
              onClick={() => {
                const combined = outputTranscript
                  ? `${transcript.trim()}\n\n---\n${outputTranscript.trim()}`
                  : transcript.trim();
                onCreateNote(combined);
                stopSession();
                onClose();
              }}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: 'var(--pen-blue)', color: 'var(--cta-text)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.createNoteFromTranscript}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
