'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Plus, Paperclip, X, Sparkles, Mic, Square, Trash2, Globe, Database } from 'lucide-react';
import { notify } from '@/components/Feedback';
import type { WebSearchMode } from '@/types/business';

interface ChatComposerProps {
  message: string;
  isLoading: boolean;
  isDarkMode: boolean;
  isAuthenticated: boolean;
  attachedFile: File | null;
  attachedFilePreview: string | null;
  webSearchMode?: WebSearchMode;
  onWebSearchModeChange?: (mode: WebSearchMode) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onMessageChange: (value: string) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachedFile: () => void;
  onSubmit: () => void;
  onStopGeneration?: () => void;
  onSubmitAudio?: (audioFile: File) => void;
  onOpenAuth?: (initialMode?: 'login' | 'register') => void;
}

const MAX_ATTACHMENT_BYTES = 4.5 * 1024 * 1024;

export const ChatComposer: React.FC<ChatComposerProps> = ({
  message,
  isLoading,
  isDarkMode,
  isAuthenticated,
  attachedFile,
  attachedFilePreview,
  webSearchMode = 'auto',
  onWebSearchModeChange,
  fileInputRef,
  textareaRef,
  onMessageChange,
  onFileUpload,
  onRemoveAttachedFile,
  onSubmit,
  onStopGeneration,
  onSubmitAudio,
  onOpenAuth,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef(false);

  const cleanupRecording = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setIsRecording(false);
    setRecordingSec(0);
  };

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      cleanupRecording();
    };
  }, []);

  const handleOpenFilePicker = () => {
    if (!isAuthenticated) {
      onOpenAuth?.('login');
      return;
    }
    if (isLoading) return;
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isSupportedType =
      file.type.startsWith('image/') ||
      file.type === 'application/pdf' ||
      file.type === 'text/plain' ||
      file.type === 'text/csv' ||
      file.type === 'text/tab-separated-values' ||
      file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.type === 'application/vnd.ms-excel' ||
      file.type === 'application/vnd.oasis.opendocument.spreadsheet' ||
      lowerName.endsWith('.pdf') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.tsv') ||
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.ods');

    if (!isSupportedType) {
      notify('Formato não suportado. Envie imagem, PDF, Excel (.xlsx/.xls/.ods), CSV ou TXT.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      notify('O ficheiro excede o limite de 4,5 MB. Reduza o tamanho antes de anexar.');
      e.target.value = '';
      return;
    }

    onFileUpload(e);
    e.target.value = '';
  };

  const handleStartRecording = async () => {
    if (!isAuthenticated) {
      onOpenAuth?.('login');
      return;
    }
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notify('O seu navegador não suporta gravação de voz.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedMime = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      cancelRecordingRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const shouldCancel = cancelRecordingRef.current;
        const mime = recorder.mimeType || supportedMime || 'audio/webm';
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        cleanupRecording();

        if (!shouldCancel && blob.size > 0 && onSubmitAudio) {
          const audioFile = new File([blob], `voz-${Date.now()}.${ext}`, { type: mime });
          onSubmitAudio(audioFile);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);

      timerRef.current = window.setInterval(() => {
        setRecordingSec((s) => {
          if (s >= 119) {
            recorder.stop();
            return 120;
          }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      cleanupRecording();
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        notify('Nenhum microfone foi detetado neste dispositivo.');
      } else {
        notify('Permissão de microfone negada ou bloqueada pelo navegador.');
      }
    }
  };

  const handleStopAndSendRecording = () => {
    cancelRecordingRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecording();
    }
  };

  const handleCancelRecording = () => {
    cancelRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecording();
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const canSubmit = (Boolean(message.trim()) || Boolean(attachedFile)) && !isLoading;

  return (
    <div className="shrink-0 w-full max-w-3xl mx-auto px-3 sm:px-6 pb-3 sm:pb-5 pt-1.5">
      {!isAuthenticated && (
        <div className="mb-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-medium">
              Inicie sessão para conversar com o assistente e registar comandos.
            </span>
          </div>
          {onOpenAuth && (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold px-3 py-1.5 rounded-lg text-xs transition-colors shrink-0 focus-visible:outline-none"
            >
              Entrar
            </button>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) onSubmit();
        }}
        className={`flex flex-col rounded-[26px] border transition-[border-color,box-shadow] duration-150 px-3.5 py-2.5 gap-1.5 ${
          isDarkMode
            ? 'bg-[#2f2f2f] border-white/10 focus-within:border-white/25 text-zinc-100 shadow-[0_2px_14px_rgba(0,0,0,0.28)]'
            : 'bg-white border-zinc-200 focus-within:border-zinc-400 text-zinc-900 shadow-[0_2px_12px_rgba(0,0,0,0.06)]'
        }`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileInputChange}
          className="hidden"
          accept="image/*,.pdf,.txt,.csv,.tsv,.xlsx,.xls,.ods"
        />

        {attachedFile && (
          <div className="relative inline-block self-start pt-0.5 pb-1 group">
            {attachedFilePreview ? (
              <div className="relative rounded-2xl overflow-hidden border border-zinc-200 dark:border-white/15 bg-zinc-50 dark:bg-[#212121] max-w-[180px] max-h-[140px] p-1">
                <img
                  src={attachedFilePreview}
                  alt="Pré-visualização do anexo"
                  className="w-auto h-auto max-w-full max-h-[130px] object-contain rounded-xl mx-auto"
                />
                <button
                  type="button"
                  onClick={onRemoveAttachedFile}
                  className="absolute top-1.5 right-1.5 p-1 bg-black/75 hover:bg-black text-white rounded-full transition-colors focus-visible:outline-none"
                  title="Remover imagem"
                  aria-label="Remover imagem"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-100 dark:bg-[#212121] text-zinc-700 dark:text-zinc-200 text-xs font-medium">
                <Paperclip className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[180px]">{attachedFile.name}</span>
                <button
                  type="button"
                  onClick={onRemoveAttachedFile}
                  className="hover:text-rose-500 transition-colors p-0.5 focus-visible:outline-none"
                  aria-label="Remover ficheiro"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {isRecording ? (
          <div className="flex items-center justify-between gap-3 py-1.5 px-1">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400 font-medium text-sm tabular-nums">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              <span>Gravando áudio · {formatDuration(recordingSec)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelRecording}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-zinc-100 dark:bg-white/10 text-zinc-700 dark:text-zinc-200 text-xs font-medium hover:bg-zinc-200 dark:hover:bg-white/15 transition-colors focus-visible:outline-none"
                title="Descartar gravação"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Descartar</span>
              </button>
              <button
                type="button"
                onClick={handleStopAndSendRecording}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-medium transition-colors focus-visible:outline-none"
                title="Enviar áudio"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Enviar áudio</span>
              </button>
            </div>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            value={message}
            onChange={(e) => {
              onMessageChange(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (canSubmit) onSubmit();
              }
            }}
            placeholder="Pergunte algo ou dê um comando (ex: vendi 2 águas por M-Pesa)..."
            rows={1}
            className="w-full min-h-[28px] max-h-[160px] overflow-y-auto bg-transparent outline-none focus:outline-none focus-visible:outline-none border-none ring-0 focus:ring-0 text-[15px] sm:text-base leading-6 font-normal placeholder-zinc-400 dark:placeholder-zinc-400 resize-none py-1 px-1.5 text-zinc-900 dark:text-zinc-100"
          />
        )}

        {!isRecording && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                disabled={isLoading}
                onClick={handleOpenFilePicker}
                className="w-9 h-9 rounded-full transition-colors flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 disabled:opacity-40 focus:outline-none focus-visible:outline-none shrink-0"
                title="Anexar foto, PDF, Excel, CSV ou TXT"
                aria-label="Anexar foto, PDF, Excel, CSV ou TXT"
              >
                <Plus className="w-5 h-5" />
              </button>

              {onWebSearchModeChange && (
                <div
                  role="group"
                  aria-label="Modo de pesquisa da IA"
                  className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#232323] p-0.5 text-[11px] font-medium"
                >
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => onWebSearchModeChange('auto')}
                    title="Automático: consulta dados internos e pesquisa na Web apenas quando necessário"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${
                      webSearchMode === 'auto'
                        ? 'bg-white dark:bg-[#333333] text-[#2563eb] dark:text-[#60a5fa] shadow-2xs font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Globe className="w-3 h-3 shrink-0" />
                    <span>Auto</span>
                  </button>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => onWebSearchModeChange('always')}
                    title="Web Ativa: força acesso à pesquisa na Internet para preços e fornecedores"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${
                      webSearchMode === 'always'
                        ? 'bg-[#2563eb] text-white shadow-2xs font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Globe className="w-3 h-3 shrink-0" />
                    <span>Web</span>
                  </button>
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => onWebSearchModeChange('off')}
                    title="Só Loja: desativa pesquisa na Internet e usa apenas dados internos"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors ${
                      webSearchMode === 'off'
                        ? 'bg-white dark:bg-[#333333] text-zinc-900 dark:text-white shadow-2xs font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Database className="w-3 h-3 shrink-0" />
                    <span className="hidden xs:inline sm:inline">Só Loja</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {onSubmitAudio && (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleStartRecording}
                  className="w-9 h-9 rounded-full transition-colors flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/10 disabled:opacity-40 focus:outline-none focus-visible:outline-none"
                  title="Ditar comando ou pergunta por voz"
                  aria-label="Ditar por voz"
                >
                  <Mic className="w-[18px] h-[18px]" />
                </button>
              )}

              {isLoading && onStopGeneration ? (
                <button
                  type="button"
                  onClick={onStopGeneration}
                  className="w-9 h-9 rounded-full bg-zinc-900 hover:bg-zinc-700 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-900 transition-colors flex items-center justify-center shrink-0 focus:outline-none focus-visible:outline-none"
                  title="Parar de enviar"
                  aria-label="Parar de enviar"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-9 h-9 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-zinc-700 dark:disabled:text-zinc-500 text-white transition-colors flex items-center justify-center shrink-0 focus:outline-none focus-visible:outline-none"
                  title="Enviar mensagem"
                  aria-label="Enviar mensagem"
                >
                  <ArrowUp className="w-[18px] h-[18px] stroke-[2.25]" />
                </button>
              )}
            </div>
          </div>
        )}
      </form>

      <p className="hidden sm:block text-center text-[11px] text-zinc-400 dark:text-zinc-500 mt-1.5">
        Aceita texto, voz, fotos de faturas, PDF, Excel, CSV ou link do Google Sheets.
      </p>
    </div>
  );
};
