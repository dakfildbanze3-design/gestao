import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTH_FALLBACK_TIMEOUT_MS,
  DARK_MODE_INIT_SCRIPT,
  evaluateCloudHydrationOutcome,
  isEmailAccountUnconfirmed,
  isEmailConfirmationCallbackUrl,
  sanitizeNextRoute,
  shouldRedirectAuthenticatedFromAuth,
} from './initHelpers';

test('DARK_MODE_INIT_SCRIPT is static, safe, and reads business_dark_mode', () => {
  assert.ok(DARK_MODE_INIT_SCRIPT.includes('business_dark_mode'));
  assert.ok(DARK_MODE_INIT_SCRIPT.includes("classList.add('dark')"));
  assert.ok(!DARK_MODE_INIT_SCRIPT.includes('fetch('));
});

test('AUTH_FALLBACK_TIMEOUT_MS is tuned to 2000ms', () => {
  assert.equal(AUTH_FALLBACK_TIMEOUT_MS, 2000);
});

test('sanitizeNextRoute allows internal workspace/admin paths and blocks open redirects', () => {
  assert.equal(sanitizeNextRoute(null), '/painel');
  assert.equal(sanitizeNextRoute('/estoque'), '/estoque');
  assert.equal(sanitizeNextRoute('/vendas?filtro=hoje'), '/vendas?filtro=hoje');
  assert.equal(sanitizeNextRoute('/558'), '/558');
  assert.equal(sanitizeNextRoute('//evil.example/phish'), '/painel');
  assert.equal(sanitizeNextRoute('https://evil.example'), '/painel');
  assert.equal(sanitizeNextRoute('/\\evil.example'), '/painel');
  assert.equal(sanitizeNextRoute('/rota-desconhecida'), '/painel');
});

test('shouldRedirectAuthenticatedFromAuth redirects signed-in users except during password recovery', () => {
  assert.equal(
    shouldRedirectAuthenticatedFromAuth({
      routeType: 'auth',
      isAuthenticated: true,
      authLoading: false,
      isRecoveryFlow: false,
    }),
    true
  );

  assert.equal(
    shouldRedirectAuthenticatedFromAuth({
      routeType: 'auth',
      isAuthenticated: true,
      authLoading: false,
      isRecoveryFlow: true,
    }),
    false
  );

  assert.equal(
    shouldRedirectAuthenticatedFromAuth({
      routeType: 'auth',
      isAuthenticated: true,
      authLoading: true,
      isRecoveryFlow: false,
    }),
    false
  );

  assert.equal(
    shouldRedirectAuthenticatedFromAuth({
      routeType: 'onboarding',
      isAuthenticated: true,
      authLoading: false,
      isRecoveryFlow: false,
    }),
    false
  );
});

test('evaluateCloudHydrationOutcome distinguishes empty valid accounts from cloud fetch errors', () => {
  assert.equal(
    evaluateCloudHydrationOutcome({
      productsOk: true,
      transactionsOk: true,
      debtsOk: true,
      myDebtsOk: true,
      settingsOk: false,
    }),
    'ready'
  );

  assert.equal(
    evaluateCloudHydrationOutcome({
      productsOk: false,
      transactionsOk: true,
      debtsOk: true,
      myDebtsOk: true,
    }),
    'error'
  );

  assert.equal(
    evaluateCloudHydrationOutcome({
      productsOk: true,
      transactionsOk: true,
      debtsOk: false,
      myDebtsOk: true,
    }),
    'error'
  );
});

test('isEmailConfirmationCallbackUrl detects confirmed, code, token_hash, and magiclink/signup redirects', () => {
  assert.equal(isEmailConfirmationCallbackUrl('?confirmed=1', ''), true);
  assert.equal(isEmailConfirmationCallbackUrl('?code=abc123', ''), true);
  assert.equal(isEmailConfirmationCallbackUrl('', '#access_token=tok&type=signup'), true);
  assert.equal(isEmailConfirmationCallbackUrl('?token_hash=xyz&type=email', ''), true);
  assert.equal(isEmailConfirmationCallbackUrl('?next=%2Fpainel', ''), false);
  assert.equal(isEmailConfirmationCallbackUrl('', ''), false);
});

test('isEmailAccountUnconfirmed enforces confirmation on email/password accounts while allowing OAuth', () => {
  // Missing confirmation timestamp -> blocked
  assert.equal(
    isEmailAccountUnconfirmed({
      provider: 'email',
      identityProviders: ['email'],
      emailConfirmedAt: null,
      confirmedAt: null,
    }),
    true
  );

  // App-level pending verification flag overrides server confirmation when Confirm email is OFF in Supabase
  assert.equal(
    isEmailAccountUnconfirmed({
      provider: 'email',
      identityProviders: ['email'],
      appPendingFlag: true,
      emailConfirmedAt: '2026-01-01T00:00:00Z',
    }),
    true
  );

  // Confirmed email account without pending flag -> allowed
  assert.equal(
    isEmailAccountUnconfirmed({
      provider: 'email',
      identityProviders: ['email'],
      appPendingFlag: false,
      emailConfirmedAt: '2026-01-01T00:00:00Z',
    }),
    false
  );

  // Google OAuth account -> allowed
  assert.equal(
    isEmailAccountUnconfirmed({
      provider: 'google',
      identityProviders: ['google'],
      appPendingFlag: false,
      emailConfirmedAt: null,
    }),
    false
  );
});
