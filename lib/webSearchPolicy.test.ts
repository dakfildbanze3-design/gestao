import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideWebSearchEligibility,
  extractPublicUrlsFromText,
  extractWebSourcesFromSteps,
  sanitizeExternalWebUrl,
} from './webSearchPolicy';

describe('webSearchPolicy', () => {
  it('avoids unnecessary web search for purely internal business queries', () => {
    const salesQuery = decideWebSearchEligibility({
      mode: 'auto',
      message: 'Quanto vendi esta semana?',
      webQuotaAllowed: true,
    });
    assert.equal(salesQuery.shouldAttachGoogleSearch, false);
    assert.equal(salesQuery.shouldAttachUrlContext, false);
    assert.equal(salesQuery.reason, 'internal_only');

    const profitQuery = decideWebSearchEligibility({
      mode: 'auto',
      message: 'Quanto lucrei este mês e quais produtos estão com stock baixo?',
      webQuotaAllowed: true,
    });
    assert.equal(profitQuery.shouldAttachGoogleSearch, false);
    assert.equal(profitQuery.reason, 'internal_only');
  });

  it('activates web search for market prices and Mozambique suppliers', () => {
    const priceQuery = decideWebSearchEligibility({
      mode: 'auto',
      message: 'Quais são os preços atuais dos computadores em Moçambique?',
      webQuotaAllowed: true,
    });
    assert.equal(priceQuery.shouldAttachGoogleSearch, true);
    assert.equal(priceQuery.reason, 'external_or_hybrid_intent');

    const supplierQuery = decideWebSearchEligibility({
      mode: 'auto',
      message: 'Procure fornecedores grossistas de bebidas em Maputo',
      webQuotaAllowed: true,
    });
    assert.equal(supplierQuery.shouldAttachGoogleSearch, true);
    assert.equal(supplierQuery.reason, 'external_or_hybrid_intent');
  });

  it('activates web search for hybrid business growth questions', () => {
    const hybridQuery = decideWebSearchEligibility({
      mode: 'auto',
      message: 'Como posso aumentar as minhas vendas e os lucros este trimestre?',
      webQuotaAllowed: true,
    });
    assert.equal(hybridQuery.shouldAttachGoogleSearch, true);
    assert.equal(hybridQuery.reason, 'external_or_hybrid_intent');
  });

  it('respects user overrides (off / always) and quota enforcement', () => {
    const offDecision = decideWebSearchEligibility({
      mode: 'off',
      message: 'Preços atuais do arroz em Maputo',
      webQuotaAllowed: true,
    });
    assert.equal(offDecision.shouldAttachGoogleSearch, false);
    assert.equal(offDecision.reason, 'disabled_by_user');

    const alwaysDecision = decideWebSearchEligibility({
      mode: 'always',
      message: 'Quanto vendi hoje?',
      webQuotaAllowed: true,
    });
    assert.equal(alwaysDecision.shouldAttachGoogleSearch, true);
    assert.equal(alwaysDecision.reason, 'forced');

    const quotaExceeded = decideWebSearchEligibility({
      mode: 'auto',
      message: 'Fornecedores em Moçambique',
      webQuotaAllowed: false,
    });
    assert.equal(quotaExceeded.shouldAttachGoogleSearch, false);
    assert.equal(quotaExceeded.reason, 'quota_exceeded');
  });

  it('blocks SSRF/private/local/non-HTTP URLs and routes spreadsheet URLs cleanly', () => {
    assert.equal(sanitizeExternalWebUrl('http://localhost:3000/secret'), null);
    assert.equal(sanitizeExternalWebUrl('http://127.0.0.1:8080/admin'), null);
    assert.equal(sanitizeExternalWebUrl('http://169.254.169.254/latest/meta-data'), null);
    assert.equal(sanitizeExternalWebUrl('http://10.0.0.5/internal'), null);
    assert.equal(sanitizeExternalWebUrl('http://[::1]/loopback'), null);
    assert.equal(sanitizeExternalWebUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeExternalWebUrl('https://user:pass@example.com'), null);

    const safe = sanitizeExternalWebUrl('https://www.at.gov.mz/iva-comercial');
    assert.ok(safe);
    assert.equal(safe.domain, 'at.gov.mz');

    const urls = extractPublicUrlsFromText(
      'Compare https://www.ine.gov.mz/dados e https://docs.google.com/spreadsheets/d/abc123/edit e http://127.0.0.1/hack'
    );
    assert.deepEqual(urls, ['https://www.ine.gov.mz/dados']);
  });

  it('extracts grounded citations with dates and reports zero-result searches accurately', () => {
    const withResults = extractWebSourcesFromSteps([
      { type: 'google_search_call', arguments: { query: 'preço cimento maputo' } },
      {
        type: 'google_search_result',
        result: [
          {
            title: 'Cotação de Materiais — Maputo',
            url: 'https://www.mercadomz.co.mz/cimento',
            published_date: '2026-12-20',
          },
          {
            title: 'Host Interno Bloqueado',
            url: 'http://192.168.1.10/intranet',
          },
        ],
      },
      {
        type: 'model_output',
        content: [
          {
            type: 'text',
            text: 'Resumo dos preços encontrados.',
            annotations: [
              {
                type: 'url_citation',
                title: 'Autoridade Tributária de Moçambique',
                url: 'https://www.at.gov.mz/normas',
                date: '2026-11-05',
              },
            ],
          },
        ],
      },
    ]);

    assert.equal(withResults.searchExecuted, true);
    assert.equal(withResults.sources.length, 2);
    assert.equal(withResults.sources[0].domain, 'mercadomz.co.mz');
    assert.equal(withResults.sources[0].publishedAt, '2026-12-20');
    assert.equal(withResults.sources[1].domain, 'at.gov.mz');
    assert.equal(withResults.sources[1].publishedAt, '2026-11-05');

    const zeroResults = extractWebSourcesFromSteps([
      { type: 'google_search_call', arguments: { query: 'produto inexistente xyz999' } },
      { type: 'google_search_result', result: [] },
    ]);
    assert.equal(zeroResults.searchExecuted, true);
    assert.equal(zeroResults.sources.length, 0);
  });
});
