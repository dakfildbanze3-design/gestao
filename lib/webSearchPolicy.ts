import net from 'node:net';
import type { WebSearchMode, WebSearchSource } from '@/types/business';

export interface WebSearchDecision {
  shouldAttachGoogleSearch: boolean;
  shouldAttachUrlContext: boolean;
  reason: 'forced' | 'external_or_hybrid_intent' | 'internal_only' | 'disabled_by_user' | 'quota_exceeded';
  detectedUrls: string[];
}

function normalizePrompt(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.lan') ||
    host.endsWith('.arpa')
  ) {
    return true;
  }

  const ver = net.isIP(host);
  if (ver === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }

  if (ver === 6) {
    if (host === '::' || host === '::1') return true;
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.startsWith('ff') ||
      host.startsWith('::ffff:')
    ) {
      return true;
    }
  }

  return false;
}

export function sanitizeExternalWebUrl(rawUrl: string): { url: string; domain: string } | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    if (isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    return {
      url: parsed.toString(),
      domain: parsed.hostname.replace(/^www\./i, ''),
    };
  } catch {
    return null;
  }
}

export function extractPublicUrlsFromText(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"')\]}]+/gi) || [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const m of matches) {
    const clean = sanitizeExternalWebUrl(m);
    if (!clean) continue;
    // Leave Google Sheets / direct spreadsheet links for fetch_external_spreadsheet
    const lower = clean.url.toLowerCase();
    if (
      lower.includes('docs.google.com/spreadsheets') ||
      /\.(xlsx|xls|ods|csv|tsv)(\?|$)/i.test(lower)
    ) {
      continue;
    }
    if (!seen.has(clean.url)) {
      seen.add(clean.url);
      unique.push(clean.url);
    }
  }
  return unique.slice(0, 5);
}

const EXTERNAL_SIGNALS = [
  'internet',
  'web',
  'online',
  'pesquis',
  'procur',
  'mercado',
  'preco medio',
  'precos atua',
  'quanto custa',
  'cotacao',
  'cambio',
  'dolar',
  'euro',
  'rand',
  'fornecedor',
  'fornecedores',
  'distribuidor',
  'distribuidores',
  'atacado',
  'grossista',
  'concorren',
  'tendencia',
  'oportunidade',
  'legislac',
  'lei ',
  'fiscal',
  'imposto',
  'iva ',
  'inss',
  'irps',
  'irpc',
  'ispc',
  'at mocambique',
  'autoridade tributaria',
  'mocambique',
  'maputo',
  'matola',
  'beira',
  'nampula',
  'tete',
  'noticia',
  'noticias',
  'atualizad',
  'hoje em dia',
  'estrategia',
  'estrategias',
  'aumentar as minhas vendas',
  'aumentar as vendas',
  'aumentar os lucros',
  'melhorar as vendas',
  'atrair clientes',
  'marketing',
];

const INTERNAL_ONLY_SIGNALS = [
  'quanto lucrei',
  'quanto vendi',
  'minhas vendas',
  'minhas despesas',
  'maiores despesas',
  'produto mais vendido',
  'produtos mais vendidos',
  'stock baixo',
  'estoque baixo',
  'estoque critico',
  'sem estoque',
  'minhas dividas',
  'dividas pendentes',
  'contas a pagar',
  'fluxo de caixa',
  'regista ',
  'registar ',
  'registra ',
  'registrar ',
  'vendi ',
  'comprei ',
  'paguei ',
  'gastei ',
  'recebi ',
  'apaga ',
  'apagar ',
  'edita ',
  'editar ',
  'altera ',
  'alterar ',
  'exporta',
  'planilha',
];

export function decideWebSearchEligibility(params: {
  mode: WebSearchMode;
  message: string;
  webQuotaAllowed: boolean;
  hasAttachment?: boolean;
}): WebSearchDecision {
  const detectedUrls = extractPublicUrlsFromText(params.message);

  if (params.mode === 'off') {
    return {
      shouldAttachGoogleSearch: false,
      shouldAttachUrlContext: false,
      reason: 'disabled_by_user',
      detectedUrls,
    };
  }

  if (!params.webQuotaAllowed) {
    return {
      shouldAttachGoogleSearch: false,
      shouldAttachUrlContext: false,
      reason: 'quota_exceeded',
      detectedUrls,
    };
  }

  if (params.mode === 'always') {
    return {
      shouldAttachGoogleSearch: true,
      shouldAttachUrlContext: detectedUrls.length > 0,
      reason: 'forced',
      detectedUrls,
    };
  }

  const norm = normalizePrompt(params.message);
  if (!norm) {
    return {
      shouldAttachGoogleSearch: false,
      shouldAttachUrlContext: false,
      reason: 'internal_only',
      detectedUrls,
    };
  }

  const hasExternalSignal =
    detectedUrls.length > 0 ||
    EXTERNAL_SIGNALS.some((sig) => norm.includes(sig));

  if (hasExternalSignal) {
    return {
      shouldAttachGoogleSearch: true,
      shouldAttachUrlContext: detectedUrls.length > 0,
      reason: 'external_or_hybrid_intent',
      detectedUrls,
    };
  }

  const hasInternalSignal = INTERNAL_ONLY_SIGNALS.some((sig) => norm.includes(sig));
  if (hasInternalSignal || params.hasAttachment) {
    return {
      shouldAttachGoogleSearch: false,
      shouldAttachUrlContext: false,
      reason: 'internal_only',
      detectedUrls,
    };
  }

  // Fallback for open general business questions: allow google_search only if phrased as market/external query
  const looksLikeQuestion = norm.includes('?') || norm.startsWith('como ') || norm.startsWith('quais ') || norm.startsWith('qual ') || norm.startsWith('onde ');
  if (looksLikeQuestion && (norm.includes('melhorar') || norm.includes('conselho') || norm.includes('ideia'))) {
    return {
      shouldAttachGoogleSearch: true,
      shouldAttachUrlContext: false,
      reason: 'external_or_hybrid_intent',
      detectedUrls,
    };
  }

  return {
    shouldAttachGoogleSearch: false,
    shouldAttachUrlContext: false,
    reason: 'internal_only',
    detectedUrls,
  };
}

export function extractWebSourcesFromSteps(
  steps: Array<Record<string, unknown>>
): { sources: WebSearchSource[]; searchExecuted: boolean } {
  const byUrl = new Map<string, WebSearchSource>();
  let searchExecuted = false;

  const addSource = (rawUrl: unknown, rawTitle?: unknown, rawDate?: unknown) => {
    if (typeof rawUrl !== 'string') return;
    const clean = sanitizeExternalWebUrl(rawUrl);
    if (!clean) return;
    const title =
      typeof rawTitle === 'string' && rawTitle.trim()
        ? rawTitle.trim().slice(0, 140)
        : clean.domain;
    const publishedAt =
      typeof rawDate === 'string' && rawDate.trim()
        ? rawDate.trim().slice(0, 40)
        : undefined;

    const existing = byUrl.get(clean.url);
    if (!existing) {
      byUrl.set(clean.url, {
        title,
        url: clean.url,
        domain: clean.domain,
        publishedAt,
      });
    } else if ((!existing.publishedAt && publishedAt) || (existing.title === existing.domain && title !== clean.domain)) {
      byUrl.set(clean.url, {
        ...existing,
        title: existing.title === existing.domain ? title : existing.title,
        publishedAt: existing.publishedAt || publishedAt,
      });
    }
  };

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const stepType = typeof step.type === 'string' ? step.type : '';

    if (
      stepType === 'google_search_call' ||
      stepType === 'google_search_result' ||
      stepType === 'url_context_call' ||
      stepType === 'url_context_result'
    ) {
      searchExecuted = true;
    }

    if (stepType === 'google_search_result' || stepType === 'url_context_result') {
      const results = Array.isArray(step.result) ? step.result : [];
      for (const r of results) {
        if (r && typeof r === 'object') {
          const item = r as Record<string, unknown>;
          addSource(item.url, item.title, item.published_date || item.date);
        }
      }
    }

    if (stepType === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (!block || typeof block !== 'object') continue;
        const b = block as Record<string, unknown>;
        if (b.type === 'text' && Array.isArray(b.annotations)) {
          for (const ann of b.annotations) {
            if (!ann || typeof ann !== 'object') continue;
            const a = ann as Record<string, unknown>;
            if (a.type === 'url_citation' && typeof a.url === 'string') {
              searchExecuted = true;
              addSource(a.url, a.title, a.published_date || a.date);
            }
          }
        }
      }
    }
  }

  return {
    sources: Array.from(byUrl.values()).slice(0, 12),
    searchExecuted,
  };
}
