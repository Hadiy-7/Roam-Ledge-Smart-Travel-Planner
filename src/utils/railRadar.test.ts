import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  buildRailStatus,
  fetchAuthorizedStations,
  fetchAuthorizedTrains,
  isRailRadarConfig,
  readRailEnvConfig,
} from '../server/railAdapter.ts';
import {
  clearRailRadarCaches,
  mapRailRadarBetweenPayload,
  mapRailRadarStationsPayload,
  mapRailRadarTrainType,
  RAILRADAR_COVERAGE_MESSAGE,
  RAILRADAR_ORIGIN,
  RAILRADAR_STATION_CACHE_TTL_MS,
  RAILRADAR_TIMETABLE_CACHE_TTL_MS,
} from '../server/railRadarAdapter.ts';
import { filterAndPaginateTrains } from './railSearch.ts';

const TEST_KEY = 'rr_test_secret_key_do_not_leak_987654';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('RailRadar config routing & host lock', () => {
  beforeEach(() => clearRailRadarCaches());

  it('detects RailRadar via baseUrl, kind, or RAILRADAR_API_KEY alias', () => {
    assert.equal(isRailRadarConfig(readRailEnvConfig({ RAIL_PROVIDER_BASE_URL: 'https://api.railradar.in' })), true);
    assert.equal(isRailRadarConfig(readRailEnvConfig({ RAIL_PROVIDER_KIND: 'railradar' })), true);
    assert.equal(isRailRadarConfig(readRailEnvConfig({ RAILRADAR_API_KEY: TEST_KEY })), true);
    assert.equal(
      isRailRadarConfig(readRailEnvConfig({ RAIL_PROVIDER_BASE_URL: 'https://other-partner.example.com' })),
      false
    );
  });

  it('returns connected RailRadar status with timetable-only flags and coverage notice', () => {
    const status = buildRailStatus(
      readRailEnvConfig({
        RAIL_PROVIDER_NAME: 'RailRadar',
        RAIL_PROVIDER_BASE_URL: 'https://api.railradar.in',
        RAIL_PROVIDER_API_KEY: TEST_KEY,
        RAIL_PROVIDER_SUPPORTS_FARES: 'false',
        RAIL_PROVIDER_SUPPORTS_CONNECTIONS: 'false',
      })
    );
    assert.equal(status.state, 'connected');
    assert.equal(status.providerName, 'RailRadar');
    assert.equal(status.supportsFareAvailability, false);
    assert.equal(status.supportsConnections, false);
    assert.equal(status.coverage.message, RAILRADAR_COVERAGE_MESSAGE);
    assert.equal(JSON.stringify(status).includes(TEST_KEY), false);
  });

  it('never sends RailRadar key to any non-api.railradar.in host', async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return makeJsonResponse({ success: true, data: [] });
    };
    const cfg = readRailEnvConfig({
      RAIL_PROVIDER_BASE_URL: 'https://evil.example.com',
      RAILRADAR_API_KEY: TEST_KEY,
    });
    const status = buildRailStatus(cfg);
    assert.equal(status.state, 'error');
    const st = await fetchAuthorizedStations('Thrissur', cfg, { fetchImpl: mockFetch });
    assert.equal(st.state, 'error');
    assert.equal(called, false);
    const tr = await fetchAuthorizedTrains(
      {
        originCode: 'TCR',
        originName: 'Thrissur',
        destCode: 'ERS',
        destName: 'Ernakulam Jn',
        travelDate: '2027-01-15',
        passengers: 1,
        classCode: 'all',
        quota: 'GN',
      },
      cfg,
      { fetchImpl: mockFetch }
    );
    assert.equal(tr.state, 'error');
    assert.equal(called, false);
    assert.equal(JSON.stringify({ status, st, tr }).includes(TEST_KEY), false);
  });
});

describe('RailRadar station lookup mapping, validation & 6h cache', () => {
  beforeEach(() => clearRailRadarCaches());

  it('maps code/name, drops malformed rows, dedupes by code, and keeps API order', () => {
    const stations = mapRailRadarStationsPayload({
      success: true,
      data: [
        { code: 'tcr', name: 'Thrisur' },
        { code: 'INVALID CODE!', name: 'Bad Station' },
        { code: 'TCR', name: 'Duplicate Thrissur' },
        { name: 'Missing Code' },
        { code: 'ERS', name: 'Ernakulam Jn', state: 'Kerala' },
        { code: 'ERN', name: 'Ernakulam Town' },
      ],
    });
    assert.deepEqual(stations, [
      { code: 'TCR', name: 'Thrisur' },
      { code: 'ERS', name: 'Ernakulam Jn', state: 'Kerala' },
      { code: 'ERN', name: 'Ernakulam Town' },
    ]);
  });

  it('requires at least 2 characters and caches station responses for 6 hours', async () => {
    let calls = 0;
    let clock = Date.parse('2027-01-01T10:00:00.000Z');
    const seenUrls: string[] = [];
    const seenAuth: Array<string | null> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls += 1;
      seenUrls.push(String(input));
      seenAuth.push(new Headers(init?.headers).get('Authorization'));
      return makeJsonResponse({
        success: true,
        data: [
          { code: 'TCR', name: 'Thrisur' },
          { code: 'ERN', name: 'Ernakulam Town' },
        ],
      });
    };

    const cfg = readRailEnvConfig({ RAIL_PROVIDER_BASE_URL: RAILRADAR_ORIGIN, RAIL_PROVIDER_API_KEY: TEST_KEY });

    // Too short: no upstream fetch
    const shortRes = await fetchAuthorizedStations('T', cfg, { fetchImpl: mockFetch, nowMs: () => clock });
    assert.equal(shortRes.stations.length, 0);
    assert.equal(calls, 0);

    // First valid call hits API with Bearer auth and limit=20
    const res1 = await fetchAuthorizedStations('Thrissur', cfg, { fetchImpl: mockFetch, nowMs: () => clock });
    assert.equal(res1.state, 'connected');
    assert.equal(res1.stations[0].code, 'TCR');
    assert.equal(calls, 1);
    assert.equal(seenUrls[0], `${RAILRADAR_ORIGIN}/v1/lookup/search/stations?q=Thrissur&limit=20`);
    assert.equal(seenAuth[0], `Bearer ${TEST_KEY}`);

    // Within 6h TTL: cached (case-insensitive)
    clock += RAILRADAR_STATION_CACHE_TTL_MS - 1000;
    const res2 = await fetchAuthorizedStations('thrissur', cfg, { fetchImpl: mockFetch, nowMs: () => clock });
    assert.equal(res2.stations.length, 2);
    assert.equal(calls, 1);

    // After 6h TTL: refetches
    clock += 2000;
    await fetchAuthorizedStations('Thrissur', cfg, { fetchImpl: mockFetch, nowMs: () => clock });
    assert.equal(calls, 2);
  });
});

describe('RailRadar train type mapping, times, overnight, halts & run days', () => {
  beforeEach(() => clearRailRadarCaches());

  it('maps all RailRadar train types accurately', () => {
    assert.equal(mapRailRadarTrainType('Vande Bharat Express'), 'Vande Bharat');
    assert.equal(mapRailRadarTrainType('Rajdhani Express'), 'Rajdhani');
    assert.equal(mapRailRadarTrainType('Jan Shatabdi Express'), 'Jan Shatabdi');
    assert.equal(mapRailRadarTrainType('Shatabdi Express'), 'Shatabdi');
    assert.equal(mapRailRadarTrainType('Duronto Express'), 'Duronto');
    assert.equal(mapRailRadarTrainType('Garib Rath'), 'Garib Rath');
    assert.equal(mapRailRadarTrainType('Superfast Express'), 'Superfast');
    assert.equal(mapRailRadarTrainType('Intercity Express'), 'Intercity');
    assert.equal(mapRailRadarTrainType('MEMU Special'), 'Passenger / MEMU');
    assert.equal(mapRailRadarTrainType('DEMU'), 'Passenger / MEMU');
    assert.equal(mapRailRadarTrainType('Passenger'), 'Passenger / MEMU');
    assert.equal(mapRailRadarTrainType('EMU Local'), 'Passenger / MEMU');
    assert.equal(mapRailRadarTrainType('Mail/Express'), 'Mail / Express');
    assert.equal(mapRailRadarTrainType('Express'), 'Mail / Express');
    assert.equal(mapRailRadarTrainType('Special Tourist'), 'Other');
    assert.equal(mapRailRadarTrainType(undefined), 'Other');
  });

  it('enforces exact stations, parses HH:MM, derives overnight duration, handles halts & runDays', () => {
    // 2027-01-15 is a Friday. For a train boarding on day 2 (from.day=2), origin departed Thu 2027-01-14!
    const mapped = mapRailRadarBetweenPayload(
      {
        success: true,
        data: {
          from: { code: 'TCR', name: 'Thrisur' },
          to: { code: 'ERN', name: 'Ernakulam Town' }, // Mismatch! must NOT set destResolved
          count: 5,
          trains: [
            // Late evening overnight train (derived duration, missing distance, stops=5+2)
            {
              train: { number: '16347', name: 'Mangaluru Exp', type: 'Express', runDays: ['thu'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '23:10', day: 2 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '01:05', day: 3 },
              totalHaltsBetween: 5,
            },
            // Early morning train (API duration + distance + missing runDays)
            {
              train: { number: '16603', name: 'Maveli Express', type: 'Mail/Express', runDays: [] },
              from: { code: 'TCR', name: 'Thrisur', departure: '00:10', day: 1 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '01:50', day: 1 },
              distance: 73.6,
              duration: 100,
              totalHaltsBetween: 2,
            },
            // Does not run on origin day (origin Thu, only runs Fri)
            {
              train: { number: '20631', name: 'Vande Bharat', type: 'Vande Bharat Express', runDays: ['fri'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '15:00', day: 2 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '16:15', day: 2 },
              duration: 75,
              totalHaltsBetween: 0,
            },
            // Wrong destination station (must be dropped)
            {
              train: { number: '99991', name: 'Wrong Dest', type: 'Express', runDays: ['fri'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '10:00', day: 1 },
              to: { code: 'ERN', name: 'Ernakulam Town', arrival: '11:30', day: 1 },
              duration: 90,
            },
            // Invalid time (must be dropped)
            {
              train: { number: '99992', name: 'Bad Time', type: 'Express', runDays: ['fri'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '25:99', day: 1 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '11:30', day: 1 },
              duration: 90,
            },
            // Missing train number (must be dropped)
            {
              train: { name: 'No Number', type: 'Express', runDays: ['fri'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '08:00', day: 1 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '09:30', day: 1 },
              duration: 90,
            },
            // Non-positive derived duration (must be dropped)
            {
              train: { number: '99993', name: 'Zero Dur', type: 'Express', runDays: ['fri'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '12:00', day: 1 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '11:00', day: 1 },
            },
          ],
        },
      },
      'TCR',
      'ERS',
      '2027-01-15',
      '2027-01-01T10:00:00.000Z'
    );

    assert.deepEqual(mapped.originResolved, { code: 'TCR', name: 'Thrisur' });
    assert.equal(mapped.destResolved, null);

    // Sorted by departure time: 00:10, 15:00, 23:10
    assert.deepEqual(
      mapped.directTrains.map((t) => t.trainNumber),
      ['16603', '20631', '16347']
    );

    const maveli = mapped.directTrains[0];
    assert.equal(maveli.durationMinutes, 100);
    assert.equal(maveli.distanceKm, 74);
    assert.equal(maveli.stopsCount, 4);
    assert.equal(maveli.intermediateStopsFetched, false);
    assert.equal(maveli.segmentStops.length, 2);
    assert.equal(maveli.segmentStops[0].dayOffset, 0);
    assert.equal(maveli.segmentStops[1].dayOffset, 0);
    assert.equal(maveli.operatesOnDate, false);
    assert.equal(maveli.operatingStatusLabel, 'Run days not provided—confirm on IRCTC');
    assert.deepEqual(maveli.classes, []);
    assert.equal(maveli.selectedClassAvailability.status, 'Not checked');
    assert.equal(maveli.selectedClassAvailability.fareTotal, null);

    const vb = mapped.directTrains[1];
    assert.equal(vb.trainType, 'Vande Bharat');
    assert.equal(vb.operatesOnDate, false); // origin date is Thu, runDays is ['fri']

    const overnight = mapped.directTrains[2];
    assert.equal(overnight.operatesOnDate, true); // origin date is Thu, runDays is ['thu']
    assert.equal(overnight.arrivalDayOffset, 1);
    assert.equal(overnight.arrivalDate, '2027-01-16');
    assert.equal(overnight.durationMinutes, 115); // derived: 1440 + 65 - 1390
    assert.equal(overnight.distanceKm, null);
    assert.equal(overnight.stopsCount, 7);
    assert.equal(overnight.segmentStops[0].dayOffset, 0);
    assert.equal(overnight.segmentStops[1].dayOffset, 1);
  });

  it('keeps empty-class timetable trains when a class filter is selected', () => {
    const mapped = mapRailRadarBetweenPayload(
      {
        success: true,
        data: {
          from: { code: 'TCR', name: 'Thrisur' },
          to: { code: 'ERS', name: 'Ernakulam Jn' },
          trains: [
            {
              train: { number: '16603', name: 'Maveli Express', type: 'Express', runDays: ['fri'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '00:10', day: 1 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '01:50', day: 1 },
              duration: 100,
              totalHaltsBetween: 2,
            },
          ],
        },
      },
      'TCR',
      'ERS',
      '2027-01-15',
      '2027-01-01T10:00:00.000Z'
    );

    const filtered = filterAndPaginateTrains(
      mapped.directTrains,
      [],
      {
        departureWindow: 'all',
        maxDurationHours: null,
        trainType: 'all',
        classCode: '3A',
        journeyKind: 'direct',
        sortBy: 'departure',
        onlyOperatingOnDate: false,
      },
      1,
      10
    );
    assert.equal(filtered.totalItems, 1);
    assert.equal(filtered.items[0].kind, 'direct');
  });
});

describe('RailRadar error handling, secret hygiene & 10m timetable cache', () => {
  beforeEach(() => clearRailRadarCaches());

  it('reuses timetable cache across class and quota changes for 10 minutes', async () => {
    let calls = 0;
    let clock = Date.parse('2027-01-01T10:00:00.000Z');
    const mockFetch: typeof fetch = async () => {
      calls += 1;
      return makeJsonResponse({
        success: true,
        data: {
          from: { code: 'TCR', name: 'Thrisur' },
          to: { code: 'ERS', name: 'Ernakulam Jn' },
          trains: [
            {
              train: { number: '16603', name: 'Maveli Express', type: 'Express', runDays: ['fri'] },
              from: { code: 'TCR', name: 'Thrisur', departure: '00:10', day: 1 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '01:50', day: 1 },
              duration: 100,
              totalHaltsBetween: 2,
            },
          ],
        },
      });
    };
    const cfg = readRailEnvConfig({ RAIL_PROVIDER_BASE_URL: RAILRADAR_ORIGIN, RAIL_PROVIDER_API_KEY: TEST_KEY });

    const r1 = await fetchAuthorizedTrains(
      {
        originCode: 'TCR',
        originName: 'Thrissur',
        destCode: 'ERS',
        destName: 'Ernakulam Jn',
        travelDate: '2027-01-15',
        passengers: 1,
        classCode: 'SL',
        quota: 'GN',
      },
      cfg,
      { fetchImpl: mockFetch, nowMs: () => clock }
    );
    assert.equal(r1.state, 'connected');
    assert.equal(r1.directTrains.length, 1);
    assert.equal(r1.fareAvailabilitySupported, false);
    assert.deepEqual(r1.connections, []);
    assert.equal(calls, 1);

    clock += RAILRADAR_TIMETABLE_CACHE_TTL_MS - 1000;
    const r2 = await fetchAuthorizedTrains(
      {
        originCode: 'TCR',
        originName: 'Thrissur',
        destCode: 'ERS',
        destName: 'Ernakulam Jn',
        travelDate: '2027-01-15',
        passengers: 2,
        classCode: '3A',
        quota: 'TQ',
      },
      cfg,
      { fetchImpl: mockFetch, nowMs: () => clock }
    );
    assert.equal(r2.state, 'connected');
    assert.equal(calls, 1);
    assert.equal(r2.directTrains[0].selectedClassAvailability.classCode, '3A');
    assert.equal(r2.directTrains[0].selectedClassAvailability.quota, 'TQ');
    assert.equal(r2.directTrains[0].selectedClassAvailability.status, 'Not checked');

    clock += 2000;
    await fetchAuthorizedTrains(
      {
        originCode: 'TCR',
        originName: 'Thrissur',
        destCode: 'ERS',
        destName: 'Ernakulam Jn',
        travelDate: '2027-01-15',
        passengers: 1,
        classCode: 'SL',
        quota: 'GN',
      },
      cfg,
      { fetchImpl: mockFetch, nowMs: () => clock }
    );
    assert.equal(calls, 2);
  });

  it('maps 401, 404 STATION_NOT_FOUND, 400, 429, 403 PLAN_UPGRADE_REQUIRED and timeout without leaking key', async () => {
    const cfg = readRailEnvConfig({ RAIL_PROVIDER_BASE_URL: RAILRADAR_ORIGIN, RAIL_PROVIDER_API_KEY: TEST_KEY });
    const baseQuery = {
      originCode: 'TCR',
      originName: 'Thrissur',
      destCode: 'ERS',
      destName: 'Ernakulam Jn',
      travelDate: '2027-01-15',
      passengers: 1,
      classCode: 'all' as const,
      quota: 'GN' as const,
    };

    const cases: Array<{ name: string; fetchImpl: typeof fetch; match: RegExp }> = [
      {
        name: '401',
        fetchImpl: async () => makeJsonResponse({ success: false, error: { message: `Invalid ${TEST_KEY}` } }, 401),
        match: /RailRadar rejected the API key\. Update the server-side key\./,
      },
      {
        name: '404 STATION_NOT_FOUND',
        fetchImpl: async () =>
          makeJsonResponse({ success: false, error: { code: 'STATION_NOT_FOUND', message: 'Not found' } }, 404),
        match: /no nearby station was substituted/i,
      },
      {
        name: '400',
        fetchImpl: async () =>
          makeJsonResponse({ success: false, error: { message: `Bad date param (${TEST_KEY})` } }, 400),
        match: /Bad date param/,
      },
      {
        name: '429',
        fetchImpl: async () => makeJsonResponse({ success: false, error: { message: 'Too many requests' } }, 429),
        match: /rate limit/i,
      },
      {
        name: '403 PLAN_UPGRADE_REQUIRED',
        fetchImpl: async () =>
          makeJsonResponse({ success: false, error: { code: 'PLAN_UPGRADE_REQUIRED', message: 'Upgrade plan' } }, 403),
        match: /plan does not include this endpoint/i,
      },
      {
        name: 'timeout',
        fetchImpl: async () => {
          const err = new Error('The operation was aborted due to timeout');
          err.name = 'TimeoutError';
          throw err;
        },
        match: /timed out/i,
      },
    ];

    for (const c of cases) {
      clearRailRadarCaches();
      const res = await fetchAuthorizedTrains(baseQuery, cfg, { fetchImpl: c.fetchImpl });
      assert.equal(res.state, 'error', `${c.name} should return error state`);
      assert.equal(res.directTrains.length, 0, `${c.name} should invent zero trains`);
      assert.match(res.message, c.match, `${c.name} message mismatch: ${res.message}`);
      assert.equal(JSON.stringify(res).includes(TEST_KEY), false, `${c.name} leaked API key!`);
    }
  });
});
