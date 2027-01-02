import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeTripPlan } from '../data/tripData.ts';
import {
  buildBusHandoffs,
  buildFoodHandoffs,
  buildLocalRideHandoffs,
  buildStayHandoffs,
  buildTrainHandoffs,
  sanitizeContactUrl,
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

describe('sanitizeExternalUrl and sanitizeContactUrl', () => {
  it('allows only http and https in sanitizeExternalUrl', () => {
    assert.ok(sanitizeExternalUrl('https://www.irctc.co.in/nget/train-search'));
    assert.ok(sanitizeExternalUrl('http://example.com'));
    assert.equal(sanitizeExternalUrl('tel:+919876543210'), null);
    assert.equal(sanitizeExternalUrl('mailto:help@example.com'), null);
  });

  it('allows only tel and mailto in sanitizeContactUrl', () => {
    assert.equal(sanitizeContactUrl('tel:+919876543210'), 'tel:+919876543210');
    assert.equal(sanitizeContactUrl('mailto:help@example.com'), 'mailto:help@example.com');
    assert.equal(sanitizeContactUrl('https://example.com'), null);
    assert.equal(sanitizeContactUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeContactUrl(''), null);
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
    assert.ok(irctc.manualReentryFields.some((f) => f.includes('From station: Bengaluru')));
    assert.ok(irctc.manualReentryFields.every((f) => !f.includes('(SBC)')));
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

  it('returns no stay handoffs for same-day trips, 0 nights, or 0 rooms', () => {
    assert.deepEqual(
      buildStayHandoffs(
        normalizeTripPlan({
          ...SAMPLE_PLAN,
          departureDate: '2026-08-10',
          returnDate: '2026-08-10',
        })
      ),
      []
    );
    assert.deepEqual(
      buildStayHandoffs(
        normalizeTripPlan({
          ...SAMPLE_PLAN,
          checkIn: '2026-08-10',
          checkOut: '2026-08-10',
        })
      ),
      []
    );
    assert.deepEqual(
      buildStayHandoffs(
        normalizeTripPlan({
          ...SAMPLE_PLAN,
          rooms: 0,
        })
      ),
      []
    );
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

  it('maps non_veg to non-vegetarian and preserves more than 3 food stops', () => {
    const nonVegPlan = normalizeTripPlan({
      ...SAMPLE_PLAN,
      foodPreferences: 'non_veg',
      places: 'Stop 1, Stop 2, Stop 3, Stop 4, Stop 5',
    });
    const food = buildFoodHandoffs(nonVegPlan);
    assert.equal(food.length, 6);
    assert.ok(food.some((f) => f.routeLabel?.includes('Stop 4')));
    assert.ok(food.some((f) => f.routeLabel?.includes('Stop 5')));
    assert.ok(food.every((f) => f.url.includes('non-vegetarian')));
  });

  it('prefers destination location label/bus stop/place over raw station code for local rides', () => {
    const planWithDestLabel = normalizeTripPlan({
      ...SAMPLE_PLAN,
      dest: 'Kochi',
      destHub: 'ERS',
      destBusStop: 'Vyttila Mobility Hub',
      destLocation: {
        label: 'Fort Kochi',
        lat: 9.9658,
        lng: 76.2421,
        source: 'map_pin',
        confirmedAt: '2027-01-01T00:00:00.000Z',
      },
      places: 'Jew Town',
    });
    const rides = buildLocalRideHandoffs(planWithDestLabel);
    const route = rides.find((r) => r.isRouteReference);
    assert.ok(route);
    assert.ok(route.url.includes(encodeURIComponent('Fort Kochi')));
    assert.ok(!route.url.includes('origin=ERS'));
  });
});
