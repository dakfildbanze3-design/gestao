export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/**
 * Removes characters with special syntax in PostgREST `.or(...)` filter expressions
 * and LIKE wildcards so user search terms are treated safely as literal substrings.
 */
export function sanitizePostgrestSearch(value: unknown, maxLen = 80): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[(),*\\;%_'"`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Builds a safe PostgREST `.or()` filter expression across multiple text columns.
 */
export function buildIlikeOrFilter(columns: string[], query: unknown, maxLen = 80): string | null {
  const clean = sanitizePostgrestSearch(query, maxLen);
  if (!clean || columns.length === 0) return null;
  const safeCols = columns.filter((col) => /^[a-z_][a-z0-9_]*$/i.test(col));
  if (safeCols.length === 0) return null;
  return safeCols.map((col) => `${col}.ilike.%${clean}%`).join(',');
}

/**
 * Splits large payloads into bounded chunks to avoid PostgREST request-size ceilings.
 */
export function chunkArray<T>(items: T[], chunkSize = 500): T[][] {
  if (items.length === 0) return [];
  const safeSize = Math.max(1, Math.floor(chunkSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Merges ordered batches and deduplicates by string `id` when present,
 * preventing duplicates when rows shift concurrently between range pages.
 */
export function mergePaginatedBatches<T>(batches: T[][]): T[] {
  const result: T[] = [];
  const seenIds = new Set<string>();

  for (const batch of batches) {
    for (const item of batch) {
      if (item && typeof item === 'object' && 'id' in item) {
        const rawId = (item as { id?: unknown }).id;
        if (typeof rawId === 'string' && rawId.length > 0) {
          if (seenIds.has(rawId)) continue;
          seenIds.add(rawId);
        }
      }
      result.push(item);
    }
  }

  return result;
}

export async function fetchAllRangePages<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  options: { pageSize?: number; maxRows?: number } = {}
): Promise<{ data: T[]; error: string | null; truncated: boolean }> {
  const pageSize = Math.min(1000, Math.max(1, Math.floor(options.pageSize ?? 1000)));
  const maxRows = Math.max(pageSize, Math.floor(options.maxRows ?? 25000));
  const batches: T[][] = [];
  let from = 0;
  let truncated = false;

  while (from < maxRows) {
    const to = from + pageSize - 1;
    const { data, error } = await fetchPage(from, to);
    if (error || !data) {
      return {
        data: mergePaginatedBatches(batches),
        error: error?.message || 'Erro ao carregar dados paginados.',
        truncated: false,
      };
    }

    if (data.length > 0) {
      batches.push(data);
    }

    if (data.length < pageSize) {
      break;
    }

    from += pageSize;
    if (from >= maxRows) {
      truncated = true;
      break;
    }
  }

  return {
    data: mergePaginatedBatches(batches),
    error: null,
    truncated,
  };
}
