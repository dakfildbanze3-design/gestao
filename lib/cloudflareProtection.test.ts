import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TURNSTILE_SITE_KEY,
  createCloudflareClearanceToken,
  getCloudflareConfig,
  isSameOriginHost,
  normalizeCloudflareTeamDomain,
  parseTurnstileVerifyResult,
  resolveExpectedTurnstileHostnames,
  validateCloudflareAccessClaims,
  validateTurnstileResponseClaims,
  verifyCloudflareClearanceToken,
} from './cloudflareProtection';

test('normalizeCloudflareTeamDomain accepts valid slugs and cloudflareaccess.com hosts only', () => {
  assert.equal(normalizeCloudflareTeamDomain('minha-empresa'), 'minha-empresa.cloudflareaccess.com');
  assert.equal(
    normalizeCloudflareTeamDomain('https://Minha-Empresa.cloudflareaccess.com/login'),
    'minha-empresa.cloudflareaccess.com'
  );
  assert.equal(normalizeCloudflareTeamDomain('http://minha-empresa.cloudflareaccess.com'), null);
  assert.equal(normalizeCloudflareTeamDomain('evil.com'), null);
  assert.equal(normalizeCloudflareTeamDomain('127.0.0.1'), null);
  assert.equal(normalizeCloudflareTeamDomain(''), null);
});

test('getCloudflareConfig detects unconfigured, turnstile, access, and combined modes', () => {
  const emptyCfg = getCloudflareConfig({});
  assert.equal(emptyCfg.activeMode, 'unconfigured');
  assert.equal(emptyCfg.turnstileSiteKey, DEFAULT_TURNSTILE_SITE_KEY);

  assert.equal(
    getCloudflareConfig({
      CLOUDFLARE_TURNSTILE_SECRET_KEY: 'secret-456',
    }).activeMode,
    'turnstile'
  );

  assert.equal(
    getCloudflareConfig({
      NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY: 'site-123',
      CLOUDFLARE_TURNSTILE_SECRET_KEY: 'secret-456',
    }).activeMode,
    'turnstile'
  );

  assert.equal(
    getCloudflareConfig({
      CLOUDFLARE_ACCESS_TEAM_DOMAIN: 'equipa',
      CLOUDFLARE_ACCESS_AUD: 'aud-123',
    }).activeMode,
    'access'
  );

  assert.equal(
    getCloudflareConfig({
      NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY: 'site-123',
      CLOUDFLARE_TURNSTILE_SECRET_KEY: 'secret-456',
      CLOUDFLARE_ACCESS_TEAM_DOMAIN: 'equipa.cloudflareaccess.com',
      CLOUDFLARE_ACCESS_AUD: 'aud-123',
    }).activeMode,
    'access_and_turnstile'
  );

  // Site key without secret must stay unconfigured (fail-closed)
  assert.equal(
    getCloudflareConfig({
      NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY: 'site-only',
    }).activeMode,
    'unconfigured'
  );
});

test('resolveExpectedTurnstileHostnames prioritizes env allowlist and falls back to exact request host', () => {
  const fromEnv = resolveExpectedTurnstileHostnames(
    'app.exemplo.mz, https://admin.exemplo.mz:443/path',
    'localhost:3000'
  );
  assert.equal(fromEnv.has('app.exemplo.mz'), true);
  assert.equal(fromEnv.has('admin.exemplo.mz'), true);
  assert.equal(fromEnv.has('localhost'), false);

  const fromReq = resolveExpectedTurnstileHostnames(undefined, 'ais-dev.run.app:443');
  assert.deepEqual([...fromReq], ['ais-dev.run.app']);

  const empty = resolveExpectedTurnstileHostnames('', null);
  assert.equal(empty.size, 0);
});

test('validateTurnstileResponseClaims enforces success, exact action, hostname, and replay errors', () => {
  const allowed = new Set(['app.exemplo.mz']);

  assert.equal(
    validateTurnstileResponseClaims({
      result: { success: true, action: 'admin_access', hostname: 'app.exemplo.mz', errorCodes: [] },
      expectedAction: 'admin_access',
      expectedHostnames: allowed,
    }).ok,
    true
  );

  // Missing or mismatched action must fail closed
  assert.equal(
    validateTurnstileResponseClaims({
      result: { success: true, hostname: 'app.exemplo.mz', errorCodes: [] },
      expectedAction: 'admin_access',
      expectedHostnames: allowed,
    }).ok,
    false
  );
  assert.equal(
    validateTurnstileResponseClaims({
      result: { success: true, action: 'login', hostname: 'app.exemplo.mz', errorCodes: [] },
      expectedAction: 'admin_access',
      expectedHostnames: allowed,
    }).ok,
    false
  );

  // Unauthorized hostname must fail closed
  assert.equal(
    validateTurnstileResponseClaims({
      result: { success: true, action: 'admin_access', hostname: 'evil.com', errorCodes: [] },
      expectedAction: 'admin_access',
      expectedHostnames: allowed,
    }).ok,
    false
  );

  // Duplicate/replayed token
  const replay = validateTurnstileResponseClaims({
    result: { success: false, errorCodes: ['timeout-or-duplicate'] },
    expectedAction: 'admin_access',
    expectedHostnames: allowed,
  });
  assert.equal(replay.ok, false);
  assert.match(replay.error || '', /expirou|utilizado/i);

  // Invalid secret key
  const badSecret = validateTurnstileResponseClaims({
    result: { success: false, errorCodes: ['invalid-input-secret'] },
    expectedAction: 'admin_access',
    expectedHostnames: allowed,
  });
  assert.equal(badSecret.ok, false);
  assert.match(badSecret.error || '', /secreta/i);
});

test('clearance token verifies for matching user within TTL and rejects tampering/expiry', () => {
  const secret = 'test-signing-secret-0123456789';
  const nowMs = 1_700_000_000_000;
  const token = createCloudflareClearanceToken('user-abc', {
    secret,
    nowMs,
    ttlMs: 60_000,
  });

  assert.equal(verifyCloudflareClearanceToken(token, 'user-abc', { secret, nowMs: nowMs + 10_000 }), true);
  assert.equal(verifyCloudflareClearanceToken(token, 'user-other', { secret, nowMs: nowMs + 10_000 }), false);
  assert.equal(verifyCloudflareClearanceToken(token, 'user-abc', { secret, nowMs: nowMs + 60_000 }), false);
  assert.equal(verifyCloudflareClearanceToken(`${token}x`, 'user-abc', { secret, nowMs }), false);
  assert.equal(verifyCloudflareClearanceToken(token, 'user-abc', { secret: 'wrong', nowMs }), false);
});

test('isSameOriginHost validates origin host strictly', () => {
  assert.equal(isSameOriginHost('https://app.exemplo.mz', 'app.exemplo.mz'), true);
  assert.equal(isSameOriginHost('https://evil.exemplo.mz', 'app.exemplo.mz'), false);
  assert.equal(isSameOriginHost('not-a-url', 'app.exemplo.mz'), false);
});

test('parseTurnstileVerifyResult handles valid and malformed payloads safely', () => {
  assert.deepEqual(parseTurnstileVerifyResult(null), {
    success: false,
    errorCodes: ['invalid-response'],
  });
  assert.deepEqual(
    parseTurnstileVerifyResult({ success: true, hostname: 'app.exemplo.mz', action: 'admin_access' }),
    { success: true, hostname: 'app.exemplo.mz', action: 'admin_access', errorCodes: [] }
  );
});

test('validateCloudflareAccessClaims enforces issuer, audience, exp, and nbf', () => {
  const iss = 'https://equipa.cloudflareaccess.com';
  const aud = 'aud-xyz';
  const nowSec = 1000;

  assert.equal(
    validateCloudflareAccessClaims({ iss, aud: [aud], exp: 1500, nbf: 900 }, iss, aud, nowSec),
    true
  );
  assert.equal(
    validateCloudflareAccessClaims({ iss: 'https://other.cloudflareaccess.com', aud, exp: 1500 }, iss, aud, nowSec),
    false
  );
  assert.equal(
    validateCloudflareAccessClaims({ iss, aud: 'wrong-aud', exp: 1500 }, iss, aud, nowSec),
    false
  );
  assert.equal(
    validateCloudflareAccessClaims({ iss, aud, exp: 999 }, iss, aud, nowSec),
    false
  );
  assert.equal(
    validateCloudflareAccessClaims({ iss, aud, exp: 1500, nbf: 2000 }, iss, aud, nowSec),
    false
  );
});
