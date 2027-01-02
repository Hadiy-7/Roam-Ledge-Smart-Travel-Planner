import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  dispatchApiNodeRequest,
  handleApiRequest,
  isStaticMissingFileRequest,
} from '../server/apiRouter.ts';
import {
  clearGeoCache,
  GEO_CACHE_TTL_MS,
  GEO_MAX_RESPONSE_BYTES,
  getGeoCacheSize,
  makeGeoCacheKey,
  parseStrictLatLng,
  readMapsServerKey,
  reverseGeocodeServer,
} from '../server/geoAdapter.ts';
import { extractClientKey, InMemoryRateLimiter } from '../server/rateLimit.ts';
import { buildProviderStatusesFromRailStatus } from '../services/providerClient.ts';
import { formatLocalIsoDate, getDefaultDates } from '../data/tripData.ts';
import { scanBundleContent } from '../../scripts/build-prod.mjs';

function mockJson(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

describe('InMemoryRateLimiter and client key extraction', () => {
  it('allows up to maxRequests, blocks with Retry-After, and resets after window', () => {
    const limiter = new InMemoryRateLimiter({ windowMs: 10_000, maxRequests: 2, maxKeys: 50 });
    const t0 = 1_700_000_000_000;

    const r1 = limiter.check('1.2.3.4', t0);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);

    const r2 = limiter.check('1.2.3.4', t0 + 1000);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);

    const r3 = limiter.check('1.2.3.4', t0 + 2000);
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);
    assert.ok(r3.retryAfterSeconds >= 1);

    const r4 = limiter.check('1.2.3.4', t0 + 10_001);
    assert.equal(r4.allowed, true);
  });

  it('bounds tracked keys via LRU eviction', () => {
    const limiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 5, maxKeys: 50 });
    for (let i = 0; i < 80; i++) {
      limiter.check(`ip-${i}`, 1_700_000_000_000);
    }
    assert.equal(limiter.size, 50);
  });

  it('extracts first forwarded IP or falls back to remoteAddress', () => {
    assert.equal(
      extractClientKey({ forwardedFor: '203.0.113.1, 10.0.0.1', remoteAddress: '127.0.0.1' }),
      '203.0.113.1'
    );
    assert.equal(extractClientKey({ remoteAddress: '::1' }), '::1');
    assert.equal(extractClientKey({}), 'unknown');
  });
});

describe('geoAdapter validation, key isolation, caching, and error guards', () => {
  beforeEach(() => {
    clearGeoCache();
  });

  it('rejects missing, empty, non-numeric, and out-of-range coordinates (no Null Island)', () => {
    assert.equal(parseStrictLatLng(null, null).ok, false);
    assert.equal(parseStrictLatLng('', '').ok, false);
    assert.equal(parseStrictLatLng('   ', '76.2').ok, false);
    assert.equal(parseStrictLatLng('abc', '76.2').ok, false);
    assert.equal(parseStrictLatLng('95', '76.2').ok, false);
    assert.equal(parseStrictLatLng('10', '190').ok, false);
    assert.equal(parseStrictLatLng('NaN', '76.2').ok, false);
    assert.equal(parseStrictLatLng('Infinity', '76.2').ok, false);

    const valid = parseStrictLatLng('10.5276', '76.2144');
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.lat, 10.5276);
      assert.equal(valid.lng, 76.2144);
    }
  });

  it('reads only GOOGLE_MAPS_API_KEY and ignores VITE_GOOGLE_MAPS_API_KEY', () => {
    assert.equal(readMapsServerKey({ VITE_GOOGLE_MAPS_API_KEY: 'browser-key' }), '');
    assert.equal(readMapsServerKey({ GOOGLE_MAPS_API_KEY: '  srv-key  ' }), 'srv-key');
  });

  it('caches by 4-decimal rounded coords and expires after 24h', async () => {
    let calls = 0;
    let now = 1_700_000_000_000;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return mockJson({
        status: 'OK',
        results: [
          {
            formatted_address: 'Thrissur, Kerala, India',
            place_id: 'plc_1',
            address_components: [
              { long_name: 'Thrissur', short_name: 'Thrissur', types: ['locality'] },
              { long_name: 'Kerala', short_name: 'KL', types: ['administrative_area_level_1'] },
            ],
          },
        ],
      });
    };

    const key = makeGeoCacheKey(10.52761, 76.21441);
    assert.equal(key, '10.5276,76.2144');

    const r1 = await reverseGeocodeServer(10.52761, 76.21441, 'test-key', {
      fetchImpl,
      nowMs: () => now,
    });
    assert.equal(r1.state, 'ok');
    assert.equal(r1.label, 'Thrissur');
    assert.equal(calls, 1);
    assert.equal(getGeoCacheSize(), 1);

    const r2 = await reverseGeocodeServer(10.52764, 76.21444, 'test-key', {
      fetchImpl,
      nowMs: () => now + 60_000,
    });
    assert.equal(r2.state, 'ok');
    assert.equal(calls, 1);

    now += GEO_CACHE_TTL_MS + 1000;
    await reverseGeocodeServer(10.52764, 76.21444, 'test-key', {
      fetchImpl,
      nowMs: () => now,
    });
    assert.equal(calls, 2);
  });

  it('rejects non-JSON and oversized upstream payloads and maps quota/zero results cleanly', async () => {
    const nonJson = await reverseGeocodeServer(10.1, 76.1, 'test-key', {
      fetchImpl: async () =>
        new Response('<html>error</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    });
    assert.equal(nonJson.state, 'error');

    const tooBig = await reverseGeocodeServer(10.2, 76.2, 'test-key', {
      fetchImpl: async () =>
        new Response('x'.repeat(GEO_MAX_RESPONSE_BYTES + 10), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    });
    assert.equal(tooBig.state, 'error');

    const quota = await reverseGeocodeServer(10.3, 76.3, 'test-key', {
      fetchImpl: async () => mockJson({ status: 'OVER_QUERY_LIMIT' }),
    });
    assert.equal(quota.state, 'quota_exceeded');

    const zero = await reverseGeocodeServer(10.4, 76.4, 'test-key', {
      fetchImpl: async () => mockJson({ status: 'ZERO_RESULTS', results: [] }),
    });
    assert.equal(zero.state, 'zero_results');
  });
});

describe('shared apiRouter HTTP correctness and validation', () => {
  beforeEach(() => {
    clearGeoCache();
  });

  it('returns 400 on /api/geo/reverse without valid params and never calls fetch', async () => {
    let called = false;
    const fetchImpl: typeof fetch = async () => {
      called = true;
      return mockJson({});
    };

    const missing = await handleApiRequest({
      method: 'GET',
      url: '/api/geo/reverse',
      env: { GOOGLE_MAPS_API_KEY: 'srv-key' },
      fetchImpl,
      limiters: { geo: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(missing.status, 400);
    assert.equal(called, false);

    const empty = await handleApiRequest({
      method: 'GET',
      url: '/api/geo/reverse?lat=&lng=',
      env: { GOOGLE_MAPS_API_KEY: 'srv-key' },
      fetchImpl,
      limiters: { geo: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(empty.status, 400);
    assert.equal(called, false);
  });

  it('returns 503 when only VITE_GOOGLE_MAPS_API_KEY is set, and 429 with Retry-After when limited', async () => {
    const noSrvKey = await handleApiRequest({
      method: 'GET',
      url: '/api/geo/reverse?lat=10.5276&lng=76.2144',
      env: { VITE_GOOGLE_MAPS_API_KEY: 'browser-only-key' },
      limiters: { geo: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 5 }) },
    });
    assert.equal(noSrvKey.status, 503);

    const tightLimiter = new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 1 });
    await handleApiRequest({
      method: 'GET',
      url: '/api/geo/reverse?lat=10.5276&lng=76.2144',
      clientKey: 'client-a',
      env: {},
      limiters: { geo: tightLimiter },
    });
    const blocked = await handleApiRequest({
      method: 'GET',
      url: '/api/geo/reverse?lat=10.5276&lng=76.2144',
      clientKey: 'client-a',
      env: {},
      limiters: { geo: tightLimiter },
    });
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers['Retry-After']);
  });

  it('validates /api/rail/stations and /api/rail/search and blocks client system/time on RailRadar', async () => {
    const requestedUrls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      requestedUrls.push(String(input));
      return mockJson({ success: true, data: [] });
    };
    const railEnv = {
      RAIL_PROVIDER_KIND: 'railradar',
      RAILRADAR_API_KEY: 'rr_test_secret_not_real',
    };

    const tooLong = await handleApiRequest({
      method: 'GET',
      url: `/api/rail/stations?q=${'A'.repeat(81)}`,
      env: railEnv,
      fetchImpl,
      limiters: { stations: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(tooLong.status, 400);

    const badStation = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=INVALID!&dest=ERS&date=2027-01-15',
      env: railEnv,
      fetchImpl,
      limiters: { search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(badStation.status, 400);

    const sameStation = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=TCR&dest=TCR&date=2027-01-15',
      env: railEnv,
      fetchImpl,
      limiters: { search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(sameStation.status, 400);

    const badDate = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=TCR&dest=ERS&date=2027-02-30',
      env: railEnv,
      fetchImpl,
      limiters: { search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(badDate.status, 400);

    const badPax = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=TCR&dest=ERS&date=2027-01-15&passengers=9',
      env: railEnv,
      fetchImpl,
      limiters: { search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(badPax.status, 400);

    const badClass = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=TCR&dest=ERS&date=2027-01-15&class=ZZ',
      env: railEnv,
      fetchImpl,
      limiters: { search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(badClass.status, 400);

    const badQuota = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=TCR&dest=ERS&date=2027-01-15&quota=NOPE',
      env: railEnv,
      fetchImpl,
      limiters: { search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(badQuota.status, 400);

    const valid = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/search?origin=TCR&dest=ERS&date=2027-01-15&system=evil&time=08:30',
      env: railEnv,
      fetchImpl,
      limiters: { search: new InMemoryRateLimiter({ windowMs: 60_000, maxRequests: 10 }) },
    });
    assert.equal(valid.status, 200);
    assert.ok(requestedUrls.length >= 1);
    assert.ok(requestedUrls.every((u) => !u.includes('system=') && !u.includes('evil')));
  });

  it('returns JSON 404 for unknown /api/*, 405 for POST, and detects missing static files', async () => {
    const notFound = await handleApiRequest({ method: 'GET', url: '/api/does-not-exist' });
    assert.equal(notFound.status, 404);
    assert.ok(notFound.headers['Content-Type'].includes('application/json'));

    const methodNotAllowed = await handleApiRequest({ method: 'POST', url: '/api/rail/status' });
    assert.equal(methodNotAllowed.status, 405);
    assert.equal(methodNotAllowed.headers.Allow, 'GET');

    assert.equal(isStaticMissingFileRequest('/robots.txt'), true);
    assert.equal(isStaticMissingFileRequest('/sitemap.xml'), true);
    assert.equal(isStaticMissingFileRequest('/missing.js'), true);
    assert.equal(isStaticMissingFileRequest('/trips/123'), false);
    assert.equal(isStaticMissingFileRequest('/'), false);
  });

  it('preserves req.originalUrl when Express strips the /api mount prefix', async () => {
    let statusCode = 0;
    const headers: Record<string, string> = {};
    let body = '';
    const mockReq = {
      method: 'GET',
      url: '/rail/status',
      originalUrl: '/api/rail/status',
      headers: {},
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as Parameters<typeof dispatchApiNodeRequest>[0];
    const mockRes = {
      set statusCode(val: number) {
        statusCode = val;
      },
      get statusCode() {
        return statusCode;
      },
      setHeader(k: string, v: string) {
        headers[k] = v;
      },
      end(chunk: string) {
        body = chunk;
      },
    } as unknown as Parameters<typeof dispatchApiNodeRequest>[1];

    await dispatchApiNodeRequest(mockReq, mockRes, {
      RAIL_PROVIDER_KIND: 'railradar',
      RAILRADAR_API_KEY: 'rr_test_secret_not_real',
    });
    assert.equal(statusCode, 200);
    assert.ok(headers['Content-Type'].includes('application/json'));
    const parsed = JSON.parse(body) as { state: string; providerName: string };
    assert.equal(parsed.state, 'connected');
    assert.equal(parsed.providerName, 'RailRadar');
  });

  it('returns safe 500 JSON without leaking stack or secret if handler throws', async () => {
    const brokenEnv = {
      get RAIL_PROVIDER_KIND(): string {
        throw new Error('boom rr_leak_token_999');
      },
    } as unknown as NodeJS.ProcessEnv;

    const res = await handleApiRequest({
      method: 'GET',
      url: '/api/rail/status',
      env: brokenEnv,
    });
    assert.equal(res.status, 500);
    const serialized = JSON.stringify(res.body);
    assert.equal(serialized.includes('rr_leak_token_999'), false);
    assert.equal(serialized.includes('stack'), false);
  });
});

describe('providerClient status mapping', () => {
  it('reports RailRadar timetable connected without claiming fare/seat availability', () => {
    const mapped = buildProviderStatusesFromRailStatus(
      {
        state: 'connected',
        providerName: 'RailRadar',
        providerKind: 'railradar',
        supportsFareAvailability: false,
        supportsConnections: false,
        coverage: {
          isNationwide: true,
          stationDirectoryCount: null,
          directorySource: 'RailRadar',
          uncheckedStations: [],
          uncheckedRoutes: [],
          message: 'Timetable only',
        },
        checkedAt: '2027-01-01T00:00:00.000Z',
        setupHint: '',
      },
      '2027-01-01T00:00:00.000Z'
    );
    const rail = mapped.statuses.find((s) => s.providerId === 'irctc');
    assert.ok(rail);
    assert.equal(rail.connectionState, 'connected');
    assert.equal(rail.status, 'Not checked');
    assert.ok(rail.providerName.includes('RailRadar'));
    assert.ok(mapped.summaryMessage.includes('RailRadar'));
    assert.ok(mapped.statuses.every((s) => s.status !== 'Available'));
  });

  it('handles not_connected and error rail statuses honestly', () => {
    const notConnected = buildProviderStatusesFromRailStatus(
      {
        state: 'not_connected',
        providerName: null,
        supportsFareAvailability: false,
        supportsConnections: false,
        coverage: {
          isNationwide: false,
          stationDirectoryCount: null,
          directorySource: null,
          uncheckedStations: [],
          uncheckedRoutes: [],
          message: '',
        },
        checkedAt: '2027-01-01T00:00:00.000Z',
        setupHint: '',
      },
      '2027-01-01T00:00:00.000Z'
    );
    assert.ok(notConnected.summaryMessage.includes('no live APIs connected'));
    assert.ok(notConnected.statuses.every((s) => s.status === 'Provider unavailable'));

    const errored = buildProviderStatusesFromRailStatus(
      {
        state: 'error',
        providerName: 'RailRadar',
        providerKind: 'railradar',
        supportsFareAvailability: false,
        supportsConnections: false,
        coverage: {
          isNationwide: false,
          stationDirectoryCount: null,
          directorySource: null,
          uncheckedStations: [],
          uncheckedRoutes: [],
          message: '',
        },
        checkedAt: '2027-01-01T00:00:00.000Z',
        setupHint: '',
      },
      '2027-01-01T00:00:00.000Z'
    );
    assert.ok(errored.summaryMessage.includes('error'));
  });
});

describe('local date formatting and production bundle guard', () => {
  it('formats local calendar dates without UTC day shift', () => {
    const localLateNight = new Date(2027, 0, 10, 0, 30, 0);
    assert.equal(formatLocalIsoDate(localLateNight), '2027-01-10');

    const defaults = getDefaultDates(7, 2, localLateNight);
    assert.equal(defaults.departureDate, '2027-01-17');
    assert.equal(defaults.returnDate, '2027-01-19');
  });

  it('detects jsxDEV and /app/applet in bundle scan guard', () => {
    assert.deepEqual(scanBundleContent('export const ok = jsx("div", {});'), {
      jsxDevCount: 0,
      appletPathCount: 0,
    });
    assert.deepEqual(
      scanBundleContent('jsxDEV("div",{fileName:"/app/applet/src/App.tsx"}); jsxDEV("span",{})'),
      {
        jsxDevCount: 2,
        appletPathCount: 1,
      }
    );
  });
});
