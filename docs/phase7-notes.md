# Phase 7 Notes — Zero-Cost Performance, Reliability & Cost Hygiene

**Date:** 2 January 2027  
**Scope:** Measure-first optimization of bundle loading, server/client request hygiene, HTTP caching, unused dependency cleanup, lockfile alignment, and mocked unit tests. Zero product behavior regressions, zero new paid services, zero secrets changed, and zero push/publish/redeploy.

---

## 1. Before / After Build Measurements

Both builds ran `npm run build` (`scripts/build-prod.mjs`, forcing `NODE_ENV=production` and checking for `0 jsxDEV` and `0 /app/applet`).

| Metric | Before (Baseline) | After (Phase 7) | Delta |
| --- | --- | --- | --- |
| Build time | `1.10s` | `541ms` | `-50.8%` |
| Initial JS (`index-*.js`) | `529.99 kB` (`138.43 kB` gzip) | `373.59 kB` (`105.17 kB` gzip) | **`-156.40 kB` raw (`-29.5%`) / `-33.26 kB` gzip (`-24.0%`)** |
| CSS (`index-*.css`) | `46.01 kB` (`8.13 kB` gzip) | `46.04 kB` (`8.14 kB` gzip) | `+0.03 kB` |
| HTML (`index.html`) | `2.61 kB` (`0.87 kB` gzip) | `2.61 kB` (`0.87 kB` gzip) | `0.00 kB` |
| Total JS chunks | `1` | `14` | `+13` lazy chunks |
| Vite chunk-size warnings | `1` (>500 kB warning) | **`0`** | Cleared |
| Build guard (`jsxDEV` / `/app/applet`) | `0` / `0` | **`0` / `0`** | Verified across all 14 JS files |

### Post-Optimization Chunk Table (`dist/assets/`)
| Chunk | Raw | Gzip | Load trigger |
| --- | --- | --- | --- |
| `index-CJQKo0TA.js` | `373.59 kB` | `105.17 kB` | Initial load |
| `index-CSF8_UkS.css` | `46.04 kB` | `8.14 kB` | Initial load |
| `TransportView-*.js` | `74.48 kB` | `14.90 kB` | Switching to **Bus & Train** |
| `MapLocationPickerModal-*.js` | `32.91 kB` | `10.54 kB` | Opening **Choose on map** |
| `MapsApiShell-*.js` | `18.30 kB` | `6.68 kB` | Mounting Google Maps `<APIProvider>` |
| `TrustInfoModal-*.js` | `8.22 kB` | `2.81 kB` | Clicking footer legal/trust links |
| `BookingsView-*.js` | `7.69 kB` | `1.75 kB` | Switching to **Bookings** |
| `NearbyTransitPanel-*.js` | `5.83 kB` | `1.94 kB` | Confirming a map pin / nearby lookup |
| `ManualReferenceModal-*.js` | `5.49 kB` | `1.57 kB` | Adding/editing a booking reference |
| `ReportIssueModal-*.js` | `3.62 kB` | `1.19 kB` | Opening **Report incorrect result** |
| `RidesView-*.js` | `3.59 kB` | `1.33 kB` | Switching to **Rides** |
| `StaysView-*.js` | `2.62 kB` | `1.15 kB` | Switching to **Stays** |
| `FoodView-*.js` | `2.23 kB` | `0.96 kB` | Switching to **Food** |
| Shared icon chunks (`train-front`, `arrow-left`) | `0.77 kB` / `0.15 kB` | — | Shared by lazy chunks |

*Note:* Google Maps JS (`@vis.gl/react-google-maps` `<APIProvider>`) is completely isolated inside `src/components/MapsApiShell.tsx` and does not enter the initial chunk or make network requests on page load. Confirmed via headless Chromium network trace (`playwright-cli requests --static`): initial load sends only 9 requests (HTML, CSS, main JS, Google Fonts stylesheet, 5 `.woff2` files); opening **About & Disclaimer** loads only `TrustInfoModal-0hS1Ogwg.js`.

---

## 2. Optimizations Implemented

### Bundle & Lazy Loading
- Created `src/components/MapsApiShell.tsx` to isolate `@vis.gl/react-google-maps` `<APIProvider>`.
- Removed `@vis.gl/react-google-maps` imports from `src/components/MapsProvider.tsx`.
- Wrapped `MapLocationPickerModal.tsx` and `NearbyTransitPanel.tsx` interiors in `<MapsApiShell>`.
- Converted `EndpointPickerField.tsx` (`MapLocationPickerModal`, `NearbyTransitPanel`), `NationwideRailSearch.tsx` (`NearbyTransitPanel`), and `App.tsx` (`TransportView`, `StaysView`, `RidesView`, `FoodView`, `BookingsView`, `ManualReferenceModal`, `ReportIssueModal`, `TrustInfoModal`) to `React.lazy` + `<Suspense>`, mounting modals only when open.
- Preserved `copy-unbundled-src-assets` and `react`/`react-dom` dedupe in `vite.config.ts` (already using `import.meta.dirname` with zero `__dirname` warnings).

### Server Caching, In-Flight Deduplication & Backoff
- `src/server/railRadarAdapter.ts`:
  - True LRU refresh helper (`getCachedLru`) so hot entries are not evicted early.
  - In-flight deduplication maps (`inFlightStations`, `inFlightTimetables`) so concurrent identical lookups share one upstream request.
  - Bounded `429` / `5xx` backoff (`railRadarBackoffUntilMs`): honors numeric `Retry-After`, defaults to `30s` on `429` and `10s` on `5xx`, capped at `5 min`.
  - Added `getRailRadarCacheStats()` and cleared in-flight/backoff state in `clearRailRadarCaches()` and `finally`.
- `src/server/geoAdapter.ts`:
  - Added `inFlightGeo` deduplication for concurrent identical rounded coordinates (cleared in `finally` and `clearGeoCache()`).
- `src/server/reclaimCityAdapter.ts`:
  - Audited and confirmed existing 250-entry bounded LRU caches (`12h` catalog, `6h` stops, `10m` plan & static departures, `20s` live departures & buses), in-flight dedupe across all 5 endpoints, and `429` catalog backoff. No extra changes required.

### HTTP Caching (`server.ts`)
- Hashed `/assets/*` files: `Cache-Control: public, max-age=31536000, immutable`.
- Entry HTML, `/robots.txt`, `/sitemap.xml`: `Cache-Control: no-cache`.
- Other static files (e.g. `favicon.ico`): `Cache-Control: public, max-age=3600`.
- All `/api/*` responses continue sending `Cache-Control: no-store`.

### Client Request Hygiene
- `src/services/geoClient.ts`: added optional `AbortSignal` merged cleanly with the 8-second request timeout.
- `src/components/MapLocationPickerModal.tsx`: added `AbortController` ref to cancel stale or unmounted `reverseGeocodeCoords` calls.
- `src/services/railClient.ts` & `src/services/transitClient.ts`: added `60s` status caches with in-flight deduplication (`clearRailClientStatusCache`, `clearTransitClientStatusCache`) and optional `AbortSignal` forwarding.
- `src/components/NationwideRailSearch.tsx`: added `AbortController` refs for origin/destination autocomplete (cancelled on input change/unmount) and short-circuited duplicate identical `origin:dest:date` search submits.

### Dependency & Lockfile Cleanup
- Verified zero code references to `@google/genai` or `autoprefixer` outside `package.json`.
- Removed `@google/genai` and `autoprefixer` from `package.json` (`50` unused packages dropped).
- Bumped `esbuild` from `^0.25.0` to `^0.28.0` (resolves Vite 8 peer conflict; installed `esbuild@0.28.2`).
- Regenerated `package-lock.json` via `npm install --no-audit --no-fund` and verified a clean `npm ci --no-audit --no-fund && npm ls --depth=0` (**exit `0`**, zero peer conflicts).
- Removed `/bun.lock` so `npm` + `package-lock.json` is the single standardized lockfile (confirmed no references to `bun.lock`/`bun install`/`bunx` in code or config).

---

## 3. Unit Tests Added (`src/utils/phase7.test.ts`)
- Added **4 mocked tests (1 suite)** with zero live API calls:
  1. Concurrent RailRadar station lookup deduplication.
  2. Concurrent RailRadar timetable lookup deduplication across classes.
  3. `429 Retry-After` backoff blocking subsequent upstream calls.
  4. Concurrent `/api/geo/reverse` deduplication + `GEO_CACHE_MAX_ENTRIES` LRU eviction.
- Full test suite: **`92 tests`, `30 suites`, `92 pass`, `0 fail`**.

---

## 4. Zero-Cost & Quota Hygiene Summary

| Service / Layer | Pricing Tier / Assumption | Rate Limit / Quota | Risk & Safeguards |
| --- | --- | --- | --- |
| AI Studio / Cloud Run hosting | Free tier / scale-to-zero assumption | Per platform quota | Hashed asset caching reduces repeat egress; in-memory caches/rate-limiters reset on cold start and are per-instance only |
| RailRadar (`/api/rail/*`) | Free plan (key in Secrets) | ~`500` req/month, `30`/min | Server LRU cache, in-flight dedupe, `429`/`5xx` backoff, client `60s` status cache, duplicate submit guard, no fare/seat/PNR endpoints called |
| Reclaim.city (`/api/transit/*`) | Free, keyless open API | Public community API | `12h`/`6h`/`10m`/`20s` bounded LRU caches, in-flight dedupe, `429` catalog backoff, dynamic catalog validation, manual live-bus refresh |
| Google Maps JS + Geocoding | Optional; **billed if enabled on a billed GCP project** | Per GCP quota & budget | **Paid-risk switch:** keep `VITE_GOOGLE_MAPS_API_KEY` and `GOOGLE_MAPS_API_KEY` unset for zero cost; when enabled, HTTP referrer restriction + `24h` LRU cache + in-flight dedupe + `12/min` per-client limit + lazy loading protect quota |
| Google Fonts | Free CDN | Public | `preconnect` + `display=swap` already present |
| Geoapify (Phase 4A) | **Not integrated** | N/A | Deferred (`docs/research-phase2.md` missing) |
| Database / Auth (Phase 4B) | **Not integrated** | N/A | App remains `localStorage`-only (`docs/research-phase2.md` missing) |

---

## 5. Multi-Instance / Scale-to-Zero Reality
In-memory caches (`railRadarAdapter.ts`, `geoAdapter.ts`, `reclaimCityAdapter.ts`) and rate limiters (`rateLimit.ts`) live inside each Node process. On horizontal scaling or Cloud Run scale-to-zero, cold starts clear caches and reset per-client rate-limit counters. This is an acceptable zero-cost trade-off for a personal/family planner without Redis or a database.

## 6. Intentionally Untouched Items
- `design/` early HTML mockup archive (retained pending owner approval).
- `package.json` `"name": "react-example"` and `"version": "0.0.0"` (left unchanged to avoid disturbing platform metadata/tooling).
- Phase 4A (Geoapify stays), Phase 4B (database/auth), and Phase 5B (Maps replacement) — deferred because `docs/research-phase2.md` does not exist.
