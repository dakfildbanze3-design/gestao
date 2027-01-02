'use client';

import React, { useState } from 'react';
import {
  Copy,
  Check,
  Mic,
  Paperclip,
  Bot,
  Loader2,
  Package,
  DollarSign,
  TrendingDown,
  BarChart3,
  FileSpreadsheet,
  Download,
  Pencil,
  X,
  Globe,
  ExternalLink,
  Calendar,
  AlertTriangle,
  Database,
} from 'lucide-react';
import { supabaseService } from '@/lib/supabaseService';
import { ChatMessage, ChatSession } from '@/lib/memoryService';
import { ActionUndoPayload, GeneratedSpreadsheetFile, StagedAIAction, ViewTab } from '@/types/business';
import { FormattedResponseText } from './FormattedResponseText';
import { ActionPreviewCard } from './ActionPreviewCard';
import { getOneWordStatus } from './chatUtils';

function escapeChatCsvCell(val: unknown): string {
  const raw = String(val ?? '');
  const trimmed = raw.trimStart();
  const isNumeric = /^-?\d+(?:\.\d+)?$/.test(trimmed);
  const safe = !isNumeric && /^[=+\-@\t\r]/.test(trimmed) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function downloadGeneratedXlsx(sheet: GeneratedSpreadsheetFile) {
  try {
    const token = await supabaseService.getAccessToken();
    if (!token) {
      downloadGeneratedCsv(sheet);
      return;
    }
    const res = await fetch('/api/sheets/export', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        fileName: sheet.fileName,
        sheetName: sheet.sheetName,
        headers: sheet.headers,
        rows: sheet.rows,
      }),
    });
    if (!res.ok) {
      downloadGeneratedCsv(sheet);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sheet.fileName.endsWith('.xlsx') ? sheet.fileName : `${sheet.fileName}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch {
    downloadGeneratedCsv(sheet);
  }
}

function downloadGeneratedCsv(sheet: GeneratedSpreadsheetFile) {
  const headerLine = sheet.headers.map(escapeChatCsvCell).join(';');
  const rowLines = sheet.rows.map((r) => r.map(escapeChatCsvCell).join(';'));
  const csv = '\uFEFF' + [headerLine, ...rowLines].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sheet.fileName.replace(/\.xlsx$/i, '') + '.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface ChatMessageListProps {
  messages: ChatMessage[];
  sessions: ChatSession[];
  isLoading: boolean;
  streamingStatus?: string | null;
  streamingText?: string;
  isDarkMode: boolean;
  copiedMsgId: string | null;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  onSelectSession?: (session: ChatSession) => void;
  onSelectStarterPrompt?: (prompt: string) => void;
  onCopyUserMsg: (text: string, imagePreview?: string, msgId?: string) => void;
  onPreviewImage?: (imageUrl: string) => void;
  onNavigateToProduct: (prodId: string) => void;
  onNavigateToTab?: (tab: ViewTab) => void;
  onConfirmActions?: (msgId: string, selectedActions: StagedAIAction[]) => Promise<void> | void;
  onCancelActions?: (msgId: string) => void;
  onPickCandidate?: (msgId: string, action: StagedAIAction) => Promise<void> | void;
  onUndoAction?: (msgId: string, undoPayload: ActionUndoPayload) => Promise<void> | void;
  onEditUserMessage?: (msgId: string, newText: string) => Promise<void> | void;
  onRegenerateMessage?: (msgId: string) => Promise<void> | void;
}

const STARTER_PROMPTS = [
  {
    id: 'sale',
    icon: DollarSign,
    title: 'Registar venda',
    subtitle: 'Abater do estoque e lançar entrada no caixa',
    prompt: 'Regista uma venda indicando produto, quantidade e forma de pagamento.',
  },
  {
    id: 'stock',
    icon: Package,
    title: 'Ver estoque baixo',
    subtitle: 'Listar produtos que precisam de reposição',
    prompt: 'Quais produtos estão com estoque baixo ou esgotados neste momento?',
  },
  {
    id: 'expense',
    icon: TrendingDown,
    title: 'Registar despesa',
    subtitle: 'Lançar pagamento, compra ou conta fixa',
    prompt: 'Quero registar uma nova despesa no meu negócio.',
  },
  {
    id: 'summary',
    icon: BarChart3,
    title: 'Resumo financeiro',
    subtitle: 'Ver vendas, despesas, lucros e dívidas',
    prompt: 'Faz um resumo rápido das minhas vendas, despesas, lucro e dívidas pendentes.',
  },
];

export const ChatMessageList: React.FC<ChatMessageListProps> = ({
  messages,
  isLoading,
  streamingStatus,
  streamingText,
  isDarkMode,
  copiedMsgId,
  messagesEndRef,
  onSelectStarterPrompt,
  onCopyUserMsg,
  onPreviewImage,
  onNavigateToProduct,
  onNavigateToTab,
  onConfirmActions,
  onCancelActions,
  onPickCandidate,
  onUndoAction,
  onEditUserMessage,
  onRegenerateMessage,
}) => {
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  if (messages.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-2xl flex flex-col items-center text-center gap-5 py-6">
          <div className="flex flex-col items-center gap-2.5">
            <div className="w-11 h-11 rounded-full border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#2a2a2a] flex items-center justify-center shadow-2xs">
              <Bot className="w-5 h-5 text-zinc-800 dark:text-zinc-100" />
            </div>
            <h2 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-zinc-900 dark:text-white text-balance">
              Como posso ajudar o seu negócio?
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-md">
              Analise vendas, lucros e stock reais ou pesquise preços e fornecedores em tempo real por texto, voz, foto ou PDF.
            </p>
          </div>

          {onSelectStarterPrompt && (
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {STARTER_PROMPTS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectStarterPrompt(item.prompt)}
                    className="flex items-start gap-3 p-3.5 rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#2a2a2a]/60 hover:bg-zinc-50 dark:hover:bg-[#2f2f2f] transition-colors text-left focus-visible:outline-none"
                  >
                    <Icon className="w-4 h-4 text-[#2563eb] dark:text-[#60a5fa] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {item.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-1">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-3">
      <div className="max-w-3xl mx-auto w-full flex flex-col gap-3.5">
        {messages.map((msg, msgIndex) => {
          const isEditingThis = editingMsgId === msg.id;
          const isLastAiMessage =
            msg.role === 'ai' &&
            msgIndex === messages.length - 1 &&
            !isLoading;

          return (
          <div
            key={msg.id}
            className={`flex w-full ${
              msg.role === 'user' ? 'justify-end' : 'justify-start'
            }`}
          >
            {msg.role === 'user' ? (
              <div className="group/user flex flex-col items-end gap-0.5 max-w-[85%] sm:max-w-[72%]">
                <div className="bg-[#2563eb] text-white text-[15px] leading-[1.45] px-3.5 py-2 rounded-3xl rounded-br-md shadow-xs w-full">
                  {msg.imagePreview && (
                    <div className={msg.text ? 'mb-1.5' : ''}>
                      <img
                        src={msg.imagePreview}
                        alt="Imagem anexada"
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-[300px] w-auto h-auto rounded-2xl object-contain border border-white/20 cursor-zoom-in"
                        title="Ampliar imagem"
                        onClick={() => onPreviewImage?.(msg.imagePreview!)}
                      />
                    </div>
                  )}
                  {msg.attachmentLabel && !msg.imagePreview && (
                    <div className="inline-flex items-center gap-1.5 mb-1 px-2.5 py-1 rounded-lg bg-white/15 text-xs font-medium text-white">
                      {msg.attachmentLabel.includes('Voz') || msg.attachmentLabel.includes('Áudio') ? (
                        <Mic className="w-3.5 h-3.5" />
                      ) : (
                        <Paperclip className="w-3.5 h-3.5" />
                      )}
                      <span>{msg.attachmentLabel}</span>
                    </div>
                  )}
                  {isEditingThis ? (
                    <div className="flex flex-col gap-2 min-w-[220px] sm:min-w-[300px]">
                      <textarea
                        autoFocus
                        rows={2}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            const clean = editDraft.trim();
                            if (clean && onEditUserMessage) {
                              setEditingMsgId(null);
                              void onEditUserMessage(msg.id, clean);
                            }
                          } else if (e.key === 'Escape') {
                            setEditingMsgId(null);
                          }
                        }}
                        className="w-full rounded-xl bg-white/15 border border-white/30 px-2.5 py-1.5 text-sm text-white placeholder-white/60 outline-none resize-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingMsgId(null)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-medium text-white"
                        >
                          <X className="w-3 h-3" />
                          <span>Cancelar</span>
                        </button>
                        <button
                          type="button"
                          disabled={!editDraft.trim()}
                          onClick={() => {
                            const clean = editDraft.trim();
                            if (clean && onEditUserMessage) {
                              setEditingMsgId(null);
                              void onEditUserMessage(msg.id, clean);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#2563eb] hover:bg-blue-50 text-xs font-semibold disabled:opacity-50"
                        >
                          <Check className="w-3 h-3" />
                          <span>Reenviar</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    msg.text && <p className="whitespace-pre-wrap text-left">{msg.text}</p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 text-[11px] text-zinc-400 dark:text-zinc-500 px-1">
                  {msg.timestamp && <span className="tabular-nums">{msg.timestamp}</span>}
                  {msg.text && !isEditingThis && onEditUserMessage && !isLoading && !msg.imagePreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsgId(msg.id);
                        setEditDraft(msg.text);
                      }}
                      className="inline-flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors p-0.5 focus-visible:outline-none"
                      title="Editar e reenviar mensagem"
                      aria-label="Editar e reenviar mensagem"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {msg.text && (
                    <button
                      type="button"
                      onClick={() => onCopyUserMsg(msg.text, msg.imagePreview, msg.id)}
                      className="inline-flex items-center gap-1 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors p-0.5 focus-visible:outline-none"
                      title="Copiar mensagem"
                      aria-label="Copiar mensagem"
                    >
                      {copiedMsgId === msg.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">Copiado</span>
                        </>
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 w-full">
                <div className="w-7 h-7 rounded-full border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#2a2a2a] flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-zinc-800 dark:text-zinc-100" />
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  {msg.text && (
                    <FormattedResponseText
                      text={msg.text}
                      isDarkMode={isDarkMode}
                      timestamp={msg.timestamp}
                      undoPayload={msg.undoPayload}
                      undoStatus={msg.undoStatus}
                      onUndo={
                        msg.undoPayload && onUndoAction
                          ? () => onUndoAction(msg.id, msg.undoPayload!)
                          : undefined
                      }
                      onRegenerate={
                        isLastAiMessage && onRegenerateMessage
                          ? () => onRegenerateMessage(msg.id)
                          : undefined
                      }
                      onNavigateToProduct={onNavigateToProduct}
                      onNavigateToTab={onNavigateToTab}
                    />
                  )}

                  {msg.webSearch && msg.webSearch.sources.length > 0 && (
                    <div className="mt-1 p-3 rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50/90 dark:bg-[#262626]/90 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                          <Globe className="w-3.5 h-3.5 text-[#2563eb] dark:text-[#60a5fa]" />
                          <span>Fontes Externas Consultadas ({msg.webSearch.sources.length})</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <Database className="w-3 h-3" />
                          <span>Informação externa separada dos dados da loja</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {msg.webSearch.sources.map((src, sIdx) => {
                          let isSafeLink = false;
                          try {
                            const u = new URL(src.url);
                            isSafeLink = u.protocol === 'https:' || u.protocol === 'http:';
                          } catch {
                            isSafeLink = false;
                          }
                          if (!isSafeLink) return null;

                          return (
                            <a
                              key={`${msg.id}-src-${sIdx}`}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group flex items-start justify-between gap-2 px-2.5 py-2 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-white dark:bg-[#1e1e1e] hover:border-[#2563eb]/50 dark:hover:border-[#60a5fa]/50 transition-colors min-w-0"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate group-hover:text-[#2563eb] dark:group-hover:text-[#60a5fa]">
                                  {src.title || src.domain}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                                  <span className="truncate">{src.domain}</span>
                                  {src.publishedAt && (
                                    <span className="inline-flex items-center gap-1 shrink-0">
                                      <Calendar className="w-3 h-3" />
                                      <span>{src.publishedAt}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                              <ExternalLink className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#2563eb] dark:group-hover:text-[#60a5fa] shrink-0 mt-0.5" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {msg.webSearch &&
                    msg.webSearch.notice &&
                    (msg.webSearch.status === 'no_results' ||
                      msg.webSearch.status === 'failed' ||
                      msg.webSearch.status === 'quota_exceeded') && (
                      <div className="mt-1 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>{msg.webSearch.notice}</span>
                      </div>
                    )}

                  {msg.pendingActions && msg.pendingActions.length > 0 && onConfirmActions && onCancelActions && (
                    <ActionPreviewCard
                      actions={msg.pendingActions}
                      status={msg.actionsStatus}
                      itemStatuses={msg.itemStatuses}
                      reason={msg.confirmationReason}
                      isDarkMode={isDarkMode}
                      onConfirm={(selected) => onConfirmActions(msg.id, selected)}
                      onCancel={() => onCancelActions(msg.id)}
                    />
                  )}

                  {msg.generatedSpreadsheets && msg.generatedSpreadsheets.length > 0 && (
                    <div className="flex flex-col gap-2 mt-1">
                      {msg.generatedSpreadsheets.map((sheet) => (
                        <div
                          key={sheet.id}
                          className="p-3 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                              <FileSpreadsheet className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {sheet.title}
                              </p>
                              <p className="text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                                {sheet.fileName} · {sheet.summary || `${sheet.rows.length} linhas`}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => downloadGeneratedXlsx(sheet)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Excel (.xlsx)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadGeneratedCsv(sheet)}
                              className="px-2.5 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-zinc-900 hover:bg-emerald-50 dark:hover:bg-zinc-800 text-emerald-800 dark:text-emerald-300 text-xs font-semibold transition-colors"
                            >
                              CSV
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.disambiguationCandidates && msg.disambiguationCandidates.length > 0 && onPickCandidate && (
                    <div className="flex flex-wrap gap-1.5 mt-0.5">
                      {msg.disambiguationCandidates.map((cand) => (
                        <button
                          key={cand.action.id}
                          type="button"
                          onClick={() => onPickCandidate(msg.id, cand.action)}
                          className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-white/15 bg-zinc-50 hover:bg-zinc-100 dark:bg-[#2a2a2a] dark:hover:bg-[#333333] text-[#2563eb] dark:text-[#60a5fa] text-xs font-medium transition-colors focus-visible:outline-none"
                        >
                          {cand.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          );
        })}

        {isLoading && (
          <div className="flex items-start gap-2.5 w-full">
            <div className="w-7 h-7 rounded-full border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#2a2a2a] flex items-center justify-center shrink-0 mt-0.5">
              <Bot className="w-4 h-4 text-zinc-800 dark:text-zinc-100" />
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              {streamingText && (
                <FormattedResponseText
                  text={streamingText}
                  isDarkMode={isDarkMode}
                  onNavigateToProduct={onNavigateToProduct}
                  onNavigateToTab={onNavigateToTab}
                />
              )}
              <div className="flex items-center gap-2 py-1 text-sm font-medium text-zinc-600 dark:text-zinc-300">
                <Loader2 className="w-4 h-4 animate-spin text-[#2563eb]" />
                <span>
                  {streamingStatus ||
                    (() => {
                      const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                      return lastUser ? getOneWordStatus(lastUser.text) : 'Processando...';
                    })()}
                </span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
    </div>
  );
};
