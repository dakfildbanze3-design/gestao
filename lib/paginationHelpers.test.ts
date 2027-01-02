import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIlikeOrFilter,
  chunkArray,
  fetchAllRangePages,
  mergePaginatedBatches,
  sanitizePostgrestSearch,
} from './paginationHelpers';

test('sanitizePostgrestSearch strips PostgREST filter operators and wildcards', () => {
  assert.equal(sanitizePostgrestSearch('  João, (admin)%_*;  '), 'João admin');
  assert.equal(sanitizePostgrestSearch(null), '');
  assert.equal(sanitizePostgrestSearch('a'.repeat(120), 20).length, 20);
});

test('buildIlikeOrFilter generates safe PostgREST OR queries only for valid columns', () => {
  assert.equal(
    buildIlikeOrFilter(['full_name', 'email', 'bad;col'], 'Maria, (teste)'),
    'full_name.ilike.%Maria teste%,email.ilike.%Maria teste%'
  );
  assert.equal(buildIlikeOrFilter(['full_name'], ',,,***()'), null);
});

test('chunkArray splits arrays into bounded batches cleanly', () => {
  assert.deepEqual(chunkArray([], 500), []);
  assert.deepEqual(chunkArray([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test('mergePaginatedBatches preserves order and deduplicates rows by id', () => {
  const merged = mergePaginatedBatches([
    [{ id: '1', name: 'A' }, { id: '2', name: 'B' }],
    [{ id: '2', name: 'B-dup' }, { id: '3', name: 'C' }],
  ]);
  assert.deepEqual(merged, [
    { id: '1', name: 'A' },
    { id: '2', name: 'B' },
    { id: '3', name: 'C' },
  ]);
});

test('fetchAllRangePages iterates across multiple ranges beyond 1,000 rows cleanly', async () => {
  const totalRows = 2350;
  const dataset = Array.from({ length: totalRows }, (_, idx) => ({
    id: `row-${idx}`,
    value: idx,
  }));

  const seenRanges: Array<[number, number]> = [];
  const res = await fetchAllRangePages(
    async (from, to) => {
      seenRanges.push([from, to]);
      return { data: dataset.slice(from, to + 1), error: null };
    },
    { pageSize: 1000, maxRows: 10000 }
  );

  assert.equal(res.error, null);
  assert.equal(res.truncated, false);
  assert.equal(res.data.length, totalRows);
  assert.deepEqual(seenRanges, [
    [0, 999],
    [1000, 1999],
    [2000, 2999],
  ]);
});

test('fetchAllRangePages stops cleanly at maxRows and reports truncated', async () => {
  const dataset = Array.from({ length: 50 }, (_, idx) => ({ id: `r-${idx}` }));
  const res = await fetchAllRangePages(
    async (from, to) => ({ data: dataset.slice(from, to + 1), error: null }),
    { pageSize: 10, maxRows: 20 }
  );

  assert.equal(res.error, null);
  assert.equal(res.truncated, true);
  assert.equal(res.data.length, 20);
});
