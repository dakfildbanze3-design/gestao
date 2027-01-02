import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_QUOTAS,
  evaluateQuotaDecision,
  getUtcDayAndMonthBounds,
  resolveEffectivePlan,
} from './aiQuotas';

describe('aiQuotas', () => {
  it('resolveEffectivePlan handles free, active pro, indefinite pro, and expired pro', () => {
    const now = Date.UTC(2026, 4, 15, 12, 0, 0);

    assert.equal(resolveEffectivePlan('free', null, now), 'free');
    assert.equal(resolveEffectivePlan(null, null, now), 'free');
    assert.equal(resolveEffectivePlan('pro', null, now), 'pro');
    assert.equal(resolveEffectivePlan('pro', '2026-06-01T00:00:00.000Z', now), 'pro');
    assert.equal(resolveEffectivePlan('pro', '2026-05-10T00:00:00.000Z', now), 'free');
  });

  it('allows requests when usage and burst are below plan thresholds', () => {
    const decision = evaluateQuotaDecision({
      plan: 'free',
      scope: 'chat',
      dailyUsed: 5,
      monthlyUsed: 42,
      burstAllowed: true,
      burstRetryAfterSec: 0,
      now: new Date('2026-05-15T10:00:00.000Z'),
    });

    assert.equal(decision.allowed, true);
    assert.equal(decision.dailyMax, PLAN_QUOTAS.free.chat.dailyMax);
    assert.equal(decision.dailyRemaining, PLAN_QUOTAS.free.chat.dailyMax - 5);
    assert.equal(decision.monthlyMax, PLAN_QUOTAS.free.chat.monthlyMax);
    assert.equal(decision.monthlyRemaining, PLAN_QUOTAS.free.chat.monthlyMax - 42);
  });

  it('blocks when daily quota is exhausted and returns upgrade hint for free plan', () => {
    const decision = evaluateQuotaDecision({
      plan: 'free',
      scope: 'report',
      dailyUsed: PLAN_QUOTAS.free.report.dailyMax,
      monthlyUsed: PLAN_QUOTAS.free.report.dailyMax,
      burstAllowed: true,
      burstRetryAfterSec: 0,
      now: new Date('2026-05-15T12:00:00.000Z'),
    });

    assert.equal(decision.allowed, false);
    assert.equal(decision.reason, 'daily');
    assert.equal(decision.dailyRemaining, 0);
    assert.ok(decision.retryAfterSec >= 60);
    assert.match(decision.message || '', /Plano Empresarial/);
  });

  it('blocks when monthly quota is exhausted', () => {
    const decision = evaluateQuotaDecision({
      plan: 'pro',
      scope: 'sheets_ai_map',
      dailyUsed: 1,
      monthlyUsed: PLAN_QUOTAS.pro.sheets_ai_map.monthlyMax,
      burstAllowed: true,
      burstRetryAfterSec: 0,
      now: new Date('2026-05-15T12:00:00.000Z'),
    });

    assert.equal(decision.allowed, false);
    assert.equal(decision.reason, 'monthly');
    assert.equal(decision.monthlyRemaining, 0);
    assert.doesNotMatch(decision.message || '', /Faça upgrade/);
  });

  it('blocks when burst window is exceeded even if daily/monthly quotas remain', () => {
    const decision = evaluateQuotaDecision({
      plan: 'pro',
      scope: 'chat',
      dailyUsed: 10,
      monthlyUsed: 20,
      burstAllowed: false,
      burstRetryAfterSec: 47,
      now: new Date('2026-05-15T12:00:00.000Z'),
    });

    assert.equal(decision.allowed, false);
    assert.equal(decision.reason, 'burst');
    assert.equal(decision.retryAfterSec, 47);
    assert.match(decision.message || '', /47s/);
  });

  it('computes accurate UTC day and month boundaries', () => {
    const now = new Date('2026-05-15T23:50:00.000Z');
    const bounds = getUtcDayAndMonthBounds(now);
    assert.equal(bounds.dayStartIso, '2026-05-15T00:00:00.000Z');
    assert.equal(bounds.monthStartIso, '2026-05-01T00:00:00.000Z');
    assert.equal(bounds.secondsUntilNextDay, 600);
    assert.ok(bounds.secondsUntilNextMonth > bounds.secondsUntilNextDay);
  });

  it('enforces web_search quotas separately for free and pro plans', () => {
    const freeBlocked = evaluateQuotaDecision({
      plan: 'free',
      scope: 'web_search',
      dailyUsed: PLAN_QUOTAS.free.web_search.dailyMax,
      monthlyUsed: PLAN_QUOTAS.free.web_search.dailyMax,
      burstAllowed: true,
      burstRetryAfterSec: 0,
      now: new Date('2026-05-15T12:00:00.000Z'),
    });
    assert.equal(freeBlocked.allowed, false);
    assert.equal(freeBlocked.reason, 'daily');
    assert.match(freeBlocked.message || '', /pesquisas em tempo real/);

    const proAllowed = evaluateQuotaDecision({
      plan: 'pro',
      scope: 'web_search',
      dailyUsed: PLAN_QUOTAS.free.web_search.dailyMax,
      monthlyUsed: 20,
      burstAllowed: true,
      burstRetryAfterSec: 0,
      now: new Date('2026-05-15T12:00:00.000Z'),
    });
    assert.equal(proAllowed.allowed, true);
    assert.equal(proAllowed.dailyMax, PLAN_QUOTAS.pro.web_search.dailyMax);
  });
});
