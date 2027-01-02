import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearReclaimCityCaches,
  fetchTransitBuses,
  fetchTransitCatalog,
  fetchTransitDepartures,
  fetchTransitPlan,
  fetchTransitStops,
  getTransitMapLinkLabel,
  mapTransitBusesPayload,
  mapTransitDeparturesPayload,
  mapTransitPlanPayload,
  mapTransitStopsPayload,
  mapTransitSystemsPayload,
  TRANSIT_BUSES_CACHE_TTL_MS,
  TRANSIT_CATALOG_CACHE_TTL_MS,
  TRANSIT_LIVE_DEPARTURES_TTL_MS,
  TRANSIT_STALE_THRESHOLD_SECONDS,
  TRANSIT_STOPS_CACHE_TTL_MS,
  TRANSIT_TIMETABLE_DEPARTURES_TTL_MS,
} from '../server/reclaimCityAdapter.ts';
import { handleApiRequest } from '../server/apiRouter.ts';
import { InMemoryRateLimiter } from '../server/rateLimit.ts';

function jsonRes(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...headers },
  });
}

function freshLimiters() {
  return {
    geo: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 100, maxKeys: 100 }),
    stations: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 100, maxKeys: 100 }),
    search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 100, maxKeys: 100 }),
    transitRead: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 100, maxKeys: 100 }),
    transitLive: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 100, maxKeys: 100 }),
  };
}

const SAMPLE_CATALOG_PAYLOAD = {
  systems: [
    {
      id: 'mtc',
      name: 'MTC Chennai',
      city: 'Chennai',
      state: 'Tamil Nadu',
      kind: 'city_bus',
      map: 'https://reclaim.city/chennai',
      live_buses: true,
      live_arrivals: true,
      timetable_tools: true,
      planner_on_map: true,
      alerts: false,
    },
    {
      id: 'ksrtc_sample',
      name: 'Sample Timetable Network',
      city: 'Kochi',
      state: 'Kerala',
      kind: 'city_bus',
      map: 'https://reclaim.city/kochi',
      live_buses: false,
      live_arrivals: false,
      timetable_tools: true,
      planner_on_map: false,
      alerts: false,
    },
  ],
};

function makeCatalogAndRouteFetch(
  routes: Record<string, (url: URL) => Response | Promise<Response>>,
  calls?: string[]
): typeof fetch {
  return async (input) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls?.push(rawUrl);
    const parsed = new URL(rawUrl);
    if (parsed.pathname === '/transit/v1/systems') {
      return jsonRes(SAMPLE_CATALOG_PAYLOAD);
    }
    const handler = routes[parsed.pathname];
    if (handler) return handler(parsed);
    return jsonRes({ error: 'Not mocked' }, 404);
  };
}

afterEach(() => {
  clearReclaimCityCaches();
});

describe('Reclaim.city transit catalog & attribution', () => {
  it('parses systems dynamically with live flags, isNationwide: false, and honest attribution', () => {
    const catalog = mapTransitSystemsPayload(SAMPLE_CATALOG_PAYLOAD, '2027-01-02T00:00:00.000Z');
    assert.equal(catalog.systems.length, 2);
    assert.equal(catalog.liveSystemsCount, 1);

    const mtc = catalog.byId.get('mtc')!;
    assert.equal(mtc.liveBuses, true);
    assert.equal(mtc.liveArrivals, true);
    assert.equal(mtc.isNationwide, false);
    assert.match(mtc.coverageLabel, /regional feed, not nationwide/i);
    assert.match(mtc.attribution, /reclaim\.city/i);
    assert.equal(mtc.attributionLinkLabel, 'View map on Reclaim.city');
    assert.equal(getTransitMapLinkLabel('https://reclaimchennai.city/route/21G'), 'View map on Reclaim.city');
    assert.notEqual(mtc.attributionLinkLabel, 'Check on operator site');

    const staticNet = catalog.byId.get('ksrtc_sample')!;
    assert.equal(staticNet.liveBuses, false);
    assert.equal(staticNet.liveArrivals, false);
    assert.match(staticNet.attribution, /^Bus data:/);
  });

  it('rejects unknown system IDs with 400 BEFORE any upstream stop/departure/plan/bus call', async () => {
    const calls: string[] = [];
    const fetchImpl = makeCatalogAndRouteFetch({}, calls);

    const res = await handleApiRequest({
      method: 'GET',
      url: '/api/transit/stops?system=notreal99&q=tambaram',
      fetchImpl,
      limiters: freshLimiters(),
    });

    assert.equal(res.status, 400);
    assert.equal((res.body as { state: string }).state, 'error');
    // Only the catalog call ran; no /stops call was made
    assert.equal(calls.filter((u) => u.includes('/transit/v1/stops')).length, 0);
  });

  it('handles empty or errored catalog cleanly without fabricating networks', async () => {
    const emptyFetch: typeof fetch = async () => jsonRes({ systems: [] });
    const emptyRes = await fetchTransitCatalog({ fetchImpl: emptyFetch });
    assert.equal(emptyRes.ok, false);

    clearReclaimCityCaches();
    const errFetch: typeof fetch = async () => new Response('boom', { status: 500 });
    const errRes = await fetchTransitCatalog({ fetchImpl: errFetch });
    assert.equal(errRes.ok, false);
    assert.equal(errRes.state, 'error');
  });

  it('enforces query length validation on /api/transit/systems and stops', async () => {
    const longQ = 'a'.repeat(85);
    const sysRes = await handleApiRequest({
      method: 'GET',
      url: `/api/transit/systems?q=${longQ}`,
      fetchImpl: makeCatalogAndRouteFetch({}),
      limiters: freshLimiters(),
    });
    assert.equal(sysRes.status, 400);

    const stopRes = await handleApiRequest({
      method: 'GET',
      url: `/api/transit/stops?system=mtc&q=${longQ}`,
      fetchImpl: makeCatalogAndRouteFetch({}),
      limiters: freshLimiters(),
    });
    assert.equal(stopRes.status, 400);
  });
});

describe('Reclaim.city stops, departures, plan & live buses normalization', () => {
  it('normalizes places[] and excludes non-boardable landmarks with empty stop_ids', () => {
    const result = mapTransitStopsPayload({
      places: [
        { name: 'Tambaram Bus Stand', kind: 'stop', stop_ids: ['S00900', 'S00901'], trips_a_day: 420 },
        { name: 'Some Mall Landmark', kind: 'landmark', stop_ids: [] },
        { name: 'Unmapped Place', kind: 'place', stop_ids: [] },
      ],
    });
    assert.equal(result.stops.length, 1);
    assert.equal(result.stops[0].primaryStopId, 'S00900');
    assert.equal(result.excludedLandmarksCount, 2);
  });

  it('normalizes stops[] from lat/lon query and excludes rail fields', () => {
    const result = mapTransitStopsPayload({
      stops: [
        {
          id: 'S100',
          name: 'Guindy',
          lat: 13.01,
          lon: 80.22,
          walk_m: 150,
          walk_min: 2,
          routes: ['21G', 'M70'],
          map: 'https://reclaim.city/chennai?stop=S100',
        },
      ],
    });
    assert.equal(result.stops.length, 1);
    const stop = result.stops[0] as unknown as Record<string, unknown>;
    for (const forbidden of ['trainType', 'operatesOnDate', 'quota', 'class', 'PNR']) {
      assert.equal(forbidden in stop, false);
    }
    assert.equal(stop.mapLinkLabel, 'View map on Reclaim.city');
  });

  it('separates live predictions, live.note, and weekday timetable, preserving stop.warning verbatim', () => {
    const catalog = mapTransitSystemsPayload(SAMPLE_CATALOG_PAYLOAD, '2027-01-02T00:00:00.000Z');
    const mtc = catalog.byId.get('mtc')!;

    const mapped = mapTransitDeparturesPayload(
      {
        stop: {
          name: 'Tambaram East',
          stop_ids: ['S00900'],
          warning: 'Nearest boardable stop resolved 180m away.',
        },
        time: { from: '09:00', to: '10:00', timezone: 'Asia/Kolkata (IST)', day_note: 'Weekday timetable' },
        live: {
          feed_age_s: 150,
          buses: [{ route: '21G', at: '09:06', in_min: 6, towards: 'Broadway', bus: 'TN01' }],
          note: 'Live feed may lag near depot.',
        },
        timetable: {
          routes: [{ route: '21G', towards: 'Broadway', first: '09:00', last: '09:55', departures: 6, every_min: 10 }],
        },
      },
      mtc,
      'Tambaram',
      60,
      '2027-01-02T03:30:00.000Z'
    );

    assert.equal(mapped.stop.warnings[0], 'Nearest boardable stop resolved 180m away.');
    assert.equal(mapped.live.supported, true);
    assert.equal(mapped.live.isStale, true); // 150s > 120s threshold
    assert.equal(mapped.live.predictions.length, 1);
    assert.equal(mapped.live.note, 'Live feed may lag near depot.');
    assert.equal(mapped.timetable?.routes.length, 1);
    assert.equal(mapped.supportsFares, false);
    assert.equal(mapped.supportsSeats, false);
    assert.equal(mapped.supportsBooking, false);

    // Timetable-only network with no live block makes no live claims
    const staticNet = catalog.byId.get('ksrtc_sample')!;
    const staticMapped = mapTransitDeparturesPayload(
      {
        stop: { name: 'Aluva', stop_ids: ['K01'] },
        timetable: { routes: [{ route: '101', first: '08:00', last: '09:00', departures: 4 }] },
      },
      staticNet,
      'Aluva',
      60,
      '2027-01-02T03:30:00.000Z'
    );
    assert.equal(staticMapped.live.supported, false);
    assert.equal(staticMapped.live.predictions.length, 0);
  });

  it('clamps departure window (15–120) and limit (1–30) before calling upstream', async () => {
    const calls: string[] = [];
    const fetchImpl = makeCatalogAndRouteFetch(
      {
        '/transit/v1/departures': () =>
          jsonRes({ stop: { name: 'Tambaram', stop_ids: ['S00900'] }, timetable: { routes: [] } }),
      },
      calls
    );

    await fetchTransitDepartures(
      { system: 'mtc', stop: 'S00900', time: '08:30', windowMinutes: 500, limit: 99 },
      { fetchImpl }
    );
    const depUrl = new URL(calls.find((u) => u.includes('/transit/v1/departures'))!);
    assert.equal(depUrl.searchParams.get('window_min'), '120');
    assert.equal(depUrl.searchParams.get('limit'), '30');
  });

  it('maps plan options with walk + bus legs, also_matched, and non-live/non-date-specific labels', () => {
    const catalog = mapTransitSystemsPayload(SAMPLE_CATALOG_PAYLOAD, '2027-01-02T00:00:00.000Z');
    const mtc = catalog.byId.get('mtc')!;

    const mapped = mapTransitPlanPayload(
      {
        from: { name: 'Tambaram', also_matched: ['Tambaram Sanatorium'] },
        to: { name: 'T Nagar', also_matched: ['T Nagar Bus Depot'] },
        options: [
          {
            leave: '09:00',
            arrive: '09:48',
            total_min: 48,
            walk_min: 5,
            wait_min: 3,
            ride_min: 40,
            changes: 0,
            legs: [
              { walk_min: 5, walk_m: 380, role: 'access' },
              {
                bus: '21G',
                towards: 'Broadway',
                board: 'Tambaram',
                board_stop_id: 'S00900',
                board_at: '09:05',
                alight: 'T Nagar',
                alight_stop_id: 'S00123',
                arrive_at: '09:45',
                stops: 18,
                every_min: 12,
                map: 'https://reclaim.city/chennai/route/21G',
              },
            ],
          },
        ],
      },
      mtc,
      false,
      '2027-01-02T03:30:00.000Z'
    );

    assert.equal(mapped.isDateSpecific, false);
    assert.equal(mapped.isLiveTracking, false);
    assert.equal(mapped.from?.alsoMatched[0], 'Tambaram Sanatorium');
    assert.equal(mapped.options.length, 1);
    assert.equal(mapped.options[0].legs[0].kind, 'walk');
    assert.equal(mapped.options[0].legs[1].kind, 'bus');
    if (mapped.options[0].legs[1].kind === 'bus') {
      assert.equal(mapped.options[0].legs[1].mapLinkLabel, 'View map on Reclaim.city');
    }
  });

  it('returns live_not_supported with ZERO upstream /buses call when catalog liveBuses is false', async () => {
    const calls: string[] = [];
    const fetchImpl = makeCatalogAndRouteFetch({}, calls);

    const res = await fetchTransitBuses({ system: 'ksrtc_sample' }, { fetchImpl });
    assert.equal(res.state, 'live_not_supported');
    assert.equal(calls.filter((u) => u.includes('/transit/v1/buses')).length, 0);
  });

  it('flags stale bus fixes and clamps radius_m (100–50000) and limit (1–50)', async () => {
    const calls: string[] = [];
    const fetchImpl = makeCatalogAndRouteFetch(
      {
        '/transit/v1/buses': () =>
          jsonRes({
            feed_age_s: 30,
            matched: 2,
            buses: [
              { bus: 'B1', lat: 13.0, lon: 80.2, fix_age_s: 20, route: '21G' },
              { bus: 'B2', lat: 13.01, lon: 80.21, fix_age_s: TRANSIT_STALE_THRESHOLD_SECONDS + 5, route: '21G' },
            ],
          }),
      },
      calls
    );

    const res = await fetchTransitBuses(
      { system: 'mtc', lat: 13.0, lon: 80.2, radiusM: 999999, limit: 200 },
      { fetchImpl }
    );
    const busUrl = new URL(calls.find((u) => u.includes('/transit/v1/buses'))!);
    assert.equal(busUrl.searchParams.get('radius_m'), '50000');
    assert.equal(busUrl.searchParams.get('limit'), '50');
    assert.equal(res.isStale, false);
    assert.equal(res.buses[0].isStale, false);
    assert.equal(res.buses[1].isStale, true);

    const directMap = mapTransitBusesPayload(
      { feed_age_s: 200, buses: [{ bus: 'B3', lat: 13.0, lon: 80.2, fix_age_s: 10 }] },
      mapTransitSystemsPayload(SAMPLE_CATALOG_PAYLOAD, '2027-01-02T00:00:00.000Z').byId.get('mtc')!,
      '2027-01-02T03:30:00.000Z'
    );
    assert.equal(directMap.isStale, true);
    assert.equal(directMap.buses[0].isStale, true);
  });
});

describe('Reclaim.city caching, dedupe & error handling', () => {
  it('caches catalog (12h), stops (6h), departures (20s live / 10m static), and buses (20s), and dedupes concurrent calls', async () => {
    let now = 1_700_000_000_000;
    let stopHits = 0;
    let busHits = 0;
    let depStaticHits = 0;
    let depLiveHits = 0;

    const fetchImpl = makeCatalogAndRouteFetch({
      '/transit/v1/stops': async () => {
        stopHits += 1;
        await new Promise((r) => setTimeout(r, 15));
        return jsonRes({ places: [{ name: 'Tambaram', kind: 'stop', stop_ids: ['S1'] }] });
      },
      '/transit/v1/buses': async () => {
        busHits += 1;
        return jsonRes({ feed_age_s: 10, buses: [{ bus: 'B1', lat: 13.0, lon: 80.2, fix_age_s: 10 }] });
      },
      '/transit/v1/departures': async (url) => {
        if (url.searchParams.get('system') === 'mtc') {
          depLiveHits += 1;
          return jsonRes({ stop: { name: 'Tambaram' }, live: { buses: [] } });
        }
        depStaticHits += 1;
        return jsonRes({ stop: { name: 'Aluva' }, timetable: { routes: [] } });
      },
    });

    // Concurrent identical calls deduplicate to 1 upstream request
    const [s1, s2] = await Promise.all([
      fetchTransitStops({ system: 'mtc', q: 'Tambaram' }, { fetchImpl, nowMs: () => now }),
      fetchTransitStops({ system: 'mtc', q: 'Tambaram' }, { fetchImpl, nowMs: () => now }),
    ]);
    assert.equal(stopHits, 1);
    assert.equal(s1.state, 'connected');
    assert.equal(s2.state, 'connected');

    // Stops stay cached within 6h TTL, expire after
    now += TRANSIT_STOPS_CACHE_TTL_MS - 1000;
    const s3 = await fetchTransitStops({ system: 'mtc', q: 'Tambaram' }, { fetchImpl, nowMs: () => now });
    assert.equal(s3.cached, true);
    assert.equal(stopHits, 1);

    now += 2000;
    await fetchTransitStops({ system: 'mtc', q: 'Tambaram' }, { fetchImpl, nowMs: () => now });
    assert.equal(stopHits, 2);

    // Live buses cached for 20s
    await fetchTransitBuses({ system: 'mtc' }, { fetchImpl, nowMs: () => now });
    await fetchTransitBuses({ system: 'mtc' }, { fetchImpl, nowMs: () => now + TRANSIT_BUSES_CACHE_TTL_MS - 1000 });
    assert.equal(busHits, 1);
    await fetchTransitBuses({ system: 'mtc' }, { fetchImpl, nowMs: () => now + TRANSIT_BUSES_CACHE_TTL_MS + 1000 });
    assert.equal(busHits, 2);

    // Departures TTL: 20s live vs 10m timetable-only
    await fetchTransitDepartures({ system: 'mtc', stop: 'S1', time: '09:00' }, { fetchImpl, nowMs: () => now });
    await fetchTransitDepartures({ system: 'mtc', stop: 'S1', time: '09:00' }, { fetchImpl, nowMs: () => now + TRANSIT_LIVE_DEPARTURES_TTL_MS + 1000 });
    assert.equal(depLiveHits, 2);

    await fetchTransitDepartures({ system: 'ksrtc_sample', stop: 'K1', time: '09:00' }, { fetchImpl, nowMs: () => now });
    await fetchTransitDepartures({ system: 'ksrtc_sample', stop: 'K1', time: '09:00' }, { fetchImpl, nowMs: () => now + TRANSIT_TIMETABLE_DEPARTURES_TTL_MS - 1000 });
    assert.equal(depStaticHits, 1);

    // Plan cache + catalog cache sanity constant check
    assert.equal(TRANSIT_CATALOG_CACHE_TTL_MS, 12 * 60 * 60 * 1000);
    const planCalls: string[] = [];
    const planFetch = makeCatalogAndRouteFetch(
      {
        '/transit/v1/plan': () => jsonRes({ from: { name: 'A' }, to: { name: 'B' }, options: [] }),
      },
      planCalls
    );
    await fetchTransitPlan({ system: 'mtc', from: 'A', to: 'B', time: '09:00' }, { fetchImpl: planFetch, nowMs: () => now });
    const p2 = await fetchTransitPlan({ system: 'mtc', from: 'A', to: 'B', time: '09:00' }, { fetchImpl: planFetch, nowMs: () => now + 5000 });
    assert.equal(p2.cached, true);
    assert.equal(planCalls.filter((u) => u.includes('/transit/v1/plan')).length, 1);
  });

  it('maps 429 rate_limited + backoff, non-JSON, oversized payload, timeout, and redacts sensitive text', async () => {
    let now = 1_700_000_000_000;
    let hits = 0;
    const rateLimitFetch: typeof fetch = async () => {
      hits += 1;
      return jsonRes({ error: 'slow down' }, 429);
    };
    const r1 = await fetchTransitCatalog({ fetchImpl: rateLimitFetch, nowMs: () => now });
    assert.equal(r1.ok, false);
    assert.equal(r1.state, 'rate_limited');
    // Second call hits 30s backoff without touching upstream
    const r2 = await fetchTransitCatalog({ fetchImpl: rateLimitFetch, nowMs: () => now + 5000 });
    assert.equal(r2.ok, false);
    assert.equal(r2.state, 'rate_limited');
    assert.equal(hits, 1);

    clearReclaimCityCaches();
    const nonJsonFetch: typeof fetch = async () =>
      new Response('<html>oops</html>', { status: 200, headers: { 'content-type': 'text/html' } });
    const nj = await fetchTransitCatalog({ fetchImpl: nonJsonFetch, nowMs: () => now });
    assert.equal(nj.ok, false);
    assert.equal(nj.state, 'error');

    clearReclaimCityCaches();
    const bigFetch: typeof fetch = async () =>
      new Response('x'.repeat(1024 * 1024 + 50), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    const big = await fetchTransitCatalog({ fetchImpl: bigFetch, nowMs: () => now });
    assert.equal(big.ok, false);
    assert.match(big.message, /size limit/i);

    clearReclaimCityCaches();
    const timeoutFetch: typeof fetch = async () => {
      const err = new Error('aborted');
      err.name = 'TimeoutError';
      throw err;
    };
    const to = await fetchTransitCatalog({ fetchImpl: timeoutFetch, nowMs: () => now });
    assert.equal(to.ok, false);
    assert.match(to.message, /timed out/i);

    clearReclaimCityCaches();
    const leakFetch: typeof fetch = async () =>
      jsonRes({ error: 'bad Bearer secret-token-123 at https://internal.example/key' }, 500);
    const leaked = await fetchTransitCatalog({ fetchImpl: leakFetch, nowMs: () => now });
    assert.equal(leaked.ok, false);
    assert.equal(leaked.message.includes('secret-token-123'), false);
    assert.equal(leaked.message.includes('internal.example'), false);
  });
});

describe('Strict separation: Reclaim.city cannot hijack /api/rail/*', () => {
  it('ignores RAIL_PROVIDER_KIND=reclaimcity, Reclaim.city base URL, and RECLAIMCITY_SYSTEM on /api/rail/*', async () => {
    const poisonedEnv: NodeJS.ProcessEnv = {
      RAIL_PROVIDER_KIND: 'reclaimcity',
      RAIL_PROVIDER_BASE_URL: 'https://api.reclaim.city',
      RECLAIMCITY_SYSTEM: 'mtc',
    };

    const calls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      calls.push(String(input));
      return jsonRes({ error: 'should not be called' }, 500);
    };

    const statusRes = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/status',
      env: poisonedEnv,
      fetchImpl,
      limiters: freshLimiters(),
    });
    assert.equal(statusRes.status, 200);
    const statusBody = statusRes.body as { state: string; providerKind?: string; providerName?: string };
    assert.notEqual(statusBody.providerKind, 'reclaimcity');
    assert.notEqual(statusBody.providerName, 'ReclaimCity');
    assert.notEqual(statusBody.state, 'connected');
    assert.equal(calls.length, 0);

    const searchRes = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=TCR&dest=ERS&date=2027-02-01&system=mtc&time=09:00',
      env: poisonedEnv,
      fetchImpl,
      limiters: freshLimiters(),
    });
    assert.equal(searchRes.status, 503);
    const searchBody = searchRes.body as { providerKind?: string; state: string };
    assert.equal(searchBody.state, 'not_connected');
    assert.notEqual(searchBody.providerKind, 'reclaimcity');
    assert.equal(calls.length, 0);

    // Even if a generic rail API key is set alongside api.reclaim.city, it is rejected
    const poisonedWithKey = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/status',
      env: { ...poisonedEnv, RAIL_PROVIDER_API_KEY: 'dummy-generic-key' },
      fetchImpl,
      limiters: freshLimiters(),
    });
    assert.equal(poisonedWithKey.status, 200);
    assert.equal((poisonedWithKey.body as { state: string }).state, 'not_connected');
    assert.equal(calls.length, 0);
  });

  it('keeps RailRadar exclusively on /api/rail/status even if RECLAIMCITY_SYSTEM is set', async () => {
    const env: NodeJS.ProcessEnv = {
      RAIL_PROVIDER_KIND: 'railradar',
      RAILRADAR_API_KEY: 'test-only-dummy-key',
      RECLAIMCITY_SYSTEM: 'mtc',
    };

    const statusRes = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/status',
      env,
      limiters: freshLimiters(),
    });
    assert.equal(statusRes.status, 200);
    const body = statusRes.body as { state: string; providerKind: string; providerName: string };
    assert.equal(body.state, 'connected');
    assert.equal(body.providerKind, 'railradar');
    assert.equal(body.providerName, 'RailRadar');
  });
});
