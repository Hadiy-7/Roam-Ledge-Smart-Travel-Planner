# Phase 3 Critical Repairs — Implementation Notes

Date: 2 January 2027
Scope: Confirmed P0/P1 repairs and mandatory quick wins from `docs/audit-phase1.md`. No package major upgrades, no lockfile regeneration, no database/auth changes, no push/publish/redeploy, and no full ReclaimCity refactor (deferred to Prompt 5A).

## Summary of Fixes

### 1. Shared API router, HTTP correctness & real 404s (`BUG-08`, `BUG-09`, `BUG-22`)
- Created `src/server/apiRouter.ts` as the single framework-agnostic API handler (`handleApiRequest`, `dispatchApiNodeRequest`, `isStaticMissingFileRequest`).
- Both Express (`server.ts`) and Vite dev middleware (`vite.config.ts`) now mount the exact same handler (zero duplicated route code).
- Enforced strict HTTP status semantics: `400` (validation), `404` JSON (unknown `/api/*`), `405` JSON + `Allow: GET` (non-GET methods), `429` JSON + `Retry-After` (rate limit), `502`/`503` JSON (upstream/not-configured), safe `500` JSON (no stack traces or secret leaks).
- Fixed Express mount-prefix bug caught during live smoke testing: `dispatchApiNodeRequest` now reads `req.originalUrl || req.url || '/'` so `app.use('/api', ...)` preserves `/api/*` routing.
- Returned real `404 text/plain` for missing `/robots.txt`, `/sitemap.xml`, and file-extension paths instead of `200` SPA HTML.
- Updated `src/services/railClient.ts` so non-2xx JSON error bodies (`400`/`429`/`502`/`503`) surface real messages to the UI instead of falling back to generic `not_connected`.
- Replaced `__dirname` with `import.meta.dirname` in `vite.config.ts`.

### 2. Input validation, rate limiting & `/api/geo/reverse` Null Island fix (`BUG-01`, `BUG-02`)
- Created `src/server/rateLimit.ts` (`InMemoryRateLimiter`, `extractClientKey`) with bounded LRU key map and `Retry-After` headers. Documented as per-instance/best-effort for multi-instance or scale-to-zero deployments.
- Applied per-client limits in `apiRouter.ts`: `/api/geo/reverse` (12/min), `/api/rail/search` (20/min), `/api/rail/stations` (40/min).
- Updated `src/server/geoAdapter.ts`:
  - `parseStrictLatLng` rejects missing, empty, whitespace, non-numeric, non-finite, and out-of-range coordinates (eliminates `Number(null) -> 0` Null Island upstream calls).
  - `readMapsServerKey` reads `GOOGLE_MAPS_API_KEY` only (dropped `VITE_GOOGLE_MAPS_API_KEY` fallback).
  - Added bounded 24h LRU cache (`GEO_CACHE_MAX_ENTRIES = 250`) keyed by coordinates rounded to 4 decimal places.
  - Added JSON `content-type` check, 256 KB response size cap, timeout, and sanitized errors.
- Updated `src/services/geoClient.ts` so app-level `429` rate-limit responses (`state !== 'quota_exceeded'`) do NOT dispatch the global `gmp-quota-exceeded` banner event.

### 3. Deterministic production build (`BUG-03`)
- Created `scripts/build-prod.mjs` exporting `scanBundleContent` and `verifyDistBundles`.
- Updated `package.json` `"build"` script to `"node scripts/build-prod.mjs"`. No dependencies or lockfiles were changed.
- Forces `NODE_ENV=production` cross-platform when invoking Vite and exits non-zero if `dist/assets/*.js` contains any `jsxDEV` or `/app/applet` occurrence.

### 4. Provider status & Refresh honesty (`BUG-04`, `BUG-11`)
- Updated `src/services/providerClient.ts` to call `getRailProviderStatus()` (`/api/rail/status`) via pure mapper `buildProviderStatusesFromRailStatus(railStatus, checkedAt)`.
- `App.tsx` Refresh toast now uses `result.summaryMessage`, reporting RailRadar timetable-only connection accurately while keeping fares, seats, and booking `Not checked` / `Not booked`.
- `BookingsView.tsx` reflects the live `adapterStatuses` returned from `providerClient.ts`.
- Updated `src/components/NationwideRailSearch.tsx` so `StatusBadge` never displays `"Available"` solely because `supportsFareAvailability` or `fareAvailabilitySupported` is `true` — stays `"Not checked"` (or `"Provider unavailable"` on error).

### 5. Legacy ReclaimCity containment (`BUG-05`, `BUG-06`)
- Kept `src/server/reclaimCityAdapter.ts` and `src/utils/reclaimCity.test.ts` in place for Prompt 5A.
- `src/server/railAdapter.ts`: explicit `RAIL_PROVIDER_KIND=railradar` now takes precedence over ReclaimCity URL auto-detection.
- `src/server/apiRouter.ts`: never forwards client `?system=` or `?time=` on RailRadar or generic rail paths; allowlists `?system=` in legacy ReclaimCity mode.
- `src/server/reclaimCityAdapter.ts`: added `ALLOWED_RECLAIMCITY_SYSTEMS` (`mtc`, `bmtc`, `delhi`, `dtc`, `tgsrtc`, `apsrtc`), replaced third-party `mtc`/`bmtc` URLs with official agency URLs (`https://mtcbus.tn.gov.in/`, `https://mybmtc.karnataka.gov.in/`), labelled third-party ReclaimCity URLs as `'View route map on ReclaimCity'` (never `'Check on operator site'`), set `isNationwide: false`, `trainType: 'Other'`, and `operatesOnDate: false`.
- `src/components/NationwideRailSearch.tsx`: tightened `isReclaimCity` check to `providerKind === 'reclaimcity'`, used honest handoff labels, and deduplicated identical ReclaimCity links.

### 6. Security headers (`BUG-07`)
- `server.ts`: `app.disable('x-powered-by')`; sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(), microphone=()`, and `Strict-Transport-Security: max-age=31536000; includeSubDomains` only on HTTPS requests.
- Strict `Content-Security-Policy` and `X-Frame-Options: DENY` are intentionally omitted so the AI Studio preview iframe, Google Maps JS API, and Google Fonts continue to load cleanly.

### 7. Quick wins (`BUG-10`, `BUG-15`, `BUG-16`, `BUG-17`, `BUG-18`, `BUG-20`)
- `BUG-10`: Removed global `console.error` monkey-patch in `src/main.tsx`. Replaced developer AI Studio quota link banner in `src/App.tsx` with a neutral, dismissible end-user notice. Replaced hardcoded `mapId="DEMO_MAP_ID"` and `internalUsageAttributionIds` in `src/components/MapLocationPickerModal.tsx` with optional `VITE_GOOGLE_MAPS_MAP_ID` (falling back to standard `<Marker>` when unset).
- `BUG-15`: `src/hooks/useLocalStorage.ts` now supports an `{ onError }` callback (wired via ref in `App.tsx` to toast storage write failures) and resets to `initialValue` on cross-tab `event.newValue === null`. Moved `setActivePlanId` calls out of `setRawPlans` updaters in both the cleanup effect and `handleDeletePlan`.
- `BUG-16`: Added `createEntityId(prefix)` in `src/App.tsx` using `crypto.randomUUID()` with safe fallback for `ref-`, `rpt-`, and `plan-` IDs.
- `BUG-17`: Added `formatLocalIsoDate` and updated `getDefaultDates` in `src/data/tripData.ts` to use local calendar dates (no UTC shift). In `src/utils/providers.ts`, mapped `non_veg` to `'non-vegetarian '`, removed `.slice(0, 3)` food-stop truncation, and updated `buildLocalRideHandoffs` to prefer destination place/pin/bus stop over raw station code.
- `BUG-18`: Split `sanitizeExternalUrl` (`http:`/`https:` only) from `sanitizeContactUrl` (`tel:`/`mailto:` only); switched `LiveOfferCard.tsx` phone links to `sanitizeContactUrl`.
- `BUG-20` / docs: Updated `metadata.json` (`majorCapabilities: []`, accurate description), `index.html` title/descriptions, `.env.example` (Maps + server-only RailRadar placeholders only), and `README.md` (preserving all valid UTF-8 emojis).

## Verification Results

### Static checks, unit tests & production build
- `npm run lint` (`tsc --noEmit`): **PASS** (0 errors)
- `npx tsx --test "src/utils/*.test.ts"`: **PASS** — **84 tests, 28 suites, 84 pass, 0 fail, 0 skipped** (`duration_ms 1199.293237`). All tests are mocked/synthetic (zero live API calls).
- `npm run build` (`node scripts/build-prod.mjs`): **PASS**
  - `dist/index.html` 1.47 kB │ gzip: 0.62 kB
  - `dist/assets/index-BfGOHOoa.css` 40.80 kB │ gzip: 7.52 kB
  - `dist/assets/index-DoVbIj-f.js` 475.52 kB │ gzip: 127.85 kB
  - `[build-check] index-DoVbIj-f.js: jsxDEV=0, /app/applet=0`
  - `[build-check] PASSED: 0 jsxDEV, 0 /app/applet.`
- `lint_applet` / `compile_applet`: both **PASS**.

### Bundle secret & artifact scan (`dist/assets/index-DoVbIj-f.js`)
- `RAIL_PROVIDER_API_KEY`: `1` (literal setup-hint documentation string in `railClient.ts`, NOT a secret value)
- `RAILRADAR_API_KEY`: `0`
- `GOOGLE_MAPS_API_KEY` (non-`VITE_`): `0`
- `DEMO_MAP_ID`: `0`
- `developers.google.com/maps/ai/ai-studio`: `0`
- `jsxDEV`: `0`
- `/app/applet`: `0`
- `rr_*` key pattern: `0`
- `AIza*` key pattern: `0`

### Express production server smoke test (`server.ts` on ephemeral port)
- `GET /` → `200 text/html; charset=UTF-8`
- `GET /api/geo/reverse` (no params) → `400 application/json; charset=utf-8` (`"Both lat and lng query parameters are required."`)
- `GET /api/does-not-exist` → `404 application/json; charset=utf-8` (`"API endpoint not found."`)
- `POST /api/rail/status` → `405 application/json; charset=utf-8` (`"Method not allowed"`)
- `GET /robots.txt` → `404 text/plain; charset=utf-8` (`Not found`)
- `GET /sitemap.xml` → `404 text/plain; charset=utf-8` (`Not found`)
- `GET /api/rail/status` (no env secrets in shell) → `200 application/json; charset=utf-8` (`state: "not_connected"`)
- `GET /api/rail/search?origin=TCR&dest=ERS&date=2027-01-15` (no env secrets in shell) → `503 application/json; charset=utf-8` (`state: "not_connected"`)
- Security headers confirmed on every response: `x-powered-by` absent, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(), microphone=()`.

## Unresolved / Deferred Items
1. **Live Vite dev server restart required (`localhost:3000`):** Probing `http://localhost:3000` showed the pre-edit Vite dev server process is still loaded in memory (HMR/file watching is disabled in AI Studio and no server-restart tool is exposed in this session), so it served the old middleware responses (`200` `zero_results` at `0,0` for `/api/geo/reverse`, `200` SPA HTML for `/robots.txt`, `/sitemap.xml`, and `/api/does-not-exist`) while reporting `RailRadar` connected on `/api/rail/status`. Restarting the preview server activates the updated `vite.config.ts` + `src/server/apiRouter.ts`.
2. **Live `TCR → ERS` verification & Refresh UI click:** Because the ephemeral Express smoke test ran in a shell without platform-injected RailRadar secrets and the running preview server had not reloaded `vite.config.ts`, live `TCR → ERS` results and the updated Refresh toast were verified via mocked unit tests (`phase3.test.ts`, `railRadar.test.ts`) rather than against the restarted preview server. Confirm in the preview once restarted.
3. **Out of scope (deferred to later phases):** Full ReclaimCity refactor & new bus mode (Prompt 5A), accommodation discovery, maps replacement, full UX/accessibility/SEO/legal pages (`/robots.txt`, `/sitemap.xml`, OG image, canonical URL), dependency major upgrades & lockfile regeneration (`bun.lock` / `package-lock.json`, Prompt 7), and database/auth.
4. **In-memory rate limiting:** Effective per container instance only; horizontal scaling or Cloud Run scale-to-zero resets counters.
