import type {
  ActionUndoPayload,
  GeneratedSpreadsheetFile,
  ItemExecutionStatus,
  StagedAIAction,
  WebSearchMeta,
} from '@/types/business';

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  timestamp: string;
  imagePreview?: string;
  attachmentLabel?: string;
  pendingActions?: StagedAIAction[];
  actionsStatus?: 'pending' | 'executing' | 'executed' | 'partial' | 'failed' | 'cancelled';
  itemStatuses?: Record<string, ItemExecutionStatus>;
  confirmationReason?: string;
  disambiguationCandidates?: Array<{ label: string; action: StagedAIAction }>;
  undoPayload?: ActionUndoPayload;
  undoStatus?: 'available' | 'reverting' | 'reverted';
  generatedSpreadsheets?: GeneratedSpreadsheetFile[];
  webSearch?: WebSearchMeta;
}

export interface ChatSession {
  id: string;
  userId?: string;
  title: string;
  date: string;
  updatedAt?: number;
  messages: ChatMessage[];
  summary?: string;
}

export interface LongTermMemory {
  userName?: string;
  businessName?: string;
  language?: string;
  preferences: string[];
  keyFacts: string[];
  goals: string[];
  lastUpdated: string;
}

const SESSIONS_STORAGE_KEY = 'gestao_ai_chat_sessions';
const LONG_TERM_MEMORY_KEY = 'gestao_ai_long_term_memory';
const DEFAULT_USER_ID = 'guest';

function createEmptyMemory(): LongTermMemory {
  return {
    language: 'Português (Moçambique)',
    preferences: [],
    keyFacts: [],
    goals: [],
    lastUpdated: new Date().toISOString(),
  };
}

// Helper to safely get item from localStorage
export const getStoredSessions = (userId: string = DEFAULT_USER_ID): ChatSession[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${SESSIONS_STORAGE_KEY}_${userId}`);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error loading chat sessions:', err);
    return [];
  }
};

// Helper to save sessions
export const saveStoredSessions = (sessions: ChatSession[], userId: string = DEFAULT_USER_ID): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${SESSIONS_STORAGE_KEY}_${userId}`, JSON.stringify(sessions));
  } catch (err) {
    console.error('Error saving chat sessions:', err);
  }
};

// Helper to get Long Term Memory
export const getLongTermMemory = (userId?: string): LongTermMemory => {
  if (typeof window === 'undefined' || !userId) {
    return createEmptyMemory();
  }
  try {
    const raw = localStorage.getItem(`${LONG_TERM_MEMORY_KEY}_${userId}`);
    if (!raw) {
      return createEmptyMemory();
    }
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error loading long-term memory:', err);
    return createEmptyMemory();
  }
};

// Helper to update Long Term Memory
export const saveLongTermMemory = (memory: LongTermMemory, userId?: string): void => {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${LONG_TERM_MEMORY_KEY}_${userId}`, JSON.stringify(memory));
  } catch (err) {
    console.error('Error saving long term memory:', err);
  }
};

// Client-side helper to condense older messages into a summary when history is long (>10 messages)
export const summarizeConversationHistory = (messages: ChatMessage[]): {
  recentMessages: ChatMessage[];
  summaryText: string;
} => {
  if (messages.length <= 10) {
    return {
      recentMessages: messages,
      summaryText: '',
    };
  }

  // Take older messages (excluding last 8)
  const olderMessages = messages.slice(0, messages.length - 8);
  const recentMessages = messages.slice(messages.length - 8);

  const lines: string[] = [];
  for (const m of olderMessages) {
    const normalized = (m.text || '').replace(/\s+/g, ' ').trim();
    const snippet = normalized.length > 220 ? `${normalized.slice(0, 217)}...` : normalized;
    const actionTag =
      m.pendingActions && m.pendingActions.length > 0
        ? ` [Ações: ${m.pendingActions.map((a) => a.action).slice(0, 4).join(', ')} (${m.actionsStatus || 'staged'})]`
        : '';
    if (snippet || actionTag) {
      lines.push(`${m.role === 'user' ? 'Utilizador' : 'IA'}: ${snippet}${actionTag}`);
    }
  }

  const combined = `RESUMO DO HISTÓRICO ANTERIOR DA CONVERSA:\n${lines.join('\n')}`;
  return {
    recentMessages,
    summaryText: combined.length > 2400 ? `${combined.slice(0, 2397)}...` : combined,
  };
};
