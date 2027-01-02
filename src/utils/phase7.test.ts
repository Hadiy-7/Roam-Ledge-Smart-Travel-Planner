import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clearRailRadarCaches,
  fetchRailRadarStations,
  fetchRailRadarTrains,
  getRailRadarCacheStats,
  RAILRADAR_STATION_CACHE_TTL_MS,
  RAILRADAR_TIMETABLE_CACHE_TTL_MS,
} from '../server/railRadarAdapter.ts';
import {
  clearGeoCache,
  getGeoCacheSize,
  GEO_CACHE_MAX_ENTRIES,
  GEO_CACHE_TTL_MS,
  reverseGeocodeServer,
} from '../server/geoAdapter.ts';

function jsonRes(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

describe('Phase 7 cache eviction, in-flight dedupe & quota backoff', () => {
  it('deduplicates concurrent RailRadar station lookups into one upstream call', async () => {
    clearRailRadarCaches();
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });

    const mockFetch: typeof fetch = async () => {
      calls += 1;
      await gate;
      return jsonRes({
        success: true,
        data: [{ code: 'TCR', name: 'Thrissur', state: 'Kerala' }],
      });
    };

    const p1 = fetchRailRadarStations('thrissur', 'key-test', {
      fetchImpl: mockFetch,
      nowMs: () => 1_000_000,
    });
    const p2 = fetchRailRadarStations('THRISSUR', 'key-test', {
      fetchImpl: mockFetch,
      nowMs: () => 1_000_100,
    });
    release();
    const [r1, r2] = await Promise.all([p1, p2]);

    assert.equal(calls, 1);
    assert.equal(r1.state, 'connected');
    assert.equal(r2.state, 'connected');
    assert.equal(r1.stations[0]?.code, 'TCR');
    assert.equal(getRailRadarCacheStats().inFlightStations, 0);
    assert.equal(RAILRADAR_STATION_CACHE_TTL_MS, 6 * 60 * 60 * 1000);
  });

  it('deduplicates concurrent RailRadar timetable searches and shares cached route across classes', async () => {
    clearRailRadarCaches();
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });

    const mockFetch: typeof fetch = async () => {
      calls += 1;
      await gate;
      return jsonRes({
        success: true,
        data: {
          from: { code: 'TCR', name: 'Thrissur' },
          to: { code: 'ERS', name: 'Ernakulam Jn' },
          trains: [
            {
              train: { number: '12625', name: 'Kerala Express', type: 'Superfast', runDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
              from: { code: 'TCR', name: 'Thrissur', departure: '08:00', day: 1 },
              to: { code: 'ERS', name: 'Ernakulam Jn', arrival: '09:30', day: 1 },
              duration: 90,
              distance: 74,
              totalHaltsBetween: 1,
            },
          ],
        },
      });
    };

    const baseQuery = {
      originCode: 'TCR',
      originName: 'Thrissur',
      destCode: 'ERS',
      destName: 'Ernakulam Jn',
      travelDate: '2027-02-15',
      passengers: 1,
      classCode: 'SL' as const,
      quota: 'GN' as const,
    };

    const p1 = fetchRailRadarTrains(baseQuery, 'key-test', {
      fetchImpl: mockFetch,
      nowMs: () => 2_000_000,
    });
    const p2 = fetchRailRadarTrains({ ...baseQuery, classCode: '3A', quota: 'TQ' }, 'key-test', {
      fetchImpl: mockFetch,
      nowMs: () => 2_000_050,
    });
    release();
    const [r1, r2] = await Promise.all([p1, p2]);

    assert.equal(calls, 1);
    assert.equal(r1.state, 'connected');
    assert.equal(r2.state, 'connected');
    assert.equal(r1.directTrains[0]?.selectedClassAvailability.classCode, 'SL');
    assert.equal(r2.directTrains[0]?.selectedClassAvailability.classCode, '3A');
    assert.equal(getRailRadarCacheStats().inFlightTimetables, 0);
    assert.equal(RAILRADAR_TIMETABLE_CACHE_TTL_MS, 10 * 60 * 1000);
  });

  it('backs off after HTTP 429 Retry-After without hammering upstream RailRadar', async () => {
    clearRailRadarCaches();
    let calls = 0;
    let now = 5_000_000;

    const mockFetch: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return jsonRes({ success: false, error: { message: 'Too many requests' } }, 429, {
          'Retry-After': '45',
        });
      }
      return jsonRes({
        success: true,
        data: [{ code: 'ERS', name: 'Ernakulam Jn' }],
      });
    };

    const r1 = await fetchRailRadarStations('ernakulam', 'key-test', {
      fetchImpl: mockFetch,
      nowMs: () => now,
    });
    assert.equal(r1.state, 'error');
    assert.equal(calls, 1);

    // 10s later: still inside 45s backoff window -> must not call upstream
    now += 10_000;
    const r2 = await fetchRailRadarStations('thrissur', 'key-test', {
      fetchImpl: mockFetch,
      nowMs: () => now,
    });
    assert.equal(r2.state, 'error');
    assert.match(r2.message, /backoff active/i);
    assert.equal(calls, 1);

    // After 45s window passes -> allowed again
    now += 36_000;
    const r3 = await fetchRailRadarStations('ernakulam', 'key-test', {
      fetchImpl: mockFetch,
      nowMs: () => now,
    });
    assert.equal(r3.state, 'connected');
    assert.equal(calls, 2);
  });

  it('deduplicates concurrent geo reverse lookups and bounds cache size', async () => {
    clearGeoCache();
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });

    const mockFetch: typeof fetch = async () => {
      calls += 1;
      await gate;
      return jsonRes({
        status: 'OK',
        results: [
          {
            formatted_address: 'Kochi, Kerala, India',
            place_id: 'place-kochi',
            address_components: [
              { long_name: 'Kochi', short_name: 'Kochi', types: ['locality'] },
              { long_name: 'Kerala', short_name: 'KL', types: ['administrative_area_level_1'] },
            ],
          },
        ],
      });
    };

    const p1 = reverseGeocodeServer(9.93123, 76.26731, 'maps-key', {
      fetchImpl: mockFetch,
      nowMs: () => 1_000_000,
    });
    const p2 = reverseGeocodeServer(9.93124, 76.26732, 'maps-key', {
      fetchImpl: mockFetch,
      nowMs: () => 1_000_050,
    });
    release();
    const [r1, r2] = await Promise.all([p1, p2]);

    assert.equal(calls, 1);
    assert.equal(r1.state, 'ok');
    assert.equal(r2.state, 'ok');
    assert.equal(getGeoCacheSize(), 1);
    assert.equal(GEO_CACHE_TTL_MS, 24 * 60 * 60 * 1000);

    // Fill cache past GEO_CACHE_MAX_ENTRIES to verify bounded eviction
    const fastMock: typeof fetch = async () =>
      jsonRes({ status: 'ZERO_RESULTS', results: [] });

    for (let i = 0; i < GEO_CACHE_MAX_ENTRIES + 15; i += 1) {
      await reverseGeocodeServer(10 + i * 0.01, 76.2, 'maps-key', {
        fetchImpl: fastMock,
        nowMs: () => 2_000_000 + i,
      });
    }
    assert.equal(getGeoCacheSize(), GEO_CACHE_MAX_ENTRIES);
  });
});
