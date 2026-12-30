import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeTripPlan } from '../data/tripData.ts';
import type { LiveOffer, SelectedLiveQuote } from '../types/travel.ts';
import {
  buildSearchFingerprint,
  canDisplayLiveDetails,
  evaluateOfferStatus,
  filterValidLiveQuotes,
} from './freshness.ts';

const basePlan = normalizeTripPlan({
  id: 'plan-a',
  name: 'Base',
  origin: 'Bengaluru',
  dest: 'Mysuru',
  departureDate: '2026-08-10',
  returnDate: '2026-08-12',
  checkIn: '2026-08-10',
  checkOut: '2026-08-12',
  travellers: 2,
  passengerCategories: { adults: 2, children: 0, seniors: 0 },
  guests: 2,
  rooms: 1,
  places: 'Mysore Palace, Chamundi Hills',
});

describe('buildSearchFingerprint', () => {
  it('ignores order differences in places list and casing in city names', () => {
    const reordered = normalizeTripPlan({
      ...basePlan,
      origin: ' bengaluru ',
      dest: 'MYSURU',
      places: 'Chamundi Hills, Mysore Palace',
    });
    assert.equal(buildSearchFingerprint(basePlan), buildSearchFingerprint(reordered));
  });

  it('changes when route, dates, rooms, or passenger categories change', () => {
    const fp = buildSearchFingerprint(basePlan);
    assert.notEqual(fp, buildSearchFingerprint({ ...basePlan, dest: 'Pondicherry' }));
    assert.notEqual(fp, buildSearchFingerprint({ ...basePlan, departureDate: '2026-08-11' }));
    assert.notEqual(fp, buildSearchFingerprint({ ...basePlan, rooms: 2 }));
    assert.notEqual(
      fp,
      buildSearchFingerprint({
        ...basePlan,
        passengerCategories: { adults: 1, children: 1, seniors: 0 },
      })
    );
  });
});

describe('evaluateOfferStatus', () => {
  const fp = buildSearchFingerprint(basePlan);
  const now = Date.parse('2026-08-01T10:00:00.000Z');
  const freshOffer: LiveOffer = {
    id: 'o-1',
    category: 'train',
    providerId: 'irctc',
    providerName: 'IRCTC',
    sourceUrl: 'https://www.irctc.co.in/nget/train-search',
    checkedAt: '2026-08-01T09:50:00.000Z',
    expiresAt: '2026-08-01T10:20:00.000Z',
    fingerprint: fp,
    travelDates: '2026-08-10',
    originOrProperty: 'SBC',
    destination: 'MYS',
    classOrRoomType: 'CC',
    occupancy: '2 adults',
    fareTotal: 1090,
    taxesAndFees: 40,
    providerState: 'available',
    bookingUrl: 'https://www.irctc.co.in/nget/train-search',
    supportsPrefill: false,
    manualReentryFields: [],
  };

  it('returns Available only when fresh and fingerprint-matched', () => {
    const status = evaluateOfferStatus(freshOffer, fp, now);
    assert.equal(status, 'Available');
    assert.equal(canDisplayLiveDetails(status), true);
  });

  it('returns Sold out when fresh and explicitly sold out', () => {
    const status = evaluateOfferStatus({ ...freshOffer, providerState: 'sold_out' }, fp, now);
    assert.equal(status, 'Sold out');
    assert.equal(canDisplayLiveDetails(status), true);
  });

  it('returns Not checked when trip fingerprint changes', () => {
    const changedFp = buildSearchFingerprint({ ...basePlan, rooms: 2 });
    const status = evaluateOfferStatus(freshOffer, changedFp, now);
    assert.equal(status, 'Not checked');
    assert.equal(canDisplayLiveDetails(status), false);
  });

  it('returns Stale once past provider expiresAt', () => {
    const later = Date.parse('2026-08-01T10:20:00.000Z');
    const status = evaluateOfferStatus(freshOffer, fp, later);
    assert.equal(status, 'Stale');
    assert.equal(canDisplayLiveDetails(status), false);
  });

  it('returns Provider unavailable when offer is missing or unavailable', () => {
    assert.equal(evaluateOfferStatus(null, fp, now), 'Provider unavailable');
    assert.equal(
      evaluateOfferStatus({ ...freshOffer, providerState: 'unavailable' }, fp, now),
      'Provider unavailable'
    );
    assert.equal(canDisplayLiveDetails('Provider unavailable'), false);
  });
});

describe('filterValidLiveQuotes', () => {
  const fp = buildSearchFingerprint(basePlan);
  const now = Date.parse('2026-08-01T10:00:00.000Z');
  const quotes: SelectedLiveQuote[] = [
    {
      id: 'q1',
      planId: 'plan-a',
      fingerprint: fp,
      category: 'outbound',
      providerName: 'IRCTC',
      itemLabel: 'Express',
      amount: 1000,
      taxesAndFees: 30,
      checkedAt: '2026-08-01T09:50:00.000Z',
      expiresAt: '2026-08-01T10:30:00.000Z',
      sourceUrl: 'https://www.irctc.co.in/nget/train-search',
    },
    {
      id: 'q2',
      planId: 'plan-a',
      fingerprint: fp,
      category: 'return',
      providerName: 'IRCTC',
      itemLabel: 'Expired',
      amount: 900,
      taxesAndFees: 20,
      checkedAt: '2026-08-01T08:00:00.000Z',
      expiresAt: '2026-08-01T09:00:00.000Z',
      sourceUrl: 'https://www.irctc.co.in/nget/train-search',
    },
    {
      id: 'q3',
      planId: 'plan-b',
      fingerprint: fp,
      category: 'stay',
      providerName: 'Hotel',
      itemLabel: 'Wrong plan',
      amount: 3000,
      taxesAndFees: 200,
      checkedAt: '2026-08-01T09:50:00.000Z',
      expiresAt: '2026-08-01T10:30:00.000Z',
      sourceUrl: 'https://example.com',
    },
  ];

  it('keeps only fresh quotes for the active plan and fingerprint', () => {
    const valid = filterValidLiveQuotes(quotes, 'plan-a', fp, now);
    assert.equal(valid.length, 1);
    assert.equal(valid[0].id, 'q1');
  });
});
