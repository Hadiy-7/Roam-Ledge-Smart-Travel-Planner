import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeTripPlan } from '../data/tripData.ts';
import { reverseGeocodeServer } from '../server/geoAdapter.ts';
import { buildSearchFingerprint } from './freshness.ts';
import {
  createConfirmedLocation,
  haversineDistanceKm,
  isMapsQuotaError,
  isTrainEndpointFromPinOnly,
  rankNearbyTransitPlaces,
  requestCurrentLocationOnce,
  swapTripEndpoints,
} from './location.ts';
import { buildBusHandoffs } from './providers.ts';

describe('requestCurrentLocationOnce', () => {
  it('returns validated coordinates when permission is granted', async () => {
    const res = await requestCurrentLocationOnce({
      getCurrentPosition(success) {
        success({ coords: { latitude: 10.5276, longitude: 76.2144, accuracy: 24.6 } });
      },
    });
    assert.equal(res.ok, true);
    assert.deepEqual(res.coords, { lat: 10.5276, lng: 76.2144 });
    assert.equal(res.accuracyMeters, 25);
  });

  it('returns denied with manual fallback message when permission is denied', async () => {
    const res = await requestCurrentLocationOnce({
      getCurrentPosition(_success, error) {
        error({ code: 1, message: 'User denied Geolocation' });
      },
    });
    assert.equal(res.ok, false);
    assert.equal(res.errorKind, 'denied');
    assert.match(res.message || '', /manual/i);
  });

  it('handles unavailable, timeout, unsupported, and invalid coordinates', async () => {
    const unavailable = await requestCurrentLocationOnce({
      getCurrentPosition(_s, error) {
        error({ code: 2 });
      },
    });
    assert.equal(unavailable.ok, false);
    assert.equal(unavailable.errorKind, 'unavailable');

    const timeout = await requestCurrentLocationOnce({
      getCurrentPosition(_s, error) {
        error({ code: 3 });
      },
    });
    assert.equal(timeout.ok, false);
    assert.equal(timeout.errorKind, 'timeout');

    const unsupported = await requestCurrentLocationOnce(null);
    assert.equal(unsupported.ok, false);
    assert.equal(unsupported.errorKind, 'unsupported');

    const invalid = await requestCurrentLocationOnce({
      getCurrentPosition(success) {
        success({ coords: { latitude: 999, longitude: 76.2 } });
      },
    });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.errorKind, 'unavailable');
  });
});

describe('reverseGeocodeServer', () => {
  it('returns not_configured without fabricating a place name when key is missing', async () => {
    const res = await reverseGeocodeServer(10.5276, 76.2144, '');
    assert.equal(res.state, 'not_configured');
    assert.equal(res.label, null);
    assert.equal(res.formattedAddress, null);
  });

  it('rejects out-of-range coordinates without calling upstream', async () => {
    const res = await reverseGeocodeServer(120, 76.2144, 'dummy-key');
    assert.equal(res.state, 'error');
    assert.equal(res.label, null);
  });
});

describe('confirmed locations, nearby stations, and swap', () => {
  it('creates confirmed location points preserving source and rounding coordinates', () => {
    const pin = createConfirmedLocation({
      label: '  Thrissur Round  ',
      lat: 10.5276419,
      lng: 76.2144348,
      source: 'map_pin',
      placeId: 'pid-123',
      nowIso: '2026-10-01T12:00:00.000Z',
    });
    assert.equal(pin.label, 'Thrissur Round');
    assert.equal(pin.source, 'map_pin');
    assert.equal(pin.lat, 10.527642);
    assert.equal(pin.lng, 76.214435);
    assert.equal(pin.placeId, 'pid-123');
    assert.equal(pin.confirmedAt, '2026-10-01T12:00:00.000Z');
  });

  it('ranks nearby transit stations by distance and flags pin-only train endpoints', () => {
    const originPin = { lat: 10.5276, lng: 76.2144 };
    const ranked = rankNearbyTransitPlaces(originPin, [
      {
        id: 'p2',
        name: 'Ernakulam Junction',
        address: 'Kochi',
        lat: 9.9679,
        lng: 76.2906,
        kind: 'train_station',
        verifiedStationCode: 'ERS',
      },
      {
        id: 'p1',
        name: 'Thrissur Railway Station',
        address: 'Thrissur',
        lat: 10.515,
        lng: 76.2082,
        kind: 'train_station',
        verifiedStationCode: 'TCR',
      },
      {
        id: 'bad',
        name: '',
        address: 'Invalid',
        lat: 10.5,
        lng: 76.2,
        kind: 'train_station',
      },
    ]);
    assert.equal(ranked.length, 2);
    assert.equal(ranked[0].name, 'Thrissur Railway Station');
    assert.equal(ranked[0].verifiedStationCode, 'TCR');
    assert.ok(ranked[0].distanceKm < ranked[1].distanceKm);
    assert.ok(haversineDistanceKm(originPin, { lat: 10.515, lng: 76.2082 }) < 3);

    const saved = createConfirmedLocation({
      label: 'Round South',
      lat: 10.5276,
      lng: 76.2144,
      source: 'map_pin',
    });
    assert.equal(isTrainEndpointFromPinOnly('', saved), true);
    assert.equal(isTrainEndpointFromPinOnly('TCR', saved), false);
    assert.equal(isTrainEndpointFromPinOnly('', null), false);
  });

  it('swaps origin and destination with hubs, bus stops, and confirmed map pins', () => {
    const originLoc = createConfirmedLocation({
      label: 'Kochi Pin',
      lat: 9.9312,
      lng: 76.2673,
      source: 'current_location',
    });
    const destLoc = createConfirmedLocation({
      label: 'Thrissur Pin',
      lat: 10.5276,
      lng: 76.2144,
      source: 'map_search',
    });
    const swapped = swapTripEndpoints({
      origin: 'Kochi',
      originHub: 'ERS',
      originBusStop: 'Vyttila Mobility Hub',
      originLocation: originLoc,
      dest: 'Thrissur',
      destHub: 'TCR',
      destBusStop: 'Sakthan Thampuran Stand',
      destLocation: destLoc,
    });
    assert.equal(swapped.origin, 'Thrissur');
    assert.equal(swapped.originHub, 'TCR');
    assert.equal(swapped.originBusStop, 'Sakthan Thampuran Stand');
    assert.deepEqual(swapped.originLocation, destLoc);
    assert.equal(swapped.dest, 'Kochi');
    assert.equal(swapped.destHub, 'ERS');
    assert.equal(swapped.destBusStop, 'Vyttila Mobility Hub');
    assert.deepEqual(swapped.destLocation, originLoc);
  });

  it('detects Google Maps quota errors cleanly', () => {
    assert.equal(isMapsQuotaError(new Error('RESOURCE_EXHAUSTED')), true);
    assert.equal(isMapsQuotaError('OVER_QUERY_LIMIT'), true);
    assert.equal(isMapsQuotaError('OverQuotaMapError'), true);
    assert.equal(isMapsQuotaError('HTTP 429 Too Many Requests'), true);
    assert.equal(isMapsQuotaError('Network disconnected'), false);
  });

  it('builds bus handoffs from trip cities and updates search fingerprint for confirmed pins', () => {
    const base = normalizeTripPlan({
      id: 'fp-1',
      origin: 'Kochi',
      originHub: 'ERS',
      originBusStop: 'Vyttila Mobility Hub',
      dest: 'Thrissur',
      destHub: 'TCR',
      destBusStop: 'Sakthan Stand',
      departureDate: '2026-11-10',
      returnDate: '2026-11-12',
      checkIn: '2026-11-10',
      checkOut: '2026-11-12',
      travellers: 1,
    });
    const handoffs = buildBusHandoffs(base);
    assert.ok(handoffs[0].manualReentryFields.some((f) => f.includes('From: Kochi')));
    assert.ok(handoffs[0].manualReentryFields.some((f) => f.includes('To: Thrissur')));
    assert.ok(handoffs[0].manualReentryFields.every((f) => !f.includes('Vyttila Mobility Hub')));

    const fpBase = buildSearchFingerprint(base);
    const withLegacyEdit = { ...base, originBusStop: 'Edappally' };
    assert.equal(buildSearchFingerprint(withLegacyEdit), fpBase);

    const withPin = {
      ...base,
      originLocation: createConfirmedLocation({
        label: 'Kochi',
        lat: 9.9679,
        lng: 76.2906,
        source: 'map_pin',
      }),
    };
    assert.notEqual(buildSearchFingerprint(withPin), fpBase);
  });
});
