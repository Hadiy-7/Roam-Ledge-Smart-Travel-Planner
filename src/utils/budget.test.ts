import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeTripPlan } from '../data/tripData.ts';
import type { SelectedLiveQuote } from '../types/travel.ts';
import { computeBudgetSummary, computeStayNights, computeTravelDays } from './budget.ts';
import { buildSearchFingerprint } from './freshness.ts';

describe('date math', () => {
  it('computes stay nights and inclusive travel days', () => {
    assert.equal(computeStayNights('2026-08-10', '2026-08-13'), 3);
    assert.equal(computeStayNights('2026-08-10', '2026-08-10'), 1);
    assert.equal(computeTravelDays('2026-08-10', '2026-08-12'), 3);
    assert.equal(computeTravelDays('2026-08-10', '2026-08-10'), 1);
  });
});

describe('computeBudgetSummary', () => {
  it('separates fresh live quotes from user estimates and tracks missing categories', () => {
    const plan = normalizeTripPlan({
      id: 'plan-b',
      name: 'Budget Test',
      origin: 'Bengaluru',
      dest: 'Mysuru',
      departureDate: '2026-08-10',
      returnDate: '2026-08-12', // 3 travel days
      checkIn: '2026-08-10',
      checkOut: '2026-08-12', // 2 nights
      travellers: 2,
      passengerCategories: { adults: 2, children: 0, seniors: 0 },
      guests: 2,
      rooms: 2,
      budget: 15000,
      budgetAssumptions: {
        outboundEstimate: 1000, // should be overridden by live quote
        returnEstimate: 900,
        roomNightEstimate: 1500, // 1500 * 2 rooms * 2 nights = 6000
        localRidesEstimate: null, // missing
        mealsPerPersonDayEstimate: 300, // 300 * 2 travellers * 3 days = 1800
        attractionFeesEstimate: 400,
        taxesAndFeesEstimate: null,
        contingencyEstimate: 500,
      },
    });
    const fp = buildSearchFingerprint(plan);
    const now = Date.parse('2026-08-01T10:00:00.000Z');
    const quotes: SelectedLiveQuote[] = [
      {
        id: 'q-out',
        planId: 'plan-b',
        fingerprint: fp,
        category: 'outbound',
        providerName: 'IRCTC',
        itemLabel: 'Morning Exp',
        amount: 1200,
        taxesAndFees: 55,
        checkedAt: '2026-08-01T09:50:00.000Z',
        expiresAt: '2026-08-01T10:30:00.000Z',
        sourceUrl: 'https://www.irctc.co.in/nget/train-search',
      },
    ];

    const summary = computeBudgetSummary(plan, quotes, fp, now);
    assert.equal(summary.nights, 2);
    assert.equal(summary.travelDays, 3);
    // Live quotes: outbound 1200 + quoted taxes 55 = 1255
    assert.equal(summary.liveQuotesTotal, 1255);
    // User estimates: return 900 + stay 6000 + meals 1800 + attractions 400 + contingency 500 = 9600
    assert.equal(summary.userEstimatesTotal, 9600);
    assert.equal(summary.plannedTotal, 10855);
    assert.deepEqual(summary.missingCategories, ['Local rides']);
    assert.equal(summary.hasOnlyPartialData, true);
    assert.equal(summary.isOverBudget, false);
    assert.equal(summary.isUnderBudget, true);
    assert.equal(summary.difference, 4145);
    assert.equal(summary.percentUsed, Math.round((10855 / 15000) * 100));
  });

  it('drops stale quotes and never treats missing categories as zero-cost live totals', () => {
    const plan = normalizeTripPlan({
      id: 'plan-c',
      name: 'Empty Quotes',
      origin: 'Chennai',
      dest: 'Madurai',
      departureDate: '2026-09-01',
      returnDate: '2026-09-02',
      checkIn: '2026-09-01',
      checkOut: '2026-09-02',
      travellers: 1,
      budget: 4000,
    });
    const fp = buildSearchFingerprint(plan);
    const staleQuotes: SelectedLiveQuote[] = [
      {
        id: 'stale-1',
        planId: 'plan-c',
        fingerprint: fp,
        category: 'outbound',
        providerName: 'KSRTC',
        itemLabel: 'Night Bus',
        amount: 700,
        taxesAndFees: 35,
        checkedAt: '2026-08-01T08:00:00.000Z',
        expiresAt: '2026-08-01T08:30:00.000Z',
        sourceUrl: 'https://ksrtc.in/',
      },
    ];
    const summary = computeBudgetSummary(plan, staleQuotes, fp, Date.parse('2026-08-01T10:00:00.000Z'));
    assert.equal(summary.liveQuotesTotal, 0);
    assert.equal(summary.userEstimatesTotal, 0);
    assert.equal(summary.plannedTotal, 0);
    assert.equal(summary.missingCategories.length, 7);
    assert.equal(summary.hasOnlyPartialData, true);
    assert.equal(summary.isUnderBudget, true);
    assert.equal(summary.isOverBudget, false);
  });

  it('keeps estimate working with a blank budget and hides under/over status until entered', () => {
    const plan = normalizeTripPlan({
      id: 'plan-blank',
      name: 'Blank Budget Plan',
      origin: '',
      dest: '',
      departureDate: '2026-10-01',
      returnDate: '2026-10-03', // 3 travel days
      checkIn: '2026-10-01',
      checkOut: '2026-10-03', // 2 nights
      travellers: 2,
      rooms: 1,
      budget: null,
      budgetAssumptions: {
        outboundEstimate: 800,
        returnEstimate: 800,
        roomNightEstimate: 1200, // 2400
        localRidesEstimate: null,
        mealsPerPersonDayEstimate: 250, // 1500
        attractionFeesEstimate: null,
        taxesAndFeesEstimate: null,
        contingencyEstimate: null,
      },
    });
    assert.equal(plan.budget, null);
    assert.equal(plan.budgetIsUserSet, false);
    assert.equal(plan.origin, '');
    assert.equal(plan.dest, '');

    const fp = buildSearchFingerprint(plan);
    const summary = computeBudgetSummary(plan, [], fp, Date.parse('2026-09-20T10:00:00.000Z'));
    assert.equal(summary.plannedTotal, 5500);
    assert.equal(summary.userEstimatesTotal, 5500);
    assert.equal(summary.budgetTarget, null);
    assert.equal(summary.difference, null);
    assert.equal(summary.percentUsed, null);
    assert.equal(summary.isOverBudget, false);
    assert.equal(summary.isUnderBudget, false);
  });
});

describe('legacy budget migration', () => {
  it('clears automatic ₹6,500 default only when not explicitly user-set', () => {
    const legacy = normalizeTripPlan({
      id: 'legacy-1',
      origin: 'Kochi',
      dest: 'Thrissur',
      budget: 6500,
    });
    assert.equal(legacy.budget, null);
    assert.equal(legacy.budgetIsUserSet, false);
  });

  it('preserves user-changed budgets and explicitly user-saved ₹6,500', () => {
    const custom = normalizeTripPlan({
      id: 'custom-1',
      origin: 'Kochi',
      dest: 'Madurai',
      budget: 8000,
    });
    assert.equal(custom.budget, 8000);
    assert.equal(custom.budgetIsUserSet, true);

    const explicit6500 = normalizeTripPlan({
      id: 'explicit-6500',
      origin: 'Kochi',
      dest: 'Madurai',
      budget: 6500,
      budgetIsUserSet: true,
    });
    assert.equal(explicit6500.budget, 6500);
    assert.equal(explicit6500.budgetIsUserSet, true);

    // Re-normalizing preserves the user-entered budget
    const persisted = normalizeTripPlan(explicit6500);
    assert.equal(persisted.budget, 6500);
    assert.equal(persisted.budgetIsUserSet, true);
  });
});

