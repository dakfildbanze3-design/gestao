import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLastSixMonthKeys,
  buildUsersCsv,
  escapeCsvCell,
  isUuidLike,
  parsePagination,
  sanitizeAdminText,
  validateAdminUserDelete,
  validateAdminUserMutation,
  validateAnnouncementPayload,
  validateFeedbackStatus,
} from './adminHelpers';

test('escapeCsvCell neutralizes formula injection prefixes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('+258840000000'), `"'+258840000000"`);
  assert.equal(escapeCsvCell('@cmd'), `"'@cmd"`);
  assert.equal(escapeCsvCell('Loja "Central"'), `"Loja ""Central"""`);
});

test('buildUsersCsv outputs UTF-8 BOM and escaped rows', () => {
  const csv = buildUsersCsv([
    {
      fullName: '=Evil Name',
      email: 'loja@exemplo.com',
      businessName: 'Mercado Maputo',
      role: 'owner',
      plan: 'pro',
      status: 'active',
      createdAt: '2026-12-01T10:00:00Z',
      metrics: { products: 12, transactions: 40, aiMessages: 8 },
    },
  ]);
  assert.ok(csv.startsWith('\uFEFF"Nome","Email"'));
  assert.ok(csv.includes(`"'=Evil Name"`));
  assert.ok(csv.includes('"Mercado Maputo"'));
});

test('validateAdminUserMutation blocks self-demotion and self-suspension', () => {
  const demoteSelf = validateAdminUserMutation({
    actorId: 'admin-1',
    targetId: 'admin-1',
    currentRole: 'admin',
    currentStatus: 'active',
    activeAdminCount: 2,
    patch: { role: 'owner' },
  });
  assert.equal(demoteSelf.ok, false);
  assert.equal(demoteSelf.statusCode, 400);

  const suspendSelf = validateAdminUserMutation({
    actorId: 'admin-1',
    targetId: 'admin-1',
    currentRole: 'admin',
    currentStatus: 'active',
    activeAdminCount: 2,
    patch: { status: 'suspended' },
  });
  assert.equal(suspendSelf.ok, false);
});

test('validateAdminUserMutation blocks removing the last active admin', () => {
  const result = validateAdminUserMutation({
    actorId: 'admin-2',
    targetId: 'admin-1',
    currentRole: 'admin',
    currentStatus: 'active',
    activeAdminCount: 1,
    patch: { role: 'owner' },
  });
  assert.equal(result.ok, false);
  assert.match(result.error || '', /último|pelo menos um/i);
});

test('validateAdminUserMutation accepts valid plan upgrade and suspension updates', () => {
  const result = validateAdminUserMutation({
    actorId: 'admin-1',
    targetId: 'user-2',
    currentRole: 'owner',
    currentStatus: 'active',
    activeAdminCount: 1,
    patch: {
      plan: 'pro',
      planExpiresAt: '2027-01-31T00:00:00Z',
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.updates?.plan, 'pro');
  assert.equal(result.updates?.plan_expires_at, '2027-01-31T00:00:00.000Z');
});

test('validateAdminUserDelete prevents self-delete and last-admin deletion', () => {
  assert.equal(
    validateAdminUserDelete({
      actorId: 'a',
      targetId: 'a',
      targetRole: 'admin',
      targetStatus: 'active',
      activeAdminCount: 2,
    }).ok,
    false
  );
  assert.equal(
    validateAdminUserDelete({
      actorId: 'a',
      targetId: 'b',
      targetRole: 'admin',
      targetStatus: 'active',
      activeAdminCount: 1,
    }).ok,
    false
  );
  assert.equal(
    validateAdminUserDelete({
      actorId: 'a',
      targetId: 'b',
      targetRole: 'owner',
      targetStatus: 'active',
      activeAdminCount: 1,
    }).ok,
    true
  );
});

test('validateFeedbackStatus and validateAnnouncementPayload validate inputs strictly', () => {
  assert.equal(validateFeedbackStatus('published'), 'published');
  assert.equal(validateFeedbackStatus('hidden'), 'hidden');
  assert.equal(validateFeedbackStatus('deleted'), null);

  assert.equal(validateAnnouncementPayload({ title: '', message: 'Teste' }).ok, false);
  const valid = validateAnnouncementPayload({
    title: '  Manutenção programada  ',
    message: 'Sistema em atualização às 23h.',
    severity: 'warning',
    isActive: true,
    expiresAt: '2027-01-01T00:00:00Z',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data?.title, 'Manutenção programada');
  assert.equal(valid.data?.severity, 'warning');
});

test('parsePagination, sanitizeAdminText, isUuidLike, and buildLastSixMonthKeys', () => {
  const params = new URLSearchParams('page=3&limit=999');
  assert.deepEqual(parsePagination(params, 20, 50), { page: 3, limit: 50, from: 100, to: 149 });
  assert.equal(sanitizeAdminText('abc\u0000def   ghi', 20), 'abc def ghi');
  assert.equal(isUuidLike('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuidLike('../etc/passwd'), false);

  const series = buildLastSixMonthKeys(new Date('2026-12-15T12:00:00Z'));
  assert.equal(series.length, 6);
  assert.equal(series[5].key, '2026-12');
  assert.equal(series[5].label, 'Dez');
  assert.equal(series[0].key, '2026-07');
});
