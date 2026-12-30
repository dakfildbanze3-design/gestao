import * as XLSX from 'xlsx';
import dns from 'node:dns/promises';
import net from 'node:net';

export interface ParsedSpreadsheetSheet {
  name: string;
  headers: string[];
  totalRows: number;
  rows: Array<Record<string, string | number | boolean>>;
  truncated: boolean;
}

export interface ParsedSpreadsheetResult {
  sourceName: string;
  sheets: ParsedSpreadsheetSheet[];
  totalRows: number;
  promptSummary: string;
}

const MAX_REMOTE_BYTES = 5 * 1024 * 1024;
const MAX_ROWS_PER_SHEET = 120;
const MAX_COLS_PER_SHEET = 28;
const FETCH_TIMEOUT_MS = 12_000;

function isPrivateOrBlockedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // Private
  if (a === 192 && b === 168) return true; // Private
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const ver = net.isIP(clean);
  if (ver === 4) {
    return isPrivateOrBlockedIpv4(clean);
  }
  if (ver === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // ULA (fc00::/7)
    if (
      clean.startsWith('fe8') ||
      clean.startsWith('fe9') ||
      clean.startsWith('fea') ||
      clean.startsWith('feb')
    ) {
      return true; // Link-local (fe80::/10)
    }
    if (clean.startsWith('ff')) return true; // Multicast
    if (
      clean.startsWith('64:ff9b:') || // NAT64
      clean.startsWith('100::') || // Discard
      clean.startsWith('2001:0:') || // Teredo
      clean.startsWith('2001:0000:') ||
      clean.startsWith('2002:') // 6to4
    ) {
      return true;
    }
    if (clean.startsWith('::ffff:')) {
      const mapped = clean.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrBlockedIpv4(mapped);
    }
    return false;
  }
  return true;
}

async function assertPublicExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('O endereço da planilha não é um URL válido.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas links web (https:// ou http://) são suportados.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Links com credenciais incorporadas não são permitidos.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    host.endsWith('.lan')
  ) {
    throw new Error('Endereços locais ou internos não são permitidos.');
  }

  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error('Endereços IP privados ou reservados não são permitidos.');
    }
    return parsed;
  }

  let resolved: Array<{ address: string }>;
  try {
    resolved = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error('Não foi possível resolver o domínio da planilha externa.');
  }

  if (!resolved || resolved.length === 0) {
    throw new Error('O domínio informado não possui endereço público acessível.');
  }

  for (const entry of resolved) {
    if (isPrivateOrBlockedIp(entry.address)) {
      throw new Error('O domínio aponta para uma rede privada e foi bloqueado por segurança.');
    }
  }

  return parsed;
}

export function normalizeExternalSpreadsheetUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  const host = parsed.hostname.toLowerCase();

  // Google Sheets: rewrite /edit /view /htmlview etc. to safe xlsx export keeping gid
  if (host === 'docs.google.com' && parsed.pathname.includes('/spreadsheets/d/')) {
    if (parsed.pathname.includes('/spreadsheets/d/e/')) {
      // Published Google Sheet URL -> force CSV output if not already specified
      const pubUrl = new URL(trimmed);
      if (!pubUrl.pathname.endsWith('/pub')) {
        pubUrl.pathname = pubUrl.pathname.replace(/\/(pubhtml|htmlview).*$/, '/pub');
      }
      pubUrl.searchParams.set('output', 'csv');
      return pubUrl.toString();
    }
    const idMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (idMatch?.[1]) {
      const sheetId = idMatch[1];
      const gidMatch = `${parsed.search}${parsed.hash}`.match(/gid=(\d+)/);
      const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
      exportUrl.searchParams.set('format', 'xlsx');
      if (gidMatch?.[1]) {
        exportUrl.searchParams.set('gid', gidMatch[1]);
      }
      return exportUrl.toString();
    }
  }

  // Dropbox share links -> direct download
  if ((host === 'www.dropbox.com' || host === 'dropbox.com') && parsed.searchParams.get('dl') !== '1') {
    const copy = new URL(trimmed);
    copy.searchParams.set('dl', '1');
    return copy.toString();
  }

  return trimmed;
}

function sanitizeCellValue(val: unknown): string | number | boolean {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Number(val.toFixed(4)) : 0;
  }
  if (typeof val === 'boolean') return val;
  return String(val)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, 240);
}

function buildWorkbookPromptSummary(sourceName: string, sheets: ParsedSpreadsheetSheet[]): string {
  const sections: string[] = [];
  sections.push(`PLANILHA EXTERNA: "${sourceName}"`);

  for (const sheet of sheets.slice(0, 4)) {
    sections.push(
      `--- Folha "${sheet.name}" (${sheet.totalRows} linhas${sheet.truncated ? `, exibindo ${sheet.rows.length}` : ''}) ---`
    );
    sections.push(`Colunas: ${sheet.headers.join(' | ')}`);
    const maxSample = Math.min(sheet.rows.length, 80);
    for (let i = 0; i < maxSample; i++) {
      const row = sheet.rows[i];
      const vals = sheet.headers.map((h) => String(row[h] ?? ''));
      sections.push(`L${i + 1}: ${vals.join(' | ')}`);
    }
    if (sheet.rows.length > maxSample) {
      sections.push(`... (+${sheet.rows.length - maxSample} linhas adicionais)`);
    }
  }

  return sections.join('\n').slice(0, 36000);
}

function extractWorkbook(workbook: XLSX.WorkBook, sourceName: string): ParsedSpreadsheetResult {
  const sheets: ParsedSpreadsheetSheet[] = [];
  let totalRows = 0;

  for (const sheetName of workbook.SheetNames.slice(0, 8)) {
    const ws = workbook.Sheets[sheetName];
    if (!ws) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      blankrows: false,
      defval: '',
    });

    if (!matrix || matrix.length === 0) continue;

    // Locate the first non-empty header row
    let headerIdx = 0;
    for (let i = 0; i < Math.min(matrix.length, 10); i++) {
      const candidate = matrix[i];
      if (Array.isArray(candidate) && candidate.filter((c) => String(c ?? '').trim() !== '').length >= 2) {
        headerIdx = i;
        break;
      }
    }

    const rawHeaders = Array.isArray(matrix[headerIdx]) ? matrix[headerIdx] : [];
    const seenHeaders = new Set<string>();
    const headers: string[] = [];

    for (let colIdx = 0; colIdx < Math.min(rawHeaders.length, MAX_COLS_PER_SHEET); colIdx++) {
      let label = String(rawHeaders[colIdx] ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, 60);
      if (!label) label = `Coluna_${colIdx + 1}`;
      let uniqueLabel = label;
      let suffix = 2;
      while (seenHeaders.has(uniqueLabel.toLowerCase())) {
        uniqueLabel = `${label}_${suffix++}`;
      }
      seenHeaders.add(uniqueLabel.toLowerCase());
      headers.push(uniqueLabel);
    }

    if (headers.length === 0) continue;

    const dataRows = matrix.slice(headerIdx + 1).filter((row) => {
      if (!Array.isArray(row)) return false;
      return row.some((cell) => String(cell ?? '').trim() !== '');
    });

    const truncated = dataRows.length > MAX_ROWS_PER_SHEET;
    const limitedRows = dataRows.slice(0, MAX_ROWS_PER_SHEET).map((row) => {
      const obj: Record<string, string | number | boolean> = {};
      for (let colIdx = 0; colIdx < headers.length; colIdx++) {
        obj[headers[colIdx]] = sanitizeCellValue(row[colIdx]);
      }
      return obj;
    });

    totalRows += dataRows.length;
    sheets.push({
      name: sheetName,
      headers,
      totalRows: dataRows.length,
      rows: limitedRows,
      truncated,
    });
  }

  if (sheets.length === 0) {
    throw new Error('A planilha não contém linhas ou colunas legíveis.');
  }

  return {
    sourceName,
    sheets,
    totalRows,
    promptSummary: buildWorkbookPromptSummary(sourceName, sheets),
  };
}

export function parseSpreadsheetBuffer(buffer: Buffer, sourceName = 'planilha.xlsx'): ParsedSpreadsheetResult {
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    cellDates: true,
    cellHTML: false,
    cellFormula: false,
    cellStyles: false,
    cellNF: false,
    WTF: false,
  });
  return extractWorkbook(workbook, sourceName);
}

export function parseSpreadsheetText(rawText: string, sourceName = 'tabela.csv'): ParsedSpreadsheetResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Nenhum dado de tabela foi fornecido.');
  }

  const workbook = XLSX.read(trimmed, {
    type: 'string',
    cellDates: true,
    cellHTML: false,
    cellFormula: false,
    cellStyles: false,
    cellNF: false,
    WTF: false,
  });
  return extractWorkbook(workbook, sourceName);
}

export async function fetchAndParseExternalSpreadsheet(rawUrl: string): Promise<ParsedSpreadsheetResult> {
  const normalizedUrl = normalizeExternalSpreadsheetUrl(rawUrl);
  let currentUrl = await assertPublicExternalUrl(normalizedUrl);
  let response: Response | null = null;

  for (let redirects = 0; redirects < 4; redirects++) {
    const res = await fetch(currentUrl.toString(), {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': 'GestaoDeNegocio-SheetConnector/1.0',
        Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,application/vnd.ms-excel,*/*',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Redirecionamento inválido retornado pelo servidor da planilha.');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertPublicExternalUrl(nextUrl);
      continue;
    }

    response = res;
    break;
  }

  if (!response) {
    throw new Error('Muitos redirecionamentos ao aceder ao link da planilha.');
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'A planilha está privada. No Google Sheets, clique em Partilhar -> "Qualquer pessoa com o link pode ver".'
      );
    }
    throw new Error(`Não foi possível descarregar a planilha (HTTP ${response.status}).`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(
      'O link abriu uma página HTML (login/visualização) em vez de um ficheiro de planilha. No Google Sheets, ative "Qualquer pessoa com o link pode ver" ou use "Publicar na web" em CSV.'
    );
  }

  const declaredLen = Number(response.headers.get('content-length') || 0);
  if (declaredLen > MAX_REMOTE_BYTES) {
    throw new Error('A planilha remota excede o limite de 5 MB.');
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > MAX_REMOTE_BYTES) {
      throw new Error('A planilha remota excede o limite de 5 MB.');
    }
    return parseSpreadsheetBuffer(Buffer.from(ab), currentUrl.hostname);
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REMOTE_BYTES) {
        throw new Error('A planilha remota excede o limite máximo de 5 MB.');
      }
      chunks.push(value);
    }
  }

  const buffer = Buffer.concat(chunks);
  const pathParts = currentUrl.pathname.split('/').filter(Boolean);
  const fallbackName = pathParts[pathParts.length - 1] || currentUrl.hostname;
  return parseSpreadsheetBuffer(buffer, fallbackName);
}
