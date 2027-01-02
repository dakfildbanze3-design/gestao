'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { notify } from '@/components/Feedback';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Menu, PanelLeftOpen, SquarePen, Share2, X, Download, Gauge } from 'lucide-react';
import {
  ActionUndoPayload,
  ItemExecutionStatus,
  Product,
  Transaction,
  Debt,
  MyDebt,
  ViewTab,
  StagedAIAction,
  GeneratedSpreadsheetFile,
  WebSearchMeta,
  WebSearchMode,
} from '@/types/business';
import { mergeUndoPayloads, ActionBatchProgress, ActionResult } from '@/lib/actionExecutor';
import { supabaseService } from '@/lib/supabaseService';
import {
  ChatMessage,
  ChatSession,
  LongTermMemory,
  getLongTermMemory,
  saveLongTermMemory,
  summarizeConversationHistory,
} from '@/lib/memoryService';
import type { UserAiUsageSummary } from '@/lib/aiQuotas';
import { ChatSidebar } from './chat/ChatSidebar';
import { ChatMessageList } from './chat/ChatMessageList';
import { ChatComposer } from './chat/ChatComposer';
import { ProactiveInsightsBar } from './chat/ProactiveInsightsBar';
import { AiMemoryQuotaModal } from './chat/AiMemoryQuotaModal';
import { fileToDataUri, copyTextToClipboard } from './chat/chatUtils';
import { getCurrencySymbol, generateId } from '@/lib/utils';

interface ChatViewProps {
  products: Product[];
  transactions: Transaction[];
  debts: Debt[];
  myDebts: MyDebt[];
  currency?: string;
  isDarkMode: boolean;
  onBackToDashboard: () => void;
  onExecuteAIAction?: (
    action: unknown
  ) =>
    | Promise<{ success: boolean; message: string; actionType: string }>
    | { success: boolean; message: string; actionType: string }
    | void;
  onExecuteAIActionBatch?: (
    actions: unknown[],
    onProgress?: (progress: ActionBatchProgress) => void
  ) => Promise<ActionResult[]>;
  onUndoAIAction?: (undo: ActionUndoPayload) => Promise<{ success: boolean; message: string }>;
  user?: {
    id?: string;
    email?: string;
    user_metadata?: { full_name?: string; name?: string };
  } | null;
  onOpenAuth?: (initialMode?: 'login' | 'register') => void;
  onOpenProductDetail?: (product: Product) => void;
  onNavigateToTab?: (tab: ViewTab, highlightedId?: string) => void;
  onOpenPlans?: () => void;
  pendingPrompt?: string | null;
  onConsumePendingPrompt?: () => void;
}

interface ChatApiPayload {
  text?: string;
  actions?: StagedAIAction[];
  requiresConfirmation?: boolean;
  confirmationReason?: string;
  memoryUpdate?: {
    preferences?: string[];
    newFacts?: string[];
    goals?: string[];
    userName?: string;
    businessName?: string;
  } | null;
  spreadsheets?: GeneratedSpreadsheetFile[];
  webSearch?: WebSearchMeta;
  error?: string;
}

export const ChatView: React.FC<ChatViewProps> = ({
  products,
  transactions,
  debts,
  myDebts,
  currency,
  isDarkMode,
  onBackToDashboard,
  onExecuteAIAction,
  onExecuteAIActionBatch,
  onUndoAIAction,
  user,
  onOpenAuth,
  onOpenProductDetail,
  onNavigateToTab,
  onOpenPlans,
  pendingPrompt,
  onConsumePendingPrompt,
}) => {
  const [message, setMessage] = useState('');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [streamingStatus, setStreamingStatus] = useState<string | null>(null);
  const [streamingText, setStreamingText] = useState<string>('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedFilePreview, setAttachedFilePreview] = useState<string | null>(null);
  const [shareToastMsg, setShareToastMsg] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [isMemoryQuotaOpen, setIsMemoryQuotaOpen] = useState(false);
  const [aiUsage, setAiUsage] = useState<UserAiUsageSummary | null>(null);
  const [aiUsageLoading, setAiUsageLoading] = useState(false);
  const [webSearchMode, setWebSearchMode] = useState<WebSearchMode>('auto');

  const [longTermMemory, setLongTermMemory] = useState<LongTermMemory>(() => getLongTermMemory(user?.id));
  const [userProfile, setUserProfile] = useState<{ full_name?: string | null; business_name?: string | null } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const hasLoadedUserSessionsRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const streamingTextRef = useRef<string>('');
  const abortedByUserRef = useRef<boolean>(false);

  const refreshAiUsage = useCallback(async () => {
    if (!user?.id || !supabaseService.isReady()) return;
    setAiUsageLoading(true);
    try {
      const token = await supabaseService.getAccessToken();
      if (!token) return;
      const res = await fetch('/api/ai/usage', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as UserAiUsageSummary;
        setAiUsage(data);
      }
    } catch {
      // ignore non-blocking usage indicator error
    } finally {
      setAiUsageLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void refreshAiUsage();
  }, [refreshAiUsage]);

  useEffect(() => {
    if (!user?.id) return;
    const localMem = getLongTermMemory(user.id);
    setLongTermMemory(localMem);

    if (supabaseService.isReady()) {
      supabaseService.fetchLongTermMemory().then((remoteMem) => {
        if (remoteMem) {
          const merged: LongTermMemory = {
            ...localMem,
            preferences: Array.from(new Set([...(localMem.preferences || []), ...(remoteMem.preferences || [])])),
            keyFacts: Array.from(new Set([...(localMem.keyFacts || []), ...(remoteMem.keyFacts || [])])),
            goals: Array.from(new Set([...(localMem.goals || []), ...(remoteMem.goals || [])])),
            lastUpdated: remoteMem.lastUpdated || localMem.lastUpdated,
          };
          setLongTermMemory(merged);
          saveLongTermMemory(merged, user.id);
        }
      });
    }
  }, [user?.id]);

  useEffect(() => {
    if (user?.id && supabaseService.isReady()) {
      supabaseService.getProfile(user.id).then((p) => {
        if (p) setUserProfile(p);
      });
    }
  }, [user?.id]);

  useEffect(() => {
    const loadSessions = async () => {
      if (user?.id && supabaseService.isReady()) {
        if (hasLoadedUserSessionsRef.current === user.id) return;
        hasLoadedUserSessionsRef.current = user.id;

        const [spSessions, spAiMsgs] = await Promise.all([
          supabaseService.fetchChatSessions().catch(() => null),
          supabaseService.fetchAiMessages().catch(() => null),
        ]);

        if (spSessions && spSessions.length > 0) {
          setSessions(spSessions);
          setCurrentSessionId(null);
          setMessages([]);
        } else if (spAiMsgs && spAiMsgs.length > 0) {
          const defaultSession: ChatSession = {
            id: `session-default-${user.id}`,
            userId: user.id,
            title: 'Histórico de Mensagens',
            date: new Date().toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' }),
            updatedAt: Date.now(),
            messages: spAiMsgs,
          };
          setSessions([defaultSession]);
          setCurrentSessionId(null);
          setMessages([]);
        }
      }
    };
    loadSessions();
  }, [user?.id]);

  useEffect(() => {
    if (!message && textareaRef.current) {
      textareaRef.current.style.height = '28px';
    }
  }, [message]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, streamingText]);

  const handleNavigateToProduct = (prodId: string) => {
    const cleanId = prodId.toLowerCase().trim();
    const foundProduct = products.find(
      (p) =>
        p.id.toLowerCase() === cleanId ||
        p.sku.toLowerCase() === cleanId ||
        p.name.toLowerCase().includes(cleanId) ||
        cleanId.includes(p.name.toLowerCase())
    );

    if (foundProduct) {
      if (onOpenProductDetail) {
        onOpenProductDetail(foundProduct);
      } else if (onNavigateToTab) {
        onNavigateToTab('inventory', foundProduct.id);
      }
    } else if (onNavigateToTab) {
      onNavigateToTab('inventory', prodId);
    }
  };

  const handleCopyUserMsg = async (text: string, _imagePreview?: string, msgId?: string) => {
    const contentToCopy = text?.trim() || '';
    if (!contentToCopy) return;
    const ok = await copyTextToClipboard(contentToCopy);
    if (ok && msgId) {
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 2000);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAttachedFile(file);
      if (file.type.startsWith('image/')) {
        setAttachedFilePreview(URL.createObjectURL(file));
      } else {
        setAttachedFilePreview(null);
      }
    }
  };

  const removeAttachedFile = () => {
    setAttachedFile(null);
    if (attachedFilePreview) {
      URL.revokeObjectURL(attachedFilePreview);
      setAttachedFilePreview(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const showShareFeedback = (msg: string) => {
    setShareToastMsg(msg);
    setTimeout(() => setShareToastMsg(null), 2600);
  };

  const handleShare = async () => {
    const activeTitle =
      (currentSessionId && sessions.find((s) => s.id === currentSessionId)?.title) ||
      'Consultoria IA — Gestão de Negócio';

    const transcript =
      messages.length > 0
        ? [
            activeTitle,
            '',
            ...messages
              .filter((m) => Boolean(m.text?.trim()))
              .map((m) => `${m.role === 'user' ? 'Você' : 'Consultor IA'}: ${m.text.trim()}`),
          ].join('\n\n')
        : '';

    const copiedOk = await copyTextToClipboard(transcript || window.location.href);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: activeTitle,
          text: transcript || 'Consultor de Gestão de Negócios',
          url: window.location.href,
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        // Fallback to clipboard feedback below when Web Share is blocked (e.g. iframe)
      }
    }

    if (copiedOk) {
      showShareFeedback(
        transcript ? 'Conversa copiada para a área de transferência!' : 'Link do assistente copiado!'
      );
    } else {
      notify('Não foi possível copiar automaticamente neste navegador.');
    }
  };

  const updateSessionsList = (newMessages: ChatMessage[], sessionId: string, overrideTitle?: string) => {
    if (newMessages.length === 0) return;
    const firstUserMsg = newMessages.find((m) => m.role === 'user')?.text || 'Nova conversa';
    const autoTitle = firstUserMsg.length > 30 ? firstUserMsg.substring(0, 30) + '...' : firstUserMsg;
    const existingSession = sessions.find((s) => s.id === sessionId);
    const title = overrideTitle || existingSession?.title || autoTitle;
    const { summaryText } = summarizeConversationHistory(newMessages);

    const sessionObj: ChatSession = {
      id: sessionId,
      userId: user?.id || 'anonymous',
      title,
      date: existingSession?.date || new Date().toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit' }),
      updatedAt: Date.now(),
      messages: newMessages,
      summary: summaryText || existingSession?.summary,
    };

    if (user && supabaseService.isReady()) {
      void supabaseService.saveChatSession(sessionObj);
    }

    setSessions((prev) => {
      const exists = prev.some((s) => s.id === sessionId);
      return exists
        ? prev.map((s) => (s.id === sessionId ? { ...sessionObj, title: overrideTitle || s.title || title } : s))
        : [sessionObj, ...prev];
    });
  };

  const handleRenameSession = (sessionId: string, newTitle: string) => {
    const clean = newTitle.trim().slice(0, 60);
    if (!clean) return;
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        const updated = { ...s, title: clean, updatedAt: Date.now() };
        if (user && supabaseService.isReady()) {
          void supabaseService.saveChatSession(updated);
        }
        return updated;
      })
    );
  };

  const handleSaveLongTermMemory = async (nextMemory: LongTermMemory) => {
    setLongTermMemory(nextMemory);
    saveLongTermMemory(nextMemory, user?.id);
    if (user?.id && supabaseService.isReady()) {
      const ok = await supabaseService.saveLongTermMemory(nextMemory);
      if (!ok) {
        notify('Não foi possível sincronizar a memória permanente com a nuvem.');
      }
    }
  };

  const handleStopGeneration = () => {
    abortedByUserRef.current = true;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  const handleNewChat = () => {
    if (abortControllerRef.current) {
      abortedByUserRef.current = true;
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (messages.length > 0) {
      updateSessionsList(messages, currentSessionId || `session-${Date.now()}`);
    }
    setMessages([]);
    setIsLoading(false);
    setStreamingStatus(null);
    setStreamingText('');
    streamingTextRef.current = '';
    removeAttachedFile();
    setCurrentSessionId(null);
    setIsMenuOpen(false);
  };

  const handleSelectSession = (session: ChatSession) => {
    if (abortControllerRef.current) {
      abortedByUserRef.current = true;
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
    setStreamingStatus(null);
    setStreamingText('');
    streamingTextRef.current = '';
    setMessages(session.messages);
    setCurrentSessionId(session.id);
    setIsMenuOpen(false);
  };

  const handleDeleteSession = async (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (currentSessionId === sessionId) {
      setMessages([]);
      setCurrentSessionId(null);
    }
    if (user && supabaseService.isReady()) {
      const ok = await supabaseService.deleteChatSession(sessionId);
      if (!ok) {
        notify('Não foi possível apagar a conversa no servidor.');
      }
    }
  };

  const runActionsAndBuildReply = async (
    actionsToRun: StagedAIAction[],
    baseIntroText?: string,
    onProgress?: (progress: ActionBatchProgress) => void
  ): Promise<{
    text: string;
    candidates?: Array<{ label: string; action: StagedAIAction }>;
    undoPayload?: ActionUndoPayload;
    succeededCount: number;
    failedCount: number;
  }> => {
    let executionResults: ActionResult[] = [];
    if (onExecuteAIActionBatch) {
      executionResults = await onExecuteAIActionBatch(actionsToRun, (progress) => {
        if (progress.phase === 'start') {
          setStreamingStatus(
            progress.total > 1
              ? `A gravar no banco de dados (${progress.index + 1} de ${progress.total})...`
              : 'A gravar no banco de dados...'
          );
        }
        onProgress?.(progress);
      });
    } else if (onExecuteAIAction) {
      for (let i = 0; i < actionsToRun.length; i++) {
        const act = actionsToRun[i];
        setStreamingStatus(
          actionsToRun.length > 1
            ? `A gravar no banco de dados (${i + 1} de ${actionsToRun.length})...`
            : 'A gravar no banco de dados...'
        );
        onProgress?.({ index: i, total: actionsToRun.length, actionId: act.id, phase: 'start' });
        const res = await onExecuteAIAction(act);
        const mapped: ActionResult = res
          ? {
              success: res.success,
              actionType: res.actionType,
              message: res.message,
              error: res.success ? undefined : res.message,
            }
          : { success: false, error: 'Falha ao executar ação.' };
        executionResults.push(mapped);
        onProgress?.({ index: i, total: actionsToRun.length, actionId: act.id, phase: 'done', result: mapped });
      }
    }

    const lines: string[] = [];
    if (baseIntroText && baseIntroText.trim() && executionResults.length > 1) {
      lines.push(baseIntroText.trim());
    }

    let firstCandidates: Array<{ label: string; action: StagedAIAction }> | undefined;
    const undoChunks: Array<ActionUndoPayload | undefined> = [];
    let succeededCount = 0;
    let failedCount = 0;

    for (const r of executionResults) {
      if (r.success) {
        succeededCount++;
        if (r.undo) undoChunks.push(r.undo);
        if (r.message) lines.push(r.message);
      } else {
        failedCount++;
        if (r.error || r.message) {
          lines.push(r.error || r.message || 'Falha ao executar ação.');
        }
      }
      if (!firstCandidates && r.candidates && r.candidates.length > 0) {
        firstCandidates = r.candidates;
      }
    }

    return {
      text: lines.join('\n\n') || baseIntroText || 'Operação concluída.',
      candidates: firstCandidates,
      undoPayload: mergeUndoPayloads(undoChunks),
      succeededCount,
      failedCount,
    };
  };

  const notifyActionOutcome = (succeededCount: number, failedCount: number) => {
    if (succeededCount > 0 && failedCount === 0) {
      notify(
        succeededCount === 1
          ? 'Alteração gravada no banco de dados com sucesso.'
          : `${succeededCount} alterações gravadas no banco de dados.`
      );
    } else if (succeededCount > 0 && failedCount > 0) {
      notify(`Conclusão parcial: ${succeededCount} gravada(s), ${failedCount} falharam.`);
    } else if (failedCount > 0) {
      notify('Não foi possível gravar a alteração solicitada.');
    }
  };

  const handleConfirmActions = async (msgId: string, selectedActions: StagedAIAction[]) => {
    const activeSessionId = currentSessionId || `session-${Date.now()}`;
    const initialStatuses: Record<string, ItemExecutionStatus> = {};
    for (const act of selectedActions) {
      initialStatuses[act.id] = { status: 'pending' };
    }

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              actionsStatus: 'executing' as const,
              itemStatuses: initialStatuses,
            }
          : m
      )
    );

    const outcome = await runActionsAndBuildReply(selectedActions, undefined, (progress) => {
      const targetId = progress.actionId;
      if (!targetId) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId) return m;
          const currentMap = m.itemStatuses || {};
          const nextState: ItemExecutionStatus =
            progress.phase === 'start'
              ? { status: 'running' }
              : progress.result?.success
                ? { status: 'success' }
                : { status: 'error', error: progress.result?.error || 'Falha ao gravar.' };
          return {
            ...m,
            itemStatuses: {
              ...currentMap,
              [targetId]: nextState,
            },
          };
        })
      );
    });

    setStreamingStatus(null);
    notifyActionOutcome(outcome.succeededCount, outcome.failedCount);

    const finalCardStatus: ChatMessage['actionsStatus'] =
      outcome.failedCount === 0
        ? 'executed'
        : outcome.succeededCount > 0
          ? 'partial'
          : 'failed';

    const timeStr = new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const followUpMsg: ChatMessage = {
      id: generateId('ai'),
      role: 'ai',
      text: outcome.text,
      timestamp: timeStr,
      disambiguationCandidates: outcome.candidates,
      undoPayload: outcome.undoPayload,
      undoStatus: outcome.undoPayload ? 'available' : undefined,
    };

    if (supabaseService.isReady() && outcome.text) {
      supabaseService.saveAiMessage({
        sessionId: activeSessionId,
        role: 'ai',
        text: outcome.text,
      });
    }

    setMessages((prev) => {
      const updated = prev
        .map((m) => (m.id === msgId ? { ...m, actionsStatus: finalCardStatus } : m))
        .concat(followUpMsg);
      updateSessionsList(updated, activeSessionId);
      return updated;
    });
  };

  const handleCancelActions = (msgId: string) => {
    const activeSessionId = currentSessionId || `session-${Date.now()}`;
    const timeStr = new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const cancelMsg: ChatMessage = {
      id: generateId('ai'),
      role: 'ai',
      text: 'Operação cancelada. Nenhuma alteração foi gravada no sistema.',
      timestamp: timeStr,
    };

    setMessages((prev) => {
      const updated = prev
        .map((m) => (m.id === msgId ? { ...m, actionsStatus: 'cancelled' as const } : m))
        .concat(cancelMsg);
      updateSessionsList(updated, activeSessionId);
      return updated;
    });
  };

  const handlePickCandidate = async (msgId: string, candidateAction: StagedAIAction) => {
    const activeSessionId = currentSessionId || `session-${Date.now()}`;
    const outcome = await runActionsAndBuildReply([candidateAction]);
    setStreamingStatus(null);
    notifyActionOutcome(outcome.succeededCount, outcome.failedCount);

    const timeStr = new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const followUpMsg: ChatMessage = {
      id: generateId('ai'),
      role: 'ai',
      text: outcome.text,
      timestamp: timeStr,
      disambiguationCandidates: outcome.candidates,
      undoPayload: outcome.undoPayload,
      undoStatus: outcome.undoPayload ? 'available' : undefined,
    };

    if (supabaseService.isReady() && outcome.text) {
      supabaseService.saveAiMessage({
        sessionId: activeSessionId,
        role: 'ai',
        text: outcome.text,
      });
    }

    setMessages((prev) => {
      const updated = prev
        .map((m) => (m.id === msgId ? { ...m, disambiguationCandidates: undefined } : m))
        .concat(followUpMsg);
      updateSessionsList(updated, activeSessionId);
      return updated;
    });
  };

  const handleUndoAction = async (msgId: string, undoPayload: ActionUndoPayload) => {
    if (!onUndoAIAction) return;
    const activeSessionId = currentSessionId || `session-${Date.now()}`;

    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, undoStatus: 'reverting' as const } : m))
    );

    const res = await onUndoAIAction(undoPayload);
    const timeStr = new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const undoMsg: ChatMessage = {
      id: generateId('ai'),
      role: 'ai',
      text: res.message,
      timestamp: timeStr,
    };

    if (supabaseService.isReady() && res.message) {
      supabaseService.saveAiMessage({
        sessionId: activeSessionId,
        role: 'ai',
        text: res.message,
      });
    }

    setMessages((prev) => {
      const updated = prev
        .map((m) =>
          m.id === msgId
            ? { ...m, undoStatus: (res.success ? 'reverted' : 'available') as ChatMessage['undoStatus'] }
            : m
        )
        .concat(undoMsg);
      updateSessionsList(updated, activeSessionId);
      return updated;
    });

    notify(res.success ? 'Alteração desfeita e dados restaurados.' : res.message);
  };

  const totalStockItems = products.reduce((sum, p) => sum + p.quantity, 0);
  const lowStockCount = products.filter((p) => p.quantity <= p.minQuantity).length;
  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpenses = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const pendingDebtsToReceive = debts
    .filter((d) => d.status === 'pending')
    .reduce((sum, d) => sum + d.amount, 0);
  const pendingDebtsToPay = myDebts
    .filter((d) => d.status === 'pending')
    .reduce((sum, d) => sum + d.amount, 0);

  const executeAiConversationTurn = async (params: {
    activeSessionId: string;
    textInput: string;
    historyWithUserMsg: ChatMessage[];
    attachmentPayload: { name: string; mimeType: string; data: string } | null;
  }) => {
    const { activeSessionId, textInput, historyWithUserMsg, attachmentPayload } = params;

    setIsLoading(true);
    setStreamingStatus(null);
    setStreamingText('');
    streamingTextRef.current = '';
    abortedByUserRef.current = false;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const accessToken = await supabaseService.getAccessToken();
      if (!accessToken) {
        throw new Error('Sessão expirada. Faça login novamente para continuar.');
      }

      const rawUserName =
        userProfile?.full_name ||
        user?.user_metadata?.full_name ||
        user?.user_metadata?.name ||
        user?.email?.split('@')[0] ||
        '';
      const resolvedUserName = rawUserName && rawUserName !== 'Minha Conta' ? rawUserName : '';

      const summaryContext = {
        userName: resolvedUserName,
        businessName: userProfile?.business_name || '',
        currency: getCurrencySymbol(currency),
        totalProducts: products.length,
        totalStockItems,
        lowStockCount,
        totalIncome,
        totalExpenses,
        netBalance: totalIncome - totalExpenses,
        pendingDebtsToReceive,
        pendingDebtsToPay,
        allProducts: products.slice(0, 25).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          quantity: p.quantity,
          salePrice: p.salePrice,
          purchasePrice: p.purchasePrice,
          unit: p.unit,
        })),
      };

      const { recentMessages, summaryText } = summarizeConversationHistory(historyWithUserMsg);

      const response = await fetch('/api/chat', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          message: textInput,
          attachment: attachmentPayload,
          context: summaryContext,
          history: recentMessages,
          summary: summaryText,
          longTermMemory,
          sessionId: activeSessionId,
          webSearchMode,
          stream: true,
        }),
      });

      let payload: ChatApiPayload = {};
      const contentType = response.headers.get('content-type') || '';

      if (!response.ok) {
        const errData = contentType.includes('application/json') ? await response.json().catch(() => ({})) : {};
        if (response.status === 413) {
          throw new Error('O ficheiro enviado excede o limite do servidor. Utilize um ficheiro menor.');
        }
        if (response.status === 429) {
          void refreshAiUsage();
        }
        throw new Error(errData?.text || errData?.error || 'Erro na resposta da IA');
      }

      let accumulatedDelta = '';

      if (contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            const lines = block.split('\n');
            let evName = 'message';
            let evData = '';
            for (const line of lines) {
              if (line.startsWith('event:')) evName = line.slice(6).trim();
              else if (line.startsWith('data:')) evData += line.slice(5).trim();
            }
            if (!evData) continue;

            try {
              const parsed = JSON.parse(evData) as Record<string, unknown>;
              if (evName === 'status' && typeof parsed.status === 'string') {
                setStreamingStatus(parsed.status);
              } else if (evName === 'delta' && typeof parsed.text === 'string') {
                accumulatedDelta += parsed.text;
                streamingTextRef.current = accumulatedDelta;
                setStreamingText(accumulatedDelta);
              } else if (evName === 'result') {
                payload = parsed as ChatApiPayload;
              } else if (evName === 'error') {
                throw new Error(String(parsed.error || 'Erro ao processar resposta da IA.'));
              }
            } catch (parseErr) {
              if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
                if (evName === 'error') throw parseErr;
              }
            }
          }
        }
      } else {
        payload = (await response.json()) as ChatApiPayload;
      }

      if (payload.memoryUpdate) {
        setLongTermMemory((prev) => {
          const nextPrefs = Array.from(
            new Set([...(prev.preferences || []), ...(payload.memoryUpdate?.preferences || [])])
          );
          const nextFacts = Array.from(
            new Set([...(prev.keyFacts || []), ...(payload.memoryUpdate?.newFacts || [])])
          );
          const nextGoals = Array.from(
            new Set([...(prev.goals || []), ...(payload.memoryUpdate?.goals || [])])
          );
          const nextMemory: LongTermMemory = {
            ...prev,
            userName: payload.memoryUpdate?.userName || prev.userName,
            businessName: payload.memoryUpdate?.businessName || prev.businessName,
            preferences: nextPrefs,
            keyFacts: nextFacts,
            goals: nextGoals,
            lastUpdated: new Date().toISOString(),
          };
          saveLongTermMemory(nextMemory, user?.id);
          return nextMemory;
        });
      }

      let responseText = (payload.text || accumulatedDelta || '').trim();
      let pendingActions: StagedAIAction[] | undefined;
      let actionsStatus: 'pending' | undefined;
      let disambiguationCandidates: Array<{ label: string; action: StagedAIAction }> | undefined;
      let undoPayload: ActionUndoPayload | undefined;

      const actionsList = Array.isArray(payload.actions) ? payload.actions : [];

      if (actionsList.length > 0) {
        if (payload.requiresConfirmation) {
          pendingActions = actionsList;
          actionsStatus = 'pending';
          if (!responseText) {
            responseText = payload.confirmationReason || 'Revise e confirme as ações abaixo antes de gravar.';
          }
        } else {
          const outcome = await runActionsAndBuildReply(actionsList, responseText);
          responseText = outcome.text;
          disambiguationCandidates = outcome.candidates;
          undoPayload = outcome.undoPayload;
          notifyActionOutcome(outcome.succeededCount, outcome.failedCount);
        }
      } else if (!responseText) {
        responseText = 'Não foi possível obter resposta neste momento. Por favor, tente novamente.';
      }

      const responseTimeStr = new Date().toLocaleTimeString('pt-MZ', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const generatedSpreadsheets =
        Array.isArray(payload.spreadsheets) && payload.spreadsheets.length > 0
          ? payload.spreadsheets
          : undefined;

      const aiMsg: ChatMessage = {
        id: generateId('ai'),
        role: 'ai',
        text: responseText,
        timestamp: responseTimeStr,
        pendingActions,
        actionsStatus,
        confirmationReason: payload.confirmationReason,
        disambiguationCandidates,
        undoPayload,
        undoStatus: undoPayload ? 'available' : undefined,
        generatedSpreadsheets,
        webSearch: payload.webSearch,
      };

      if (supabaseService.isReady() && responseText) {
        supabaseService.saveAiMessage({
          sessionId: activeSessionId,
          role: 'ai',
          text: responseText,
        });
      }

      setMessages((prev) => {
        const updated = [...prev, aiMsg];
        updateSessionsList(updated, activeSessionId);
        return updated;
      });
      void refreshAiUsage();
    } catch (error) {
      const isAbort =
        abortedByUserRef.current ||
        (error instanceof DOMException && error.name === 'AbortError');
      if (isAbort) {
        const partial = streamingTextRef.current.trim();
        if (partial) {
          const stoppedMsg: ChatMessage = {
            id: generateId('ai'),
            role: 'ai',
            text: partial,
            timestamp: new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' }),
          };
          if (supabaseService.isReady()) {
            supabaseService.saveAiMessage({
              sessionId: activeSessionId,
              role: 'ai',
              text: partial,
            });
          }
          setMessages((prev) => {
            const updated = [...prev, stoppedMsg];
            updateSessionsList(updated, activeSessionId);
            return updated;
          });
        }
        return;
      }

      console.error('Error fetching AI response:', error);
      const errText =
        error instanceof Error
          ? error.message
          : '• **Erro de Conexão**: Não foi possível comunicar com o servidor da IA. Tente novamente.';
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'ai',
        text: errText.startsWith('•') ? errText : `• **Erro**: ${errText}`,
        timestamp: 'Agora',
      };
      if (supabaseService.isReady()) {
        supabaseService.saveAiMessage({
          sessionId: activeSessionId,
          role: 'ai',
          text: errMsg.text,
        });
      }
      setMessages((prev) => {
        const updated = [...prev, errMsg];
        updateSessionsList(updated, activeSessionId);
        return updated;
      });
    } finally {
      abortControllerRef.current = null;
      abortedByUserRef.current = false;
      streamingTextRef.current = '';
      setIsLoading(false);
      setStreamingStatus(null);
      setStreamingText('');
    }
  };

  const handleSendMessage = async (textToSend?: string, overrideFile?: File) => {
    const textInput = (textToSend ?? message).trim();
    const currentFile = overrideFile ?? attachedFile;
    if ((!textInput && !currentFile) || isLoading) return;

    if (!user?.id) {
      if (onOpenAuth) {
        onOpenAuth('login');
      } else {
        notify('Apenas utilizadores autenticados podem conversar com a IA. Por favor, inicie sessão.');
      }
      return;
    }

    const activeSessionId = currentSessionId || `session-${Date.now()}`;
    if (!currentSessionId) {
      setCurrentSessionId(activeSessionId);
    }

    let attachmentPayload: { name: string; mimeType: string; data: string } | null = null;
    let imagePreviewUrl: string | undefined;
    let attachmentLabel: string | undefined;

    if (currentFile) {
      try {
        const fileRes = await fileToDataUri(currentFile);
        attachmentPayload = {
          name: currentFile.name,
          mimeType: fileRes.mimeType,
          data: fileRes.data,
        };
        if (currentFile.type.startsWith('image/')) {
          imagePreviewUrl = fileRes.previewUrl;
        } else if (currentFile.type.startsWith('audio/')) {
          attachmentLabel = 'Áudio / Voz';
        } else {
          attachmentLabel = `Documento: ${currentFile.name}`;
        }
      } catch (err) {
        console.error('Error reading attached file:', err);
        notify('Não foi possível ler o ficheiro selecionado.');
        return;
      }
    }

    const userDisplayText =
      textInput ||
      (currentFile?.type.startsWith('audio/')
        ? 'Comando por voz'
        : currentFile?.type.startsWith('image/')
          ? ''
          : currentFile
            ? `Analisar documento: ${currentFile.name}`
            : '');

    const timeStr = new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const newMsgId = generateId('user');

    const newMsg: ChatMessage = {
      id: newMsgId,
      role: 'user',
      text: userDisplayText,
      timestamp: timeStr,
      imagePreview: imagePreviewUrl,
      attachmentLabel,
    };

    const nextHistory = [...messages, newMsg];
    setMessages((prev) => {
      const updated = [...prev, newMsg];
      updateSessionsList(updated, activeSessionId);
      return updated;
    });

    // Upload image preview to Supabase Storage in background so persisted sessions store clean HTTPS URL
    if (imagePreviewUrl && supabaseService.isReady()) {
      void supabaseService.uploadChatImage(imagePreviewUrl).then((publicUrl) => {
        if (!publicUrl) return;
        setMessages((prev) => {
          const updated = prev.map((m) => (m.id === newMsgId ? { ...m, imagePreview: publicUrl } : m));
          updateSessionsList(updated, activeSessionId);
          return updated;
        });
      });
    }

    if (!overrideFile && !textToSend) {
      setMessage('');
      removeAttachedFile();
    } else if (!overrideFile) {
      removeAttachedFile();
    }

    await executeAiConversationTurn({
      activeSessionId,
      textInput,
      historyWithUserMsg: nextHistory,
      attachmentPayload,
    });
  };

  const handleEditUserMessage = async (msgId: string, newText: string) => {
    if (isLoading || !user?.id) return;
    const idx = messages.findIndex((m) => m.id === msgId && m.role === 'user');
    if (idx === -1) return;

    const activeSessionId = currentSessionId || `session-${Date.now()}`;
    if (!currentSessionId) setCurrentSessionId(activeSessionId);

    const editedMsg: ChatMessage = {
      ...messages[idx],
      text: newText.trim(),
      timestamp: new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' }),
    };

    const truncated = [...messages.slice(0, idx), editedMsg];
    setMessages(truncated);
    updateSessionsList(truncated, activeSessionId);

    await executeAiConversationTurn({
      activeSessionId,
      textInput: editedMsg.text,
      historyWithUserMsg: truncated,
      attachmentPayload: null,
    });
  };

  const handleRegenerateMessage = async (aiMsgId: string) => {
    if (isLoading || !user?.id) return;
    const aiIdx = messages.findIndex((m) => m.id === aiMsgId);
    if (aiIdx <= 0) return;

    let userIdx = aiIdx - 1;
    while (userIdx >= 0 && messages[userIdx].role !== 'user') {
      userIdx--;
    }
    if (userIdx < 0) return;

    const targetUserMsg = messages[userIdx];
    const activeSessionId = currentSessionId || `session-${Date.now()}`;
    if (!currentSessionId) setCurrentSessionId(activeSessionId);

    const trimmedHistory = messages.slice(0, aiIdx);
    setMessages(trimmedHistory);
    updateSessionsList(trimmedHistory, activeSessionId);

    await executeAiConversationTurn({
      activeSessionId,
      textInput: targetUserMsg.text || targetUserMsg.attachmentLabel || 'Reanalisar pedido anterior.',
      historyWithUserMsg: trimmedHistory,
      attachmentPayload: null,
    });
  };

  useEffect(() => {
    if (pendingPrompt && !isLoading && user?.id) {
      const promptText = pendingPrompt;
      onConsumePendingPrompt?.();
      void handleSendMessage(promptText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt, user?.id]);

  const filteredSessions = sessions.filter((session) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      session.title.toLowerCase().includes(q) ||
      session.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  });

  const handleToggleSearch = () => {
    setIsSearchOpen((prev) => {
      if (prev) setSearchQuery('');
      return !prev;
    });
  };

  const chatQuotaBadge = aiUsage
    ? `${aiUsage.scopes.chat.dailyUsed}/${aiUsage.scopes.chat.dailyMax}`
    : undefined;

  return (
    <div className="relative flex flex-row h-full w-full p-0 gap-0 bg-white dark:bg-[#212121] text-zinc-900 dark:text-zinc-100 min-h-0 overflow-hidden">
      {isDesktopSidebarOpen && (
        <aside className="hidden lg:flex flex-col w-[260px] shrink-0 h-full border-r border-black/5 dark:border-white/5 bg-[#f9f9f9] dark:bg-[#171717]">
          <ChatSidebar
            sessions={filteredSessions}
            currentSessionId={currentSessionId}
            searchQuery={searchQuery}
            isSearchOpen={isSearchOpen}
            onToggleSearch={handleToggleSearch}
            onSearchChange={setSearchQuery}
            onNewChat={handleNewChat}
            onSelectSession={handleSelectSession}
            onRenameSession={handleRenameSession}
            onDeleteSession={handleDeleteSession}
            onOpenMemoryQuotaModal={() => {
              void refreshAiUsage();
              setIsMemoryQuotaOpen(true);
            }}
            quotaBadge={chatQuotaBadge}
            onBackToDashboard={onBackToDashboard}
            onCloseSidebar={() => setIsDesktopSidebarOpen(false)}
          />
        </aside>
      )}

      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              key="chat-mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="lg:hidden fixed inset-0 bg-black/50 z-40"
              onClick={() => setIsMenuOpen(false)}
            />
            <motion.aside
              key="chat-mobile-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
              className="lg:hidden fixed inset-y-0 left-0 z-50 w-[280px] max-w-[85vw] flex flex-col border-r border-black/10 dark:border-white/10 shadow-2xl"
            >
              <ChatSidebar
                sessions={filteredSessions}
                currentSessionId={currentSessionId}
                searchQuery={searchQuery}
                isSearchOpen={isSearchOpen}
                onToggleSearch={handleToggleSearch}
                onSearchChange={setSearchQuery}
                onNewChat={() => {
                  handleNewChat();
                  setIsMenuOpen(false);
                }}
                onSelectSession={(s) => {
                  handleSelectSession(s);
                  setIsMenuOpen(false);
                }}
                onRenameSession={handleRenameSession}
                onDeleteSession={handleDeleteSession}
                onOpenMemoryQuotaModal={() => {
                  setIsMenuOpen(false);
                  void refreshAiUsage();
                  setIsMemoryQuotaOpen(true);
                }}
                quotaBadge={chatQuotaBadge}
                onBackToDashboard={onBackToDashboard}
                onCloseSidebar={() => setIsMenuOpen(false)}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex-1 flex flex-col h-full min-w-0 w-full overflow-hidden bg-white dark:bg-[#212121]">
        {/* ChatGPT-style Clean Top Header */}
        <header className="flex items-center justify-between gap-3 px-3 sm:px-4 h-14 border-b border-black/5 dark:border-white/5 bg-white/95 dark:bg-[#212121]/95 backdrop-blur-md relative shrink-0 z-10">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="lg:hidden w-9 h-9 rounded-lg transition-colors flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 shrink-0 focus-visible:outline-none"
              title="Abrir histórico de conversas"
              aria-label="Abrir histórico de conversas"
            >
              <Menu className="w-5 h-5" />
            </button>

            {!isDesktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setIsDesktopSidebarOpen(true)}
                className="hidden lg:flex w-9 h-9 rounded-lg transition-colors items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 shrink-0 focus-visible:outline-none"
                title="Abrir barra lateral"
                aria-label="Abrir barra lateral"
              >
                <PanelLeftOpen className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={onBackToDashboard}
              className={`items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none ${
                isDesktopSidebarOpen ? 'inline-flex lg:hidden' : 'inline-flex'
              }`}
              title="Voltar ao Painel"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Painel</span>
            </button>

            <h1 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate px-1">
              {currentSessionId
                ? sessions.find((s) => s.id === currentSessionId)?.title || 'Conversa'
                : 'Assistente IA'}
            </h1>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                void refreshAiUsage();
                setIsMemoryQuotaOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg transition-colors text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-none tabular-nums"
              title="Ver limites de IA e memória permanente"
              aria-label="Ver limites de IA e memória permanente"
            >
              <Gauge className="w-4 h-4 text-[#2563eb] dark:text-[#60a5fa]" />
              {aiUsage && (
                <span className="hidden sm:inline">
                  {aiUsage.scopes.chat.dailyUsed}/{aiUsage.scopes.chat.dailyMax}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              className="w-9 h-9 rounded-lg transition-colors flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-none"
              title="Nova conversa"
              aria-label="Nova conversa"
            >
              <SquarePen className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="w-9 h-9 rounded-lg transition-colors flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 focus-visible:outline-none"
              title="Partilhar conversa"
              aria-label="Partilhar conversa"
            >
              <Share2 className="w-[18px] h-[18px]" />
            </button>
          </div>

          <AnimatePresence>
            {shareToastMsg && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="absolute top-14 right-3 z-50 px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium shadow-lg"
              >
                {shareToastMsg}
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <ProactiveInsightsBar
          products={products}
          transactions={transactions}
          debts={debts}
          myDebts={myDebts}
          isDarkMode={isDarkMode}
          hasMessages={messages.length > 0}
          onSelectPrompt={(prompt) => handleSendMessage(prompt)}
        />

        <ChatMessageList
          messages={messages}
          sessions={filteredSessions}
          isLoading={isLoading}
          streamingStatus={streamingStatus}
          streamingText={streamingText}
          isDarkMode={isDarkMode}
          copiedMsgId={copiedMsgId}
          messagesEndRef={messagesEndRef}
          onSelectSession={handleSelectSession}
          onSelectStarterPrompt={(prompt) => handleSendMessage(prompt)}
          onCopyUserMsg={handleCopyUserMsg}
          onPreviewImage={(url) => setPreviewImageUrl(url)}
          onNavigateToProduct={handleNavigateToProduct}
          onNavigateToTab={onNavigateToTab}
          onConfirmActions={handleConfirmActions}
          onCancelActions={handleCancelActions}
          onPickCandidate={handlePickCandidate}
          onUndoAction={handleUndoAction}
          onEditUserMessage={handleEditUserMessage}
          onRegenerateMessage={handleRegenerateMessage}
        />

        <ChatComposer
          message={message}
          isLoading={isLoading}
          isDarkMode={isDarkMode}
          isAuthenticated={Boolean(user?.id)}
          attachedFile={attachedFile}
          attachedFilePreview={attachedFilePreview}
          webSearchMode={webSearchMode}
          onWebSearchModeChange={setWebSearchMode}
          fileInputRef={fileInputRef}
          textareaRef={textareaRef}
          onMessageChange={setMessage}
          onFileUpload={handleFileUpload}
          onRemoveAttachedFile={removeAttachedFile}
          onSubmit={() => handleSendMessage()}
          onStopGeneration={handleStopGeneration}
          onSubmitAudio={(audioFile) => handleSendMessage('', audioFile)}
          onOpenAuth={onOpenAuth}
        />
      </div>

      <AnimatePresence>
        {previewImageUrl && (() => {
          const trimmed = previewImageUrl.trim();
          const isSafePreviewUrl =
            trimmed.startsWith('blob:') ||
            trimmed.startsWith('/') ||
            trimmed.startsWith('https://') ||
            /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
          if (!isSafePreviewUrl) return null;

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setPreviewImageUrl(null)}
              className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div
                className="relative max-w-4xl max-h-[90dvh] flex flex-col items-center gap-3"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2 self-end">
                  <a
                    href={trimmed}
                    download={`anexo-chat-${Date.now()}.jpg`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors"
                    title="Transferir imagem"
                  >
                    <Download className="w-4 h-4" />
                    <span>Guardar</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewImageUrl(null)}
                    className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors focus-visible:outline-none"
                    title="Fechar pré-visualização"
                    aria-label="Fechar pré-visualização"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <img
                  src={trimmed}
                  alt="Pré-visualização ampliada"
                  className="max-w-full max-h-[80dvh] rounded-2xl object-contain shadow-2xl border border-white/10"
                />
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      <AiMemoryQuotaModal
        isOpen={isMemoryQuotaOpen}
        onClose={() => setIsMemoryQuotaOpen(false)}
        usage={aiUsage}
        usageLoading={aiUsageLoading}
        onRefreshUsage={() => void refreshAiUsage()}
        longTermMemory={longTermMemory}
        onSaveLongTermMemory={handleSaveLongTermMemory}
        onOpenPlans={onOpenPlans}
      />
    </div>
  );
};
