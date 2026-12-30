'use client';

import React, { useState } from 'react';
import { Search, SquarePen, Trash2, ArrowLeft, PanelLeftClose, X, Check } from 'lucide-react';
import { ChatSession } from '@/lib/memoryService';

interface ChatSidebarProps {
  sessions: ChatSession[];
  currentSessionId: string | null;
  searchQuery: string;
  isSearchOpen: boolean;
  onToggleSearch: () => void;
  onSearchChange: (q: string) => void;
  onNewChat: () => void;
  onSelectSession: (session: ChatSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onBackToDashboard: () => void;
  onCloseSidebar?: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  sessions,
  currentSessionId,
  searchQuery,
  isSearchOpen,
  onToggleSearch,
  onSearchChange,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  onBackToDashboard,
  onCloseSidebar,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="flex flex-col h-full w-full bg-[#f9f9f9] dark:bg-[#171717] text-zinc-900 dark:text-zinc-100 select-none">
      {/* Top Action Row */}
      <div className="flex items-center justify-between gap-1 px-3 h-14 shrink-0">
        {onCloseSidebar ? (
          <button
            type="button"
            onClick={onCloseSidebar}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white transition-colors focus-visible:outline-none"
            title="Recolher barra lateral"
            aria-label="Recolher barra lateral"
          >
            <PanelLeftClose className="w-5 h-5" />
          </button>
        ) : (
          <span className="text-sm font-semibold px-1 text-zinc-800 dark:text-zinc-200">
            Conversas
          </span>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleSearch}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none ${
              isSearchOpen
                ? 'bg-black/10 dark:bg-white/15 text-zinc-900 dark:text-white'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white'
            }`}
            title="Pesquisar conversas"
            aria-label="Pesquisar conversas"
          >
            <Search className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onNewChat}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white transition-colors focus-visible:outline-none"
            title="Nova conversa"
            aria-label="Nova conversa"
          >
            <SquarePen className="w-[18px] h-[18px]" />
          </button>
        </div>
      </div>

      {/* Inline Search Input */}
      {isSearchOpen && (
        <div className="px-3 pb-2.5 shrink-0">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Pesquisar conversas..."
              className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-white dark:bg-[#242424] border border-zinc-200 dark:border-white/10 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none focus:outline-none focus:border-zinc-400 dark:focus:border-white/25"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-white focus-visible:outline-none"
                aria-label="Limpar pesquisa"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sessions List */}
      <div className="flex-1 overflow-y-auto px-2 py-1 flex flex-col gap-0.5 min-h-0">
        <div className="px-2.5 py-1.5 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Histórico
          </span>
          {sessions.length > 0 && (
            <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
              {sessions.length}
            </span>
          )}
        </div>

        {sessions.length === 0 ? (
          <p className="px-3 py-6 text-xs text-zinc-400 dark:text-zinc-500 text-center">
            {searchQuery ? 'Nenhuma conversa encontrada.' : 'Sem conversas guardadas.'}
          </p>
        ) : (
          sessions.map((session) => {
            const isSelected = currentSessionId === session.id;
            const isConfirmingDelete = confirmDeleteId === session.id;
            const msgCount = session.messages ? session.messages.length : 0;

            return (
              <div
                key={session.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setConfirmDeleteId(null);
                  onSelectSession(session);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setConfirmDeleteId(null);
                    onSelectSession(session);
                  }
                }}
                className={`group relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors text-left focus-visible:outline-none ${
                  isSelected
                    ? 'bg-[#e8e8e8] dark:bg-[#2a2a2a] text-zinc-950 dark:text-white'
                    : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className={`text-sm truncate ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                    {session.title || 'Conversa'}
                  </p>
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                    <span>{session.date || 'Hoje'}</span>
                    {msgCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{msgCount} {msgCount === 1 ? 'msg' : 'msgs'}</span>
                      </>
                    )}
                  </div>
                </div>

                {isConfirmingDelete ? (
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(null);
                        onDeleteSession(session.id);
                      }}
                      className="p-1 rounded-md bg-rose-600 text-white hover:bg-rose-700 transition-colors focus-visible:outline-none"
                      title="Confirmar exclusão"
                      aria-label="Confirmar exclusão"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(null);
                      }}
                      className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/10 transition-colors focus-visible:outline-none"
                      title="Cancelar"
                      aria-label="Cancelar exclusão"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmDeleteId(session.id);
                    }}
                    className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-black/5 dark:hover:bg-white/10 transition-opacity opacity-75 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none shrink-0"
                    title="Apagar conversa"
                    aria-label="Apagar conversa"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Back Button */}
      <div className="p-3 border-t border-black/5 dark:border-white/5 shrink-0">
        <button
          type="button"
          onClick={onBackToDashboard}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/5 hover:text-zinc-950 dark:hover:text-white transition-colors whitespace-nowrap focus-visible:outline-none"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Voltar ao Painel</span>
        </button>
      </div>
    </div>
  );
};
