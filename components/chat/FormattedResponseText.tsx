'use client';

import React, { useState, useEffect } from 'react';
import {
  Copy,
  Check,
  ChevronRight,
  Package,
  ArrowUpRight,
  ExternalLink,
  RotateCcw,
  Loader2,
  Volume2,
  Square,
  RefreshCw,
} from 'lucide-react';
import type { ActionUndoPayload, ViewTab } from '@/types/business';
import { copyTextToClipboard } from './chatUtils';

interface FormattedResponseTextProps {
  text: string;
  isDarkMode: boolean;
  timestamp?: string;
  undoPayload?: ActionUndoPayload;
  undoStatus?: 'available' | 'reverting' | 'reverted';
  onUndo?: () => void;
  onRegenerate?: () => void;
  onNavigateToProduct?: (productId: string) => void;
  onNavigateToTab?: (tab: ViewTab) => void;
}

type ParsedBlock =
  | { type: 'code'; lang: string; content: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'hr' }
  | { type: 'heading'; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'numbered'; num: string; text: string }
  | { type: 'paragraph'; text: string };

function splitTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return cleaned.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseMarkdownBlocks(rawText: string): ParsedBlock[] {
  const lines = rawText.split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i++;
      }
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    // Markdown table: header row with | followed by separator |---|
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    if (trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      blocks.push({ type: 'bullet', text: trimmed.replace(/^[•\-*]\s*/, '') });
      i++;
      continue;
    }

    const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
    if (numberedMatch) {
      blocks.push({ type: 'numbered', num: numberedMatch[1], text: numberedMatch[2] });
      i++;
      continue;
    }

    if (
      trimmed.startsWith('#') ||
      (trimmed.startsWith('**') && trimmed.endsWith('**') && trimmed.length < 75 && !trimmed.slice(2, -2).includes('**'))
    ) {
      const headerText = trimmed.replace(/^#+\s*/, '').replace(/^\*\*/, '').replace(/\*\*$/, '');
      blocks.push({ type: 'heading', text: headerText });
      i++;
      continue;
    }

    blocks.push({ type: 'paragraph', text: trimmed });
    i++;
  }

  return blocks;
}

function stripMarkdownForSpeech(rawText: string): string {
  return rawText
    .replace(/```[\s\S]*?```/g, ' Bloco de código omitido. ')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s*/gm, '')
    .replace(/[|•*_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const FormattedResponseText: React.FC<FormattedResponseTextProps> = ({
  text,
  isDarkMode,
  timestamp,
  undoPayload,
  undoStatus,
  onUndo,
  onRegenerate,
  onNavigateToProduct,
  onNavigateToTab,
}) => {
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (isSpeaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSpeaking]);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleToggleSpeech = () => {
    if (!speechSupported) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const spokenText = stripMarkdownForSpeech(text);
    if (!spokenText) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText);
    const voices = window.speechSynthesis.getVoices();
    const ptVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('pt-pt')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
    if (ptVoice) utterance.voice = ptVoice;
    utterance.lang = ptVoice?.lang || 'pt-PT';
    utterance.rate = 1.02;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const blocks = parseMarkdownBlocks(text);

  const renderInlineContent = (content: string) => {
    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
    const parts = content.split(tokenRegex);

    return parts.map((part, idx) => {
      if (!part) return null;

      if (part.startsWith('**') && part.endsWith('**')) {
        const inner = part.slice(2, -2);
        return (
          <strong
            key={idx}
            className={`font-semibold ${isDarkMode ? 'text-white' : 'text-zinc-950'}`}
          >
            {inner}
          </strong>
        );
      }

      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        const inner = part.slice(1, -1);
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-white/10 text-zinc-800 dark:text-zinc-200 font-mono text-[13px]"
          >
            {inner}
          </code>
        );
      }

      const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1];
        const target = linkMatch[2].trim();

        if (target.startsWith('product:') || target.startsWith('#product/')) {
          const prodId = target.replace(/^(product:|#product\/)/, '').trim();
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onNavigateToProduct?.(prodId);
              }}
              className="inline-flex items-center gap-1.5 my-0.5 mr-1.5 px-2.5 py-0.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-white/10 dark:hover:bg-white/15 text-[#2563eb] dark:text-[#60a5fa] border border-zinc-200 dark:border-white/10 font-medium text-[13px] transition-colors cursor-pointer group/btn focus-visible:outline-none"
              title={`Ver detalhes de ${label}`}
            >
              <Package className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-70 group-hover/btn:opacity-100 transition-opacity" />
            </button>
          );
        }

        if (target.startsWith('tab:')) {
          const tabName = target.replace(/^tab:/, '').trim() as ViewTab;
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onNavigateToTab?.(tabName);
              }}
              className="inline-flex items-center gap-1 my-0.5 mr-1.5 px-2.5 py-0.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-white/10 dark:hover:bg-white/15 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-white/10 font-medium text-[13px] transition-colors cursor-pointer focus-visible:outline-none"
            >
              <span>{label}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          );
        }

        let safeExternalUrl: string | null = null;
        try {
          const parsedUrl = new URL(target);
          if (parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:') {
            safeExternalUrl = parsedUrl.toString();
          }
        } catch {
          safeExternalUrl = null;
        }

        if (!safeExternalUrl) {
          return (
            <span key={idx} className="font-medium text-zinc-700 dark:text-zinc-300">
              {label}
            </span>
          );
        }

        return (
          <a
            key={idx}
            href={safeExternalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#2563eb] dark:text-[#60a5fa] underline underline-offset-2 font-medium hover:opacity-80 transition-opacity"
          >
            <span>{label}</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        );
      }

      return part;
    });
  };

  return (
    <div className="relative group/msg w-full flex flex-col gap-1">
      <div className="flex flex-col gap-1.5 text-[15px] leading-[1.45] text-zinc-800 dark:text-zinc-100 font-normal tabular-nums">
        {blocks.map((block, bIdx) => {
          if (block.type === 'code') {
            return (
              <div
                key={bIdx}
                className="my-1 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#171717] overflow-hidden"
              >
                {block.lang && (
                  <div className="px-3 py-1 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-white/10 bg-zinc-100/70 dark:bg-white/5">
                    {block.lang}
                  </div>
                )}
                <pre className="p-3 overflow-x-auto text-xs font-mono text-zinc-800 dark:text-zinc-200 leading-relaxed">
                  <code>{block.content}</code>
                </pre>
              </div>
            );
          }

          if (block.type === 'table') {
            return (
              <div
                key={bIdx}
                className="my-1 overflow-x-auto rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#1a1a1a]"
              >
                <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                  <thead>
                    <tr className="bg-zinc-50 dark:bg-white/5 border-b border-zinc-200 dark:border-white/10">
                      {block.headers.map((h, hIdx) => (
                        <th
                          key={hIdx}
                          className="px-3 py-2 font-semibold text-zinc-800 dark:text-zinc-100 whitespace-nowrap"
                        >
                          {renderInlineContent(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="border-b last:border-b-0 border-zinc-100 dark:border-white/5 hover:bg-zinc-50/70 dark:hover:bg-white/[0.03]"
                      >
                        {block.headers.map((_, cIdx) => (
                          <td
                            key={cIdx}
                            className="px-3 py-2 text-zinc-700 dark:text-zinc-300 align-top"
                          >
                            {renderInlineContent(row[cIdx] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          if (block.type === 'hr') {
            return <hr key={bIdx} className="my-1.5 border-zinc-200 dark:border-white/10" />;
          }

          if (block.type === 'bullet') {
            return (
              <div key={bIdx} className="flex items-start gap-2">
                <span className="mt-[8px] shrink-0 w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500" />
                <div className="flex-1 text-[15px] leading-[1.45]">
                  {renderInlineContent(block.text)}
                </div>
              </div>
            );
          }

          if (block.type === 'numbered') {
            return (
              <div key={bIdx} className="flex items-start gap-2">
                <span className="shrink-0 font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
                  {block.num}
                </span>
                <div className="flex-1 text-[15px] leading-[1.45]">
                  {renderInlineContent(block.text)}
                </div>
              </div>
            );
          }

          if (block.type === 'heading') {
            return (
              <h4
                key={bIdx}
                className={`text-[15px] sm:text-base font-semibold tracking-tight leading-snug ${
                  bIdx > 0 ? 'mt-1.5' : ''
                } ${isDarkMode ? 'text-white' : 'text-zinc-950'}`}
              >
                {block.text}
              </h4>
            );
          }

          return (
            <p key={bIdx} className="text-[15px] leading-[1.45]">
              {renderInlineContent(block.text)}
            </p>
          );
        })}
      </div>

      {/* Unified subtle action bar below AI prose */}
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors focus-visible:outline-none"
          title="Copiar resposta"
          aria-label="Copiar resposta"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">Copiado</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Copiar</span>
            </>
          )}
        </button>

        {speechSupported && (
          <button
            type="button"
            onClick={handleToggleSpeech}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors focus-visible:outline-none ${
              isSpeaking
                ? 'text-[#2563eb] dark:text-[#60a5fa] bg-blue-50 dark:bg-blue-950/40 font-medium'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            title={isSpeaking ? 'Parar leitura' : 'Ouvir resposta em voz alta'}
            aria-label={isSpeaking ? 'Parar leitura' : 'Ouvir resposta em voz alta'}
          >
            {isSpeaking ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span className="hidden sm:inline">Parar</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ouvir</span>
              </>
            )}
          </button>
        )}

        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors focus-visible:outline-none"
            title="Regenerar resposta"
            aria-label="Regenerar resposta"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Regenerar</span>
          </button>
        )}

        {undoPayload && onUndo && (
          undoStatus === 'reverted' ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5">
              <Check className="w-3.5 h-3.5" />
              <span>Alteração desfeita</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={undoStatus === 'reverting'}
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors disabled:opacity-50 focus-visible:outline-none"
            >
              {undoStatus === 'reverting' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563eb]" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              )}
              <span>{undoStatus === 'reverting' ? 'Revertendo...' : 'Desfazer alteração'}</span>
            </button>
          )
        )}

        {timestamp && (
          <span className="ml-auto text-[11px] font-normal text-zinc-400 dark:text-zinc-500 tabular-nums">
            {timestamp}
          </span>
        )}
      </div>
    </div>
  );
};
