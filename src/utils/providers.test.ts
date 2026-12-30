import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeTripPlan } from '../data/tripData.ts';
import {
  buildBusHandoffs,
  buildFoodHandoffs,
  buildLocalRideHandoffs,
  buildStayHandoffs,
  buildTrainHandoffs,
  sanitizeExternalUrl,
} from './providers.ts';

const SAMPLE_PLAN = normalizeTripPlan({
  id: 'plan-1',
  name: 'Test Trip',
  origin: 'Bengaluru',
  originHub: 'SBC',
  dest: 'Mysuru',
  destHub: 'MYS',
  departureDate: '2026-08-10',
  departureTime: '07:00',
  returnDate: '2026-08-12',
  returnTime: '19:00',
  travellers: 3,
  passengerCategories: { adults: 2, children: 1, seniors: 0 },
  preferredClass: 'chair_car',
  comfortLevel: 'balanced',
  checkIn: '2026-08-10',
  checkOut: '2026-08-12',
  guests: 3,
  rooms: 2,
  places: 'Mysore Palace, Chamundi Hills',
  budget: 12000,
  foodPreferences: 'veg',
});

describe('sanitizeExternalUrl', () => {
  it('allows https, http, tel, and mailto URLs', () => {
    assert.ok(sanitizeExternalUrl('https://www.irctc.co.in/nget/train-search'));
    assert.ok(sanitizeExternalUrl('http://example.com'));
    assert.equal(sanitizeExternalUrl('tel:+919876543210'), 'tel:+919876543210');
    assert.equal(sanitizeExternalUrl('mailto:help@example.com'), 'mailto:help@example.com');
  });

  it('blocks unsafe or malformed URLs', () => {
    assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeExternalUrl(''), null);
    assert.equal(sanitizeExternalUrl('not a url'), null);
  });
});

describe('provider handoffs', () => {
  it('marks IRCTC train handoff as non-prefilled with explicit re-entry details', () => {
    const [irctc] = buildTrainHandoffs(SAMPLE_PLAN);
    assert.equal(irctc.providerName, 'IRCTC');
    assert.equal(irctc.supportsPrefill, false);
    assert.equal(irctc.url, 'https://www.irctc.co.in/nget/train-search');
    assert.ok(irctc.manualReentryFields.some((f) => f.includes('Bengaluru (SBC)')));
    assert.ok(irctc.manualReentryFields.some((f) => f.includes('2 adults, 1 child')));
    assert.ok(irctc.manualReentryFields.some((f) => f.includes('2026-08-10')));
  });

  it('returns official KSRTC and redBus links without fabricated query params', () => {
    const buses = buildBusHandoffs(SAMPLE_PLAN);
    assert.equal(buses.length, 2);
    assert.equal(buses[0].url, 'https://ksrtc.in/');
    assert.equal(buses[1].url, 'https://www.redbus.in/');
    assert.ok(buses.every((b) => b.supportsPrefill === false));
    assert.ok(buses.every((b) => !b.manualReentryFields.some((f) => f.includes('Train Chair Car'))));
  });

  it('creates stay search handoffs disclosing check-in/out, guests, and rooms to re-enter', () => {
    const stays = buildStayHandoffs(SAMPLE_PLAN);
    assert.ok(stays.length >= 2);
    assert.ok(stays.every((s) => sanitizeExternalUrl(s.url) !== null));
    assert.ok(stays[0].manualReentryFields.some((f) => f.includes('2026-08-10')));
    assert.ok(stays[0].manualReentryFields.some((f) => f.includes('Rooms: 2')));
  });

  it('keeps local rides separate and builds official Uber, Rapido, and Google Maps Directions links', () => {
    const rides = buildLocalRideHandoffs(SAMPLE_PLAN);
    const uber = rides.find((r) => r.providerId === 'uber');
    const rapido = rides.find((r) => r.providerId === 'rapido');
    const mapRoutes = rides.filter((r) => r.isRouteReference);
    assert.ok(uber && uber.url === 'https://m.uber.com/' && !uber.supportsPrefill);
    assert.ok(rapido && rapido.url === 'https://www.rapido.bike/' && !rapido.supportsPrefill);
    assert.equal(mapRoutes.length, 2);
    assert.ok(mapRoutes[0].url.includes('https://www.google.com/maps/dir/?api=1&'));
    assert.ok(mapRoutes[0].url.includes('Mysore%20Palace'));
  });

  it('creates vegetarian Google Maps food search links without social media references', () => {
    const food = buildFoodHandoffs(SAMPLE_PLAN);
    assert.ok(food.length >= 1);
    assert.ok(food[0].url.includes('vegetarian'));
    assert.ok(food.every((f) => !f.disclosure.toLowerCase().includes('instagram')));
  });
});
