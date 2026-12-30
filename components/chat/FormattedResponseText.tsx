'use client';

import React, { useState } from 'react';
import {
  Copy,
  Check,
  ChevronRight,
  Package,
  ArrowUpRight,
  ExternalLink,
  RotateCcw,
  Loader2,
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
  onNavigateToProduct?: (productId: string) => void;
  onNavigateToTab?: (tab: ViewTab) => void;
}

export const FormattedResponseText: React.FC<FormattedResponseTextProps> = ({
  text,
  isDarkMode,
  timestamp,
  undoPayload,
  undoStatus,
  onUndo,
  onNavigateToProduct,
  onNavigateToTab,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const lines = text.split('\n');

  const renderInlineContent = (content: string) => {
    const tokenRegex = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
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
      <div className="flex flex-col gap-1 text-[15px] leading-[1.45] text-zinc-800 dark:text-zinc-100 font-normal tabular-nums">
        {lines.map((line, lineIdx) => {
          const trimmed = line.trim();
          if (!trimmed) return null;

          const isBullet =
            trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ');

          if (isBullet) {
            const bulletContent = trimmed.replace(/^[•\-*]\s*/, '');
            return (
              <div key={lineIdx} className="flex items-start gap-2">
                <span className="mt-[8px] shrink-0 w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500" />
                <div className="flex-1 text-[15px] leading-[1.45]">
                  {renderInlineContent(bulletContent)}
                </div>
              </div>
            );
          }

          const numberedMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
          if (numberedMatch) {
            return (
              <div key={lineIdx} className="flex items-start gap-2">
                <span className="shrink-0 font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
                  {numberedMatch[1]}
                </span>
                <div className="flex-1 text-[15px] leading-[1.45]">
                  {renderInlineContent(numberedMatch[2])}
                </div>
              </div>
            );
          }

          if (
            trimmed.startsWith('#') ||
            (trimmed.startsWith('**') && trimmed.endsWith('**') && trimmed.length < 70)
          ) {
            const headerText = trimmed.replace(/^#+\s*/, '').replace(/^\*\*/, '').replace(/\*\*$/, '');
            return (
              <h4
                key={lineIdx}
                className={`text-[15px] sm:text-base font-semibold tracking-tight leading-snug ${
                  lineIdx > 0 ? 'mt-1.5' : ''
                } ${isDarkMode ? 'text-white' : 'text-zinc-950'}`}
              >
                {headerText}
              </h4>
            );
          }

          return (
            <p key={lineIdx} className="text-[15px] leading-[1.45]">
              {renderInlineContent(trimmed)}
            </p>
          );
        })}
      </div>

      {/* Unified subtle action bar below AI prose */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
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
