# RoamLedger — Phase 1 Evidence-Based Audit

**Audit date:** 2027-01-01 (container UTC: `Sat, 02 Jan 2027 04:11:56 GMT`)
**Mode:** Read-only audit. No production code, dependency, lockfile, secret, or configuration file was modified. Only this file (`docs/audit-phase1.md`) was created.
**Secrets policy:** No `.env` file was read, `printenv` was not executed, and no secret values are printed or copied anywhere in this report.

---

## 1. Executive Summary

RoamLedger is a React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Express travel-search and official-provider-handoff app with client-side `localStorage` persistence and no database or auth layer. Its core non-booking honesty posture is strong: mock checkout, card/UPI fields, and fake PNRs are gone; all 16 `target="_blank"` anchors include `rel="noopener noreferrer"`; and no server API secret values appear in the built bundle.

However, the audit verified **22 bugs/gaps** across P0–P3 (3 P0/P1 critical-high operational & security-cost issues, 12 P1/P2 functional, honesty, API, and accessibility issues, and 7 P2/P3 polish/SEO/tooling issues). The most urgent findings are:

1. **P0 — Unauthenticated, uncached, un-rate-limited metered APIs & Null Island bug (`BUG-01`, `BUG-02`):** `/api/geo/reverse`, `/api/rail/stations`, and `/api/rail/search` have zero rate limiting; omitting `lat`/`lng` on `/api/geo/reverse` in Vite dev middleware coerces `Number(null) → 0` and queries live Google Geocoding for `(0, 0)` (verified live). `/api/geo/reverse` also falls back to browser key `VITE_GOOGLE_MAPS_API_KEY`.
2. **P1 — Production build ships React dev runtime & container paths (`BUG-03`):** Because `NODE_ENV=development` in this environment, `vite build` emitted `jsxDEV` (**956 occurrences**) and `/app/applet` paths (**26 occurrences**) into `dist/assets/index-DTvDQZno.js` (**742.00 kB**).
3. **P1 — Live RailRadar contradicts legacy `providerClient` status (`BUG-04`):** Live `GET /api/rail/status` returns `connected` (`RailRadar`), yet `checkAuthorizedProviders()` hardcodes all 7 adapters (including IRCTC) to `'Provider unavailable'` and toasts `"Checked provider connections—no live APIs connected yet"`.
4. **P1 — Mutually exclusive RailRadar vs ReclaimCity routing & misleading bus metadata (`BUG-05`, `BUG-06`):** Enabling `RAIL_PROVIDER_KIND=reclaimcity` replaces Indian Railways search entirely inside the `train` tab, keeps rail-only Quota/Train-type controls, sets `isNationwide: true` for single-city feeds (`mtc`), sets `trainType: 'Passenger / MEMU'` for city buses, maps `"Check on operator site"` to third-party ReclaimCity URLs instead of official MTC/BMTC portals, and allows any caller to pass arbitrary `?system=` values bypassing `RECLAIMCITY_SYSTEM`.
5. **P1 — Missing HTTP security headers, unknown `/api/*` SPA HTML fallback, and duplicated server/dev API code (`BUG-07`, `BUG-08`, `BUG-09`):** Express and Vite middleware duplicate every `/api/*` handler; unknown `/api/*`, `/robots.txt`, and `/sitemap.xml` all return `200 OK text/html`; and no security headers are sent.

---

## 2. Baseline Verification Results

### 2.1 Master Prompt Claims vs. Actual Workspace

| Claim in Audit Brief | Actual Workspace Evidence | Status |
|---|---|---|
| Git baseline `main` at `8aed8d9` (Jan 2 2027) | `git status -sb && git log -n 8` exited `128`: `fatal: not a git repository (or any of the parent directories): .git` | **Unverified** (no `.git` inside container; cannot verify commit or GitHub pull state) |
| 51 tests / 19 suites via `npx tsx --test "src/utils/*.test.ts"` | **64 tests / 23 suites / 64 pass / 0 fail** (`src/utils/reclaimCity.test.ts` adds 13 tests / 4 suites, all mocked/synthetic) | **Drifted (ahead of README & brief)** |
| `npm run lint` (`tsc --noEmit`) | Exit `0`, zero TypeScript errors | **Pass** |
| `npm run build` (`vite build`) | Exit `0` in `728ms` (1698 modules), **2 warnings** + dev-mode JSX emitted (see `BUG-03`, `BUG-19`) | **Pass with warnings** |
| RailRadar live via `/api/rail/*` | Live `GET http://127.0.0.1:3000/api/rail/status` returned `200 OK` JSON with `"state":"connected","providerName":"RailRadar","providerKind":"railradar","supportsFareAvailability":false,"supportsConnections":false` | **Confirmed live** |
| Buses/stays/rides/food have no live inventory | `buildBusHandoffs`, `buildStayHandoffs`, `buildLocalRideHandoffs`, `buildFoodHandoffs` return handoff links only; `reclaimCityAdapter.ts` is implemented locally on disk but inactive because active env selects RailRadar | **Confirmed (ReclaimCity code already staged locally)** |
| No database or auth; `localStorage` only | Confirmed; `useLocalStorage.ts` stores trips, manual refs, reports, and theme locally | **Confirmed** |
| README has literal `"??"` emoji artifacts | `README.md` contains valid UTF-8 emojis (`🧭`, `🟡`, `✅`, `⛔`, etc.) — **no `"??"` found**. However, `README.md` is stale vs workspace (still says 51 tests / 19 suites and omits `reclaimCityAdapter.ts` / `reclaimCity.test.ts`). | **Refuted `"??"` artifact; stale content confirmed** |
| `npm ci` lockfile caveat / `esbuild` conflict | `package.json` declares `esbuild: "^0.25.0"` (locked `0.25.12`); `vite@8.4.6` requires `peerDependencies.esbuild: "^0.27.0 || ^0.28.0"`; `tsx@4.23.18` requires `esbuild: "~0.28.0"`. Both `package-lock.json` and `bun.lock` exist at root. | **Confirmed peer conflict (`npm ci` itself not run to preserve read-only rule — unverified runtime behavior)** |
| Unused dependencies | `@google/genai` (`^2.4.0`, installed `2.32.0`) and `autoprefixer` (`^10.4.21`, installed `10.7.1`) have zero imports/references across `src/`, `server.ts`, `vite.config.ts`, `index.html`. | **Confirmed** |
| Legacy `providerClient`/`checkAuthorizedProviders` stale toast | Confirmed at `src/services/providerClient.ts:76-91` and `src/App.tsx:216-231` | **Confirmed** |
| Duplicate API logic in `server.ts` & `vite.config.ts` | Confirmed across `server.ts:18-83` and `vite.config.ts:35-120` | **Confirmed** |
| Unknown `/api/*` falls through to SPA HTML | Verified live: `GET /api/does-not-exist` returned `200 OK text/html` | **Confirmed** |
| Missing SEO / legal / attribution pages | Verified live: `/robots.txt` and `/sitemap.xml` return `200 OK text/html`; no Privacy/Terms/About/Attribution routes or footer exist | **Confirmed** |

### 2.2 Exact Command Outputs

- **`npm run lint` (`tsc --noEmit`):** PASS (exit `0`, 0 errors).
- **`npx tsx --test "src/utils/*.test.ts"`:** PASS (exit `0`) — `64 tests`, `23 suites`, `64 pass`, `0 fail`, `0 cancelled`, `0 skipped`, `0 todo`, `duration_ms 1546.918899`.
  - Test declaration counts (`describe`/`it`/`test` lines): `budget.test.ts` (9), `freshness.test.ts` (11), `location.test.ts` (13), `providers.test.ts` (9), `railRadar.test.ts` (14), `railSearch.test.ts` (14), `reclaimCity.test.ts` (17).
- **`npm run build` (`vite build`):** PASS (exit `0`, `728ms`, 1698 modules).
  - Assets: `dist/index.html 1.38 kB | gzip 0.60 kB`, `dist/assets/index-kMxEVtRa.css 40.28 kB | gzip 7.45 kB`, `dist/assets/index-DTvDQZno.js 742.00 kB | gzip 195.97 kB`.
  - Warning 1: `vite.config.ts:23:40` — `__dirname` unsupported by `configLoader: 'native'` (use `import.meta.dirname`).
  - Warning 2: Chunk size > 500 kB (`742.00 kB`).
  - Bundle inspection: `NODE_ENV` is `development`; `dist/assets/index-DTvDQZno.js` contains `jsxDEV` **956 times** and `/app/applet` **26 times**.
- **Secret scan of `dist/assets/`:** `RAIL_PROVIDER_API_KEY` appears **1 time** as plain instructional text inside `src/services/railClient.ts:37` (`setupHint`). Zero occurrences of `RAILRADAR_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAPS_API_KEY`, `api.railradar.in`, `Authorization`, or `AIza`.
- **`npm ls --depth=0`:** Exit `0` (all 19 declared deps/devDeps installed). `package.json` still has `"name": "react-example"`, `"version": "0.0.0"`.
- **Live HTTP probes on `http://127.0.0.1:3000`:**
  - `GET /` → `200 OK text/html` — only `Vary`, `Content-Type`, `Cache-Control`, `Etag`, `Date`, `Connection`, `Keep-Alive`, `Content-Length`. **No security headers.**
  - `GET /api/rail/status` → `200 OK application/json` (`state: "connected"`, `providerName: "RailRadar"`).
  - `GET /api/rail/stations?q=a` → `200 OK application/json` (validates min 2 chars cleanly).
  - `GET /api/geo/reverse` (no params) → `200 OK application/json`, returned `state: "zero_results", lat: 0, lng: 0` (live Geocoding call triggered for Null Island `(0,0)`!).
  - `GET /api/geo/reverse?lat=999&lng=999` → `200 OK application/json` (should be `400 Bad Request`).
  - `GET /api/does-not-exist` → `200 OK text/html` (SPA HTML fallback).
  - `GET /robots.txt` → `200 OK text/html` (SPA HTML fallback).
  - `GET /sitemap.xml` → `200 OK text/html` (SPA HTML fallback).

---

## 3. View, Component & Route Audit Matrix

| Area / Route | Files | Status & Key Observations |
|---|---|---|
| **App Shell & Theme** | `src/App.tsx`, `src/main.tsx`, `src/index.css` | Light/dark themes work; `prefers-reduced-motion` honored. Bugs: global `console.error` monkey-patch falsely triggers quota banner (`BUG-10`), React state updater calls `setActivePlanId` inside `setRawPlans` (`BUG-15`), `Date.now()`-only IDs (`BUG-16`), internal AI Studio developer link shown to end users (`BUG-10`), view switches don't move focus. |
| **Header & BottomNav** | `src/components/Header.tsx`, `src/components/BottomNav.tsx` | Clean responsive layout. `Header.tsx:51` active nav lacks `aria-current="page"` (`BUG-14`). `BottomNav.tsx:19` highlights `"Bookings"` when on `transport`, `stays`, `rides`, or `food` (`BUG-14`). Header button heights `min-h-[30px]`–`[36px]` below 44px touch target (`BUG-13`). |
| **Trip Plan & Saved Plans** | `src/components/TripPlanView.tsx`, `TripSetupPanel.tsx`, `EmptyPlanCard.tsx` | Blank optional budget default honored. `TripSetupPanel.tsx:390,398` rename/delete buttons are `w-7 h-7` (28×28px), `autoFocus` on inline rename (`:335`), station/bus inputs lack visible `<label>` (`:563-614`), `text-[10px]` micro-copy (`:444,449,463,468`). `getDefaultDates()` uses UTC ISO slicing (`src/data/tripData.ts:56`) → wrong day 00:00–05:30 IST (`BUG-17`). |
| **Budget** | `src/components/BudgetBreakdownCard.tsx`, `src/utils/budget.ts` | Clear separation of estimates vs blank optional budget; progress bar width inline style is standard for dynamic percentages. |
| **Bus & Train (`TransportView` + `NationwideRailSearch`)** | `src/components/TransportView.tsx`, `NationwideRailSearch.tsx`, `src/utils/railSearch.ts` | RailRadar timetable integration works cleanly with no fabricated fares/seats. **Multiple verified bugs:** mutually exclusive ReclaimCity switch takes over the `IRCTC Trains` tab (`BUG-05`), `StatusBadge` shows `"Available"` solely from config flag (`BUG-11`), `filters.classCode` and `filters.onlyOperatingOnDate` exist in state/logic but have no UI controls (`BUG-12`), duplicate `Check on operator site` + `ReclaimCity` source links (`NationwideRailSearch.tsx:1022-1067`), `onBlur` `setTimeout` not cleaned up on unmount (`:505,562`), `StatusBadge` and quota/train-type controls remain in ReclaimCity mode (`BUG-05`). |
| **Stays** | `src/components/StaysView.tsx`, `LiveOfferCard.tsx`, `ProviderHandoffCard.tsx` | Honest handoff-only posture (`Google Hotels`, `Google Maps`). `LiveOfferCard` safely gates live details via `canDisplayLiveDetails`. `sanitizeExternalUrl` permits `tel:`/`mailto:` for general web `sourceUrl`/`bookingUrl` (`BUG-18`). Back button is `w-9 h-9` (36×36px). |
| **Local Rides** | `src/components/RidesView.tsx`, `src/utils/providers.ts:183-252` | Honest Uber/Rapido handoffs + Google Maps route reference links. Bug: pickup text uses `plan.destHub` (train station code like `ERS`) and ignores `plan.destLocation` coordinates and `plan.destBusStop` (`BUG-17`). |
| **Food** | `src/components/FoodView.tsx`, `src/utils/providers.ts:254-304` | Honest Google Maps search links only. Bug: `foodPreferences: 'non_veg'` maps to `''` (same as `'any'`), and `places.slice(0, 3)` silently drops extra stops (`BUG-17`). |
| **Booking Tracker** | `src/components/BookingsView.tsx` | Shows self-recorded refs, local reports, and adapter statuses. Bug: displays hardcoded legacy `adapterStatuses` marking IRCTC as `'Provider unavailable'` even when RailRadar is live (`BUG-04`). Edit/delete icon buttons are `w-7 h-7` (28×28px) (`BUG-13`). |
| **Modals** | `ManualReferenceModal.tsx`, `ReportIssueModal.tsx`, `MapLocationPickerModal.tsx` | All 3 modals lack `Escape` key closing, focus trapping, focus restoration, and backdrop click-to-close (`BUG-13`). Close buttons are `w-8 h-8` (32×32px). `ManualReferenceModal.tsx:113` uses `autoFocus`. `MapLocationPickerModal.tsx:340` hardcodes `mapId="DEMO_MAP_ID"` (`BUG-10`). |
| **Map Picker / Geocode / Autocomplete** | `MapsProvider.tsx`, `EndpointPickerField.tsx`, `NearbyTransitPanel.tsx`, `PlaceAutocomplete.tsx` | On-demand permission & explicit confirmation UX is good. Bugs: `PlaceAutocomplete` lacks `aria-activedescendant` and puts `role="option"`/`aria-selected` on `<li>` wrapping `<button>` (`BUG-13`); `MapLocationPickerModal` Places dropdown lacks arrow-key navigation; `NearbyTransitPanel.tsx:142` error lacks `role="alert"`; `EndpointPickerField.tsx:247` uses `text-[10px]`. |
| **`GET /api/geo/reverse`** | `server.ts:18-23`, `vite.config.ts:35-50`, `src/server/geoAdapter.ts` | Null Island `(0,0)` call when params omitted in Vite middleware, HTTP `200` on invalid coords, no cache, no rate limit, browser-key fallback (`BUG-01`, `BUG-02`). |
| **`GET /api/rail/status`** | `server.ts:25-27`, `vite.config.ts:68-71`, `src/server/railAdapter.ts` | Safe, no secrets returned. Live returns RailRadar connected. Duplicated in `vite.config.ts`. |
| **`GET /api/rail/stations`** | `server.ts:29-34`, `vite.config.ts:72-78`, `railRadarAdapter.ts`, `reclaimCityAdapter.ts` | Strict SSRF origin locks. Missing rate limit; allows arbitrary `?system=` in ReclaimCity mode (`BUG-01`, `BUG-06`). |
| **`GET /api/rail/search`** | `server.ts:39-79`, `vite.config.ts:79-118`, `railRadarAdapter.ts`, `reclaimCityAdapter.ts` | Strict SSRF origin locks, timetable cache keyed by `origin:dest:date` (or ReclaimCity equivalent). Missing rate limit, returns HTTP `200` on validation errors, allows arbitrary `?system=` in ReclaimCity mode (`BUG-01`, `BUG-06`). |
| **Fallback / Static** | `server.ts:85-88` | Serves `dist/index.html` with `200 OK` for unknown `/api/*`, `/robots.txt`, and `/sitemap.xml` (`BUG-08`). |

---

## 4. Audit Dimensions Summary

- **Functionality / Broken Flows:** Core planning, RailRadar search, handoffs, tracker, and budget flows compile and pass unit tests; broken seams are legacy provider refresh (`BUG-04`), ReclaimCity hijacking the train tab (`BUG-05`), unwired rail filter controls (`BUG-12`), `non_veg` / pickup / UTC date bugs (`BUG-17`), and silent `localStorage` failures (`BUG-15`).
- **Honesty of Data Labels & Provider States:** Strong overall (no fake PNRs, checkout, fares, or seat counts). Gaps: legacy `providerClient` contradicting live RailRadar (`BUG-04`), `StatusBadge` `"Available"` tied to config boolean instead of fresh offer (`BUG-11`), ReclaimCity `isNationwide: true` and third-party URLs labeled `"operator site"` (`BUG-06`), overstated `metadata.json` (`BUG-20`).
- **Security & Privacy:** No hardcoded secrets, no secrets in `dist/`, no `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`window.open`, all 16 `target="_blank"` anchors have `rel="noopener noreferrer"`, RailRadar & ReclaimCity SSRF-locked to exact HTTPS origins. Gaps: zero rate limiting (`BUG-01`), Null Island/browser-key fallback in geocoding (`BUG-02`), zero security headers (`BUG-07`), arbitrary `?system=` cache-churn in ReclaimCity (`BUG-06`), `tel:`/`mailto:` allowed for web links (`BUG-18`), dev paths `/app/applet` leaked into prod JS (`BUG-03`), `localStorage` holds coordinates/PNRs in plaintext on device with no "Clear all device data" button (`RISK-02`).
- **Accessibility / Keyboard / Contrast / Touch:** Dark/light tokens and `prefers-reduced-motion` are good. Gaps: modals missing `Escape`/focus trap/focus return (`BUG-13`), 28–36px touch targets (`BUG-13`), missing `aria-current` / confusing mobile active tab (`BUG-14`), `PlaceAutocomplete` & `MapLocationPickerModal` combobox keyboard/ARIA gaps (`BUG-13`), missing visible `<label>` on `TripSetupPanel` inputs, `text-[10px]` micro-copy. Full automated WCAG contrast scan in a browser was **not executed** in this read-only turn (`unverified`).
- **Responsive / Mobile Behavior:** Responsive Tailwind breakpoints (`max-w-md lg:max-w-6xl`, `sm:grid-cols-2`, etc.) look sound in code; live 375px visual overflow check was **not executed** to stay strictly read-only without creating `.playwright-cli` artifacts (`unverified`). Mobile `BottomNav` lacks direct category navigation (`BUG-14`).
- **Performance / Duplicate Requests / Leaks:** Prod JS is **742 kB** largely due to `NODE_ENV=development` emitting `jsxDEV` (`BUG-03`). Un-cleared `setTimeout` in `NationwideRailSearch.tsx:505,562` (`BUG-19`). No caching on `/api/geo/reverse` (`BUG-02`). Station/timetable caches in RailRadar/ReclaimCity are bounded (250 entries) but in-memory per container.
- **SEO / Discoverability:** `index.html` lacks `<link rel="canonical">`, `<link rel="icon">`, `og:url`, `og:image`, Twitter card tags, `theme-color`, and JSON-LD; `/robots.txt` and `/sitemap.xml` return SPA HTML (`BUG-08`, `BUG-21`).
- **Legal / Attribution / Trust:** No Privacy Policy (critical given browser geolocation + `localStorage` PNR notes), Terms, About/Contact, or third-party data attribution page (RailRadar, ReclaimCity, Google Maps). `App.tsx:416-431` shows an internal AI Studio link (`BUG-10`). `README.md:7` links to `https://roamledger.ai.studio` (**unverified** live URL).
- **Test Coverage Gaps:** 64 passing unit tests cover pure utils and mocked adapters (`budget`, `freshness`, `location`, `providers`, `railRadar`, `railSearch`, `reclaimCity`). **Zero** tests for: React components/accessibility, Express/Vite HTTP routes, `geoAdapter.ts`, `tripData.ts` (`getDefaultDates`, formatting, `parsePlacesList`), `useLocalStorage.ts`, `providerClient.ts`, `railClient.ts`, or end-to-end browser flows.

---

## 5. Verified Bugs

### `BUG-01` — P0: Zero server-side rate limiting on metered/external API routes
- **Problem:** `/api/geo/reverse`, `/api/rail/stations`, and `/api/rail/search` accept unlimited unauthenticated requests.
- **Evidence:** `server.ts:18-79` and `vite.config.ts:35-120` contain no rate-limiter or concurrency guard. RailRadar Free plan is capped at 500 req/month and 30 req/min; Google Geocoding is billed per call.
- **Root cause:** Routes were wired as minimal passthrough handlers with caching only for RailRadar/ReclaimCity, not per-client throttling or `/api/geo/reverse` caching.
- **Recommended fix:** Add lightweight in-memory sliding-window/token-bucket rate limiting (per IP, plus tighter cap on `/api/geo/reverse` and `/api/rail/search`) returning `429 Too Many Requests` with `Retry-After`.
- **Files affected:** `server.ts`, `vite.config.ts` (after extracting shared API router per `BUG-09`).
- **How to verify:** Unit-test limiter and burst `curl` requests past threshold expecting HTTP `429` without hitting upstream.

### `BUG-02` — P0: `/api/geo/reverse` queries `(0,0)` when params omitted, falls back to browser key, lacks cache, returns HTTP `200` on invalid input
- **Problem:** Missing `lat`/`lng` in Vite dev middleware calls Google Geocoding for `(0, 0)` Null Island; server falls back to `VITE_GOOGLE_MAPS_API_KEY`; no cache; invalid coords return `200 OK`.
- **Evidence:**
  - Live probe: `GET http://127.0.0.1:3000/api/geo/reverse` → `200 OK`, `{"state":"zero_results",...,"lat":0,"lng":0,...}`.
  - Live probe: `GET http://127.0.0.1:3000/api/geo/reverse?lat=999&lng=999` → `200 OK`, `{"state":"error",...}`.
  - `vite.config.ts:38-46` uses `Number(urlObj.searchParams.get('lat'))` (`Number(null) === 0`) and checks `VITE_GOOGLE_MAPS_API_KEY`.
  - `src/server/geoAdapter.ts:39-41,84` falls back to `env.VITE_GOOGLE_MAPS_API_KEY` and performs uncached `fetch`.
- **Root cause:** Missing null/empty check before `Number(...)`, shared key fallback convenience, and uniform `res.json` with default 200 status.
- **Recommended fix:** Require non-empty numeric `lat`/`lng` query params (return HTTP `400` if missing/invalid), use server-only `GOOGLE_MAPS_API_KEY` (never `VITE_*`), add rounded-coord LRU/TTL cache (`lat.toFixed(4),lng.toFixed(4)`), and return proper `400`/`429`/`503` HTTP status codes (updating `geoClient.ts` to read error JSON on non-2xx).
- **Files affected:** `server.ts`, `vite.config.ts`, `src/server/geoAdapter.ts`, `src/services/geoClient.ts`, `.env.example`.
- **How to verify:** Add `geoAdapter` unit tests; `curl /api/geo/reverse` expecting `400` without upstream call; verify repeated coords hit cache.

### `BUG-03` — P1: Production build emits React development JSX (`jsxDEV`) and leaks container paths
- **Problem:** `dist/assets/index-DTvDQZno.js` is built in dev mode (`742.00 kB`), inflating bundle size and exposing `/app/applet/...` paths.
- **Evidence:** Shell `NODE_ENV` is `development`; `dist/assets/index-DTvDQZno.js` contains `jsxDEV` **956 times** and `/app/applet` **26 times**. `npm run build` warns about chunk >500 kB.
- **Root cause:** `package.json` build script runs `vite build` without forcing `NODE_ENV=production` (or Vite mode override).
- **Recommended fix:** Ensure production builds run with `NODE_ENV=production` (and verify Cloud Run Dockerfile/build step), plus consider lazy-loading `MapLocationPickerModal` / `NationwideRailSearch` (`@vis.gl/react-google-maps`).
- **Files affected:** `package.json`, `vite.config.ts` (and optional `React.lazy` in `EndpointPickerField.tsx` / `TransportView.tsx`).
- **How to verify:** Run `NODE_ENV=production npm run build` and assert `jsxDEV` count is `0`, `/app/applet` count is `0`, and bundle drops below ~500 kB.

### `BUG-04` — P1: Legacy `providerClient` reports all providers unavailable even when RailRadar is live
- **Problem:** Pressing Refresh/Check claims no live APIs are connected, and Booking Tracker lists `"IRCTC"` as `"Provider unavailable"` while `/api/rail/status` is actively `"connected"` (`RailRadar`).
- **Evidence:** `src/services/providerClient.ts:76-91` hardcodes all 7 adapters to `not_connected` / `Provider unavailable` and never fetches `/api/rail/status`. `src/App.tsx:225` always toasts `'Checked provider connections—no live APIs connected yet'`. `src/components/BookingsView.tsx:205-217` renders those stale statuses. Live probe confirmed `GET /api/rail/status` returns `state: "connected", providerName: "RailRadar"`.
- **Root cause:** RailRadar/ReclaimCity were added behind `/api/rail/*` without updating `providerClient.ts` / `App.tsx`.
- **Recommended fix:** Have `checkAuthorizedProviders` call `/api/rail/status` (and distinguish timetable-only connected providers from fare/booking APIs), update toast copy dynamically, and surface the live RailRadar/ReclaimCity status honestly in `BookingsView.tsx` (while keeping IRCTC booking/fares clearly labeled `Not connected` / `Not checked`).
- **Files affected:** `src/services/providerClient.ts`, `src/App.tsx`, `src/components/BookingsView.tsx`.
- **How to verify:** Check Refresh toast and Bookings Tracker when `/api/rail/status` is connected vs `not_connected` (mocked + live).

### `BUG-05` — P1: ReclaimCity and RailRadar are mutually exclusive behind `/api/rail/*` and leak rail-only UI into bus mode
- **Problem:** Enabling `RAIL_PROVIDER_KIND=reclaimcity` disables Indian Railways search completely and renders bus search inside the `IRCTC Trains` tab alongside rail-only controls (`Quota: GN/TQ/LD/SS/PT/HP`, `Train type: Vande Bharat/Rajdhani/...`).
- **Evidence:** `src/server/railAdapter.ts:87-92,159-189,247-283,342-411`; `src/components/TransportView.tsx:115-122`; `src/components/NationwideRailSearch.tsx:652-668,845-864`.
- **Root cause:** ReclaimCity was bolted onto `/api/rail/*` behind a single provider switch instead of its own `/api/transit/*` or `/api/bus/*` endpoint.
- **Recommended fix:** Move ReclaimCity to dedicated `/api/transit/*` routes (Prompt 5A) and render a dedicated bus search section under `gov_bus`/`all` tabs, keeping `/api/rail/*` strictly for Indian Railways.
- **Files affected:** `server.ts`, `vite.config.ts`, `src/server/railAdapter.ts`, `src/server/reclaimCityAdapter.ts`, `src/components/TransportView.tsx`, `src/components/NationwideRailSearch.tsx`.
- **How to verify:** Both RailRadar and ReclaimCity report status independently; `IRCTC Trains` shows trains only; bus tab shows ReclaimCity without rail quotas or train types.

### `BUG-06` — P1: ReclaimCity coverage/label honesty gaps & unrestricted `?system=` cache-churn
- **Problem:**
  1. `buildReclaimCityCoverage` hardcodes `isNationwide: true` even for single-city feeds like `mtc` Chennai.
  2. `OPERATOR_SITE_BY_SYSTEM` maps `mtc` to `https://mtc.reclaimchennai.city/` and `bmtc` to `https://maps.reclaim.city/bmtc/` while the UI labels them `"Check on operator site"`.
  3. `server.ts:31,58` and `vite.config.ts:74,94` forward arbitrary client `?system=` values into ReclaimCity upstream URLs and caches (250-entry cap → trivial cache eviction churn).
  4. `reclaimCityAdapter.ts:384,395,498,509` sets `trainType: 'Passenger / MEMU'` for buses and `operatesOnDate: isLive === true` (conflating GPS feed presence with scheduled operation).
- **Evidence:** `src/server/reclaimCityAdapter.ts:35-42,191,384,395,498,509,955`, `server.ts:31,58`, `vite.config.ts:74,94`.
- **Root cause:** Reused `RailDirectTrainResult` schema and trusted query `system` param without an allowlist or official operator portal URLs.
- **Recommended fix:** Set `isNationwide: false` with network-scoped message, replace third-party links with official agency sites (or label ReclaimCity map honestly as `"View route map on ReclaimCity"`), restrict `?system=` to an explicit allowlist, and decouple bus result types from train types/flags.
- **Files affected:** `src/server/reclaimCityAdapter.ts`, `server.ts`, `vite.config.ts`, `src/utils/reclaimCity.test.ts`.
- **How to verify:** Unit-test `isNationwide: false`, allowlist rejection of unknown `?system=`, and link labels; verify cache keys only accept allowed systems.

### `BUG-07` — P1: Missing HTTP security headers & Express `X-Powered-By`
- **Problem:** Responses omit `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (in prod HTTPS), and CSP; Express exposes `X-Powered-By` by default.
- **Evidence:** Live `curl -sS -D - http://127.0.0.1:3000/` returned only `Vary`, `Content-Type`, `Cache-Control`, `Etag`, `Date`, `Connection`, `Keep-Alive`, `Content-Length`. `server.ts` has no `app.disable('x-powered-by')` or security-header middleware.
- **Root cause:** Minimal Express setup without hardening middleware.
- **Recommended fix:** Call `app.disable('x-powered-by')` and add a lightweight security-headers middleware (carefully keeping AI Studio iframe embedding compatible — avoid `X-Frame-Options: DENY` unless framed domain allowlisted).
- **Files affected:** `server.ts`.
- **How to verify:** `curl -I` on built Express server and confirm headers present and preview iframe still loads cleanly.

### `BUG-08` — P1: Unknown `/api/*`, `/robots.txt`, and `/sitemap.xml` return `200 OK text/html`
- **Problem:** Any typoed or unsupported API route returns the SPA HTML page with status `200`, breaking API clients and confusing error handling. `/robots.txt` and `/sitemap.xml` also serve HTML instead of valid plain text/XML.
- **Evidence:** Live probes: `GET /api/does-not-exist`, `GET /robots.txt`, and `GET /sitemap.xml` all returned `200 OK text/html`. `server.ts:86-88` catches all unmatched routes with `res.sendFile(index.html)`; `vite.config.ts:51,119` calls `next()` for unmatched `/api/*`.
- **Root cause:** Missing `/api` 404 JSON catch-all before the SPA fallback, and missing `public/robots.txt` / `public/sitemap.xml`.
- **Recommended fix:** Add `app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }))` before static/SPA fallback (and mirror in shared dev middleware), plus add real `public/robots.txt` and `public/sitemap.xml`.
- **Files affected:** `server.ts`, `vite.config.ts`, `public/robots.txt`, `public/sitemap.xml`.
- **How to verify:** `curl -i` `/api/does-not-exist` → `404 application/json`; `/robots.txt` → `200 text/plain`; `/sitemap.xml` → `200 application/xml`.

### `BUG-09` — P1: Duplicate API route handlers in `server.ts` and `vite.config.ts`
- **Problem:** `/api/geo/reverse`, `/api/rail/status`, `/api/rail/stations`, and `/api/rail/search` are implemented twice with slight drift (e.g., `Number(null) === 0` in Vite vs `Number(undefined) === NaN` in Express; `env` merging differs).
- **Evidence:** `server.ts:18-83` vs `vite.config.ts:35-120`.
- **Root cause:** Dev middleware was copy-pasted from Express routes to work under Vite dev server.
- **Recommended fix:** Extract a single framework-agnostic API handler/router module under `src/server/` and mount it from both `server.ts` and `vite.config.ts`.
- **Files affected:** New `src/server/apiRouter.ts`, `server.ts`, `vite.config.ts`.
- **How to verify:** Both dev server and built `node server.ts` share identical status codes, validation, headers, and rate limits.

### `BUG-10` — P2: False `"Google Maps Platform quota reached"` banner, `console.error` monkey-patch, `DEMO_MAP_ID`, and internal developer link
- **Problem:**
  1. `src/main.tsx:9-15` monkey-patches `console.error` globally and triggers `gmp-quota-exceeded` on **any** message containing `QuotaExceededError` (including `localStorage` quota errors!).
  2. `gm_authFailure` (`src/main.tsx:5-7`) fires on API-key/referrer/billing errors, not just quota exhaustion.
  3. `src/App.tsx:416-431` displays an internal AI Studio developer URL (`developers.google.com/maps/ai/ai-studio?...`) to end users.
  4. `src/components/MapLocationPickerModal.tsx:340` hardcodes `mapId="DEMO_MAP_ID"`.
- **Evidence:** `src/main.tsx:5-15`, `src/App.tsx:416-431`, `src/components/MapLocationPickerModal.tsx:340`.
- **Root cause:** Template boilerplate for Maps quota handling left in production app code.
- **Recommended fix:** Remove the `console.error` monkey-patch, detect Maps errors strictly via structured Maps error/status handling, show user-friendly fallback copy without AI Studio dev links, and move `mapId` to optional `VITE_GOOGLE_MAPS_MAP_ID` env config (falling back gracefully when unset).
- **Files affected:** `src/main.tsx`, `src/App.tsx`, `src/components/MapLocationPickerModal.tsx`, `.env.example`.
- **How to verify:** Triggering a `localStorage` `QuotaExceededError` no longer displays the Maps banner; end users see plain fallback copy.

### `BUG-11` — P2: `NationwideRailSearch` can show `StatusBadge "Available"` purely from a config boolean
- **Problem:** When `statusInfo.supportsFareAvailability` is `true`, the top header and search-result summary badges render `"Available"` even before/without fresh seat-availability confirmation for the selected train/date/class.
- **Evidence:** `src/components/NationwideRailSearch.tsx:379-380,735-736`.
- **Root cause:** Conflated provider capability (`supportsFareAvailability`) with live result availability (`Available`).
- **Recommended fix:** Show `"Connected (Live Fares)"` / `"Not checked"` at the provider/summary level; reserve `"Available"` strictly for individual fresh train/class results confirmed by the provider.
- **Files affected:** `src/components/NationwideRailSearch.tsx`.
- **How to verify:** Mock `statusInfo.supportsFareAvailability: true` with unchecked results and confirm summary badge does not read `"Available"`.

### `BUG-12` — P2: Unwired rail search filter controls (`classCode` and `onlyOperatingOnDate`) & duplicate links
- **Problem:**
  1. `filterAndPaginateTrains` supports `filters.classCode` and `filters.onlyOperatingOnDate` (`src/utils/railSearch.ts:368,378`), and `NationwideRailSearch.tsx:82,85` initializes both, but renders **no UI controls** to change them (nor does changing the search form's class selector filter results).
  2. In ReclaimCity mode, each card renders both `"Check on operator site"` (`:1023-1032`) and `"ReclaimCity"` (`:1058-1067`) pointing to the same URL.
- **Evidence:** `src/components/NationwideRailSearch.tsx:82,85,787-881,1022-1067`, `src/utils/railSearch.ts:368,378`.
- **Root cause:** Filter UI omitted two existing filter fields; source link rendered alongside operator link.
- **Recommended fix:** Add an `"Operates on selected date only"` toggle and wire `classCode` filter when `classes.length > 0`; deduplicate source link when identical to operator handoff URL.
- **Files affected:** `src/components/NationwideRailSearch.tsx`.
- **How to verify:** Toggle operating-day filter on mixed-schedule mock data and confirm non-running trains hide.

### `BUG-13` — P2: Accessibility, modal focus/Escape, combobox ARIA, and touch-target defects
- **Problem:**
  1. All 3 modals (`ManualReferenceModal`, `ReportIssueModal`, `MapLocationPickerModal`) lack `Escape`-to-close, focus trapping, focus return to opener, and backdrop-click close.
  2. Small touch targets (<44px): `TripSetupPanel.tsx:390,398` and `BookingsView.tsx:113,121,186` (`w-7 h-7` = 28px); modal close buttons (`w-8 h-8` = 32px); Back buttons (`w-9 h-9` = 36px); header/setup/refresh buttons (`min-h-[30px]`–`[36px]`).
  3. `PlaceAutocomplete.tsx:114-129,161` lacks `aria-activedescendant` and option `id`s, placing `role="option"`/`aria-selected` on `<li>` wrapping `<button>`.
  4. `MapLocationPickerModal.tsx:162-208` Places dropdown lacks ArrowUp/ArrowDown/Enter keyboard navigation.
  5. `TripSetupPanel.tsx:563-614` station/bus inputs lack visible `<label>` tags; `text-[10px]` micro-copy in `TripSetupPanel.tsx:444,449,463,468` and `EndpointPickerField.tsx:247`.
  6. `NearbyTransitPanel.tsx:142` error `<p>` lacks `role="alert"`.
  7. `autoFocus` on `TripSetupPanel.tsx:335` and `ManualReferenceModal.tsx:113`.
- **Evidence:** Exact file/line refs listed above.
- **Root cause:** Custom dialogs and controls built without a shared accessible Dialog/Combobox primitive.
- **Recommended fix:** Add a shared accessible `<Modal>` wrapper (Escape, backdrop, focus trap, return focus), bump mobile touch targets to ≥40–44px (or padded hit area), complete ARIA combobox attributes + arrow-key nav, add visible labels and `role="alert"`, and raise `text-[10px]` to ≥`text-[11px]`/`text-[12px]`.
- **Files affected:** `ManualReferenceModal.tsx`, `ReportIssueModal.tsx`, `MapLocationPickerModal.tsx`, `PlaceAutocomplete.tsx`, `NearbyTransitPanel.tsx`, `TripSetupPanel.tsx`, `EndpointPickerField.tsx`, `BookingsView.tsx`, `Header.tsx`, `LastCheckedBar.tsx`, and `*View.tsx` back buttons.
- **How to verify:** Manual keyboard-only walkthrough (Tab, Shift+Tab, Arrows, Enter, Escape) + mobile tap-target inspection in Playwright.

### `BUG-14` — P2: Navigation active-state confusion & missing `aria-current="page"`
- **Problem:** `Header.tsx:51` does not set `aria-current="page"` on the active tab (unlike `BottomNav.tsx:31,45`). `BottomNav.tsx:19` marks `"Bookings"` active when viewing `transport`, `stays`, `rides`, or `food`. View switches (`App.tsx:233-236`) do not move focus to the main heading.
- **Evidence:** `src/components/Header.tsx:51`, `src/components/BottomNav.tsx:19`, `src/App.tsx:233-236`.
- **Root cause:** Bottom nav only exposes 3 items and grouped non-plan views under `"Bookings"`.
- **Recommended fix:** Add `aria-current={active ? 'page' : undefined}` in `Header.tsx`, highlight `"Trip Plan"` (or show neutral state) when on sub-views in `BottomNav.tsx`, and move focus to the view `<h1>` (or `<main tabIndex={-1}>`) on navigation.
- **Files affected:** `src/components/Header.tsx`, `src/components/BottomNav.tsx`, `src/App.tsx`.
- **How to verify:** Navigate across all views via keyboard/screen reader and verify `aria-current` and visual highlight match the displayed view.

### `BUG-15` — P2: Silent `localStorage` write failure, incomplete cross-tab sync & React state updater side-effect
- **Problem:**
  1. `useLocalStorage.ts:20-25` silently swallows write errors (users believe trips/refs saved when storage is full or disabled).
  2. `useLocalStorage.ts:32-40` ignores `event.newValue === null` (clearing storage in another tab leaves stale state).
  3. `src/App.tsx:93-99,400-405` calls `setActivePlanId(...)` inside `setRawPlans(prev => ...)` updater callback (anti-pattern; can fire twice in StrictMode or desync).
- **Evidence:** `src/hooks/useLocalStorage.ts:20-25,32-40`, `src/App.tsx:93-99,400-405`.
- **Root cause:** Minimal custom storage hook and inline deletion handler.
- **Recommended fix:** Expose a storage-error callback/flag to toast users when saving fails, reset to `initialValue` on `event.newValue === null`, and compute next `activePlanId` outside the `setRawPlans` updater.
- **Files affected:** `src/hooks/useLocalStorage.ts`, `src/App.tsx`.
- **How to verify:** Unit-test `useLocalStorage` with throwing `setItem` and `newValue: null` storage events; test deleting active plan under React StrictMode.

### `BUG-16` — P3: Weak `Date.now()`-only entity IDs
- **Problem:** Plan, manual reference, and report IDs use `Date.now()` without randomness/UUID, risking collisions within the same millisecond.
- **Evidence:** `src/App.tsx:292,325,377`.
- **Root cause:** Quick ID shorthand.
- **Recommended fix:** Use `crypto.randomUUID()` with a random-suffix fallback.
- **Files affected:** `src/App.tsx`.
- **How to verify:** Create multiple entities synchronously in a test and assert unique IDs.

### `BUG-17` — P2: UTC date shift, `non_veg` dropped, silent stop truncation, and ride pickup mismatch
- **Problem:**
  1. `getDefaultDates()` uses `d.toISOString().slice(0, 10)` (UTC), shifting dates to yesterday between 00:00 and 05:30 IST (`src/data/tripData.ts:56`).
  2. `buildFoodHandoffs` maps `'non_veg'` to `''` (identical to `'any'`) and silently truncates `places.slice(0, 3)` (`src/utils/providers.ts:257-265,287`).
  3. `buildLocalRideHandoffs` uses `plan.destHub` (train code like `ERS`) as pickup text and ignores `plan.destLocation` coordinates / `plan.destBusStop` (`src/utils/providers.ts:185`).
- **Evidence:** `src/data/tripData.ts:56`, `src/utils/providers.ts:185,257-265,287`.
- **Root cause:** Helper shortcuts not tested against IST midnight, `non_veg`, >3 stops, or pinned locations.
- **Recommended fix:** Format local/IST calendar date parts (`YYYY-MM-DD`); map `non_veg` explicitly (e.g. `'non-vegetarian '`); display a note when >3 stops are truncated (or show all with collapse); prefer `destBusStop` / `destLocation.label` cleanly in ride pickup text.
- **Files affected:** `src/data/tripData.ts`, `src/utils/providers.ts`, `src/utils/providers.test.ts`, new `src/utils/tripData.test.ts`.
- **How to verify:** Add unit tests covering IST 01:00 UTC conversion, `non_veg` URL query, >3 food stops notice, and ride pickup precedence.

### `BUG-18` — P3: `sanitizeExternalUrl` allows `tel:`/`mailto:` for general web URLs
- **Problem:** `sanitizeExternalUrl` accepts `tel:` and `mailto:` in addition to `https:`/`http:`, and is used for external API `sourceUrl`/`bookingUrl` web links (`LiveOfferCard.tsx:20-21`, `NationwideRailSearch.tsx:941,1169`).
- **Evidence:** `src/utils/providers.ts:9,15-27`.
- **Root cause:** Single helper shared between phone links and web anchors.
- **Recommended fix:** Default `sanitizeExternalUrl` to `https:`/`http:` only (or split `sanitizeWebUrl` vs `sanitizeTelUrl`).
- **Files affected:** `src/utils/providers.ts`, `src/components/LiveOfferCard.tsx`, `src/utils/providers.test.ts`.
- **How to verify:** Unit-test `sanitizeExternalUrl('tel:+91123') === null` and `sanitizeTelUrl('tel:+91123') !== null`.

### `BUG-19` — P3: Build/config hygiene (`__dirname` warning, unused deps, `esbuild` peer conflict, stale `README`/`.env.example`, un-cleared timers)
- **Problem:**
  1. `vite.config.ts:23:40` uses `__dirname` (warns under Vite 8 native config loader).
  2. Unused packages in `package.json`: `@google/genai` and `autoprefixer`; `name` is still `"react-example"`.
  3. `package.json` `esbuild: "^0.25.0"` conflicts with `vite@8.4.6` peer (`^0.27.0 || ^0.28.0`) and `tsx@4.23.18` (`~0.28.0`); both `package-lock.json` and `bun.lock` exist.
  4. `.env.example` omits `VITE_GOOGLE_MAPS_API_KEY` and `GOOGLE_MAPS_API_KEY`.
  5. `README.md` still states 51 tests / 19 suites and omits `reclaimCityAdapter.ts` / `reclaimCity.test.ts`.
  6. `NationwideRailSearch.tsx:505,562` uses un-cleared `window.setTimeout(..., 150)` on blur.
- **Evidence:** `vite build` output; `package.json:2,15,31,33`; lockfile check in §2.1; `.env.example`; `README.md`; `NationwideRailSearch.tsx:505,562`.
- **Root cause:** Iterative feature additions without cleanup sweep.
- **Recommended fix:** Switch `__dirname` → `import.meta.dirname`; remove unused deps after confirming no runtime requirement; align `esbuild` to `^0.28.0` and standardize on one lockfile; document Maps keys in `.env.example`; update `README.md`; store/clear blur timers on unmount.
- **Files affected:** `vite.config.ts`, `package.json`, lockfile, `.env.example`, `README.md`, `src/components/NationwideRailSearch.tsx`.
- **How to verify:** Clean `npm ls`, `npm run lint`, `npm run build` (0 warnings), and `grep` confirms no dangling refs.

### `BUG-20` — P2: Overstated/stale `metadata.json` description & unused Gemini capability declaration
- **Problem:** `metadata.json` claims the app handles `"checking live room availability and direct-call lodges, booking local Uber and Rapido rides, and finding affordable, filling meals"`, contradicting the real non-booking handoff posture. It also declares `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` while `@google/genai` is unused.
- **Evidence:** `metadata.json:3,5` (plus zero imports of `@google/genai`).
- **Root cause:** Initial template metadata was never updated after removing mock bookings.
- **Recommended fix:** Update `metadata.json` description to match live search + official provider handoffs (confirm whether `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` should be kept per AI Studio rules before removing).
- **Files affected:** `metadata.json`.
- **How to verify:** Compare `metadata.json` wording against actual app capabilities.

### `BUG-21` — P3: `index.html` missing canonical, favicon, Twitter card, `og:url`, `og:image`, `theme-color`, and JSON-LD
- **Problem:** Although `public/favicon.ico` exists, `index.html` lacks `<link rel="icon">`, `<link rel="canonical">`, `og:url`, `og:image`, `twitter:*` tags, `theme-color`, and structured data.
- **Evidence:** `index.html:1-21` and `public/favicon.ico` listing.
- **Root cause:** Minimal Vite HTML template.
- **Recommended fix:** Add favicon link, `theme-color`, canonical/OpenGraph/Twitter tags (once canonical production domain is confirmed), and JSON-LD `WebApplication` schema.
- **Files affected:** `index.html`, `public/` (OG image).
- **How to verify:** Inspect rendered `<head>` and validate tags.

### `BUG-22` — P3: Non-semantic HTTP `200` on validation errors in `/api/rail/search`
- **Problem:** Invalid station codes / dates return HTTP `200` JSON instead of `400`, and upstream failures return `200` instead of `502`/`503`/`429`.
- **Evidence:** `server.ts:78` always calls `res.json(data)`; `railClient.ts:93` throws away error JSON on any `!res.ok`.
- **Root cause:** Client helper treats non-2xx as network failure and discards message body.
- **Recommended fix:** Return appropriate HTTP status codes from API router and parse structured JSON bodies on error statuses in `railClient.ts` / `geoClient.ts`.
- **Files affected:** `server.ts`, `src/services/railClient.ts`, `src/services/geoClient.ts`.
- **How to verify:** `curl -i` bad `/api/rail/search` → `400 application/json` and client still displays the clear validation message.

---

## 6. Risks to Investigate

- **`RISK-01` (unverified — container lacks `.git`):** Workspace git commit `8aed8d9` and GitHub sync/pull state cannot be verified inside this container. Confirm via GitHub panel before making edits.
- **`RISK-02` (Privacy / shared devices):** `localStorage` stores user-entered coordinates (`originLocation`, `destLocation`), trip plans, and self-recorded PNRs/references in plaintext with no `"Clear all local data"` / `"Export data"` control and no Privacy Policy explaining device storage or third-party requests to RailRadar/ReclaimCity/Google Maps.
- **`RISK-03` (unverified — Cloud Run cold start & `npm ci`):** `npm ci` was not executed (read-only rule), and Cloud Run deployment config / `NODE_ENV` behavior in production is **unverified**. Confirm whether the `esbuild` conflict breaks `npm ci` and confirm `NODE_ENV=production` is set during Cloud Run Docker build.
- **`RISK-04` (unverified — live visual / WCAG contrast / 375px overflow):** Playwright was not executed in this turn to avoid writing `.playwright-cli` files (strict single-file read-only rule). Run visual, contrast, and 375px overflow checks in Prompt 8.
- **`RISK-05` (External link health — unverified):** `README.md:7` points to `https://roamledger.ai.studio`, and provider URLs (`irctc.co.in`, `ksrtc.in`, `redbus.in`, `m.uber.com`, `rapido.bike`, `mtc.reclaimchennai.city`) were not live-probed for redirects/bot blocks.
- **`RISK-06` (Google Maps key restrictions — unverified):** Confirm in Google Cloud Console that browser `VITE_GOOGLE_MAPS_API_KEY` has HTTP referrer + API restrictions and server `GOOGLE_MAPS_API_KEY` is separate and IP/API restricted (do not inspect secret values in repo).
- **`RISK-07` (ReclaimCity live quota & payload drift):** `reclaimCityAdapter.ts` handles both live `{ places }` / `{ timetable }` and `{ success, data }` envelope formats, increasing complexity (1,270 lines). Confirm active production feeds match parsed shapes and trim unused helpers (`fetchReclaimCityRoute`, `fetchReclaimCityBuses`, `fetchReclaimCityAlerts`) or wire them intentionally.
- **`RISK-08` (RailRadar Free-plan exhaustion):** Even with 6h/10m caching, uncached unique station searches and route/date queries across users will burn the 500 req/month cap quickly without persistent cache + rate limits + monitoring.
- **`RISK-09` (In-memory cache volatility):** `stationCache` / `timetableCache` live in process memory (`MAX_CACHE_ENTRIES = 250`), resetting on every Cloud Run scale-to-zero cold start.
- **`RISK-10` (Missing `design/` cleanup decision):** `design/` contains 5 static HTML mockup files (221 KB) from initial prototyping; confirm whether to keep as archive or remove from repo.

---

## 7. Not an Issue (Refuted Suspects / Confirmed Good)

- **README literal `"??"` emoji artifacts:** Refuted — `README.md` renders valid UTF-8 emojis cleanly. (Its content *is* stale vs workspace; tracked in `BUG-19`.)
- **Mock checkout / card / CVV / UPI / fake PNR / fake Booking Confirmed states:** None present in the current codebase; Booking Tracker explicitly displays `"Not booked"` and `"Reference added by you · Not provider-verified"`.
- **Hardcoded secrets or API key leaks in client bundle:** Refuted — zero secret values in source or `dist/`; the single `RAIL_PROVIDER_API_KEY` hit in `dist/assets/index-DTvDQZno.js` is instructional setup-hint text from `src/services/railClient.ts:37`.
- **XSS / unsafe DOM sinks:** Refuted — zero occurrences of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, `new Function`, `window.open`, `window.alert`, or `window.confirm`.
- **Missing `rel="noopener noreferrer"` on `target="_blank"`:** Refuted — AST/regex check confirmed **all 16** `target="_blank"` anchors across `src/` include `rel="noopener noreferrer"`.
- **SSRF in RailRadar / ReclaimCity adapters:** Refuted — both enforce strict exact HTTPS origin locks (`https://api.railradar.in`, `https://api.reclaim.city`), and generic `validateUpstreamBaseUrl` blocks non-HTTPS and private/loopback hostnames.
- **Default ₹6,500 budget / prefilled demo origin-destination:** Removed; new trips start blank/optional.
- **Background location tracking:** Refuted — `requestCurrentLocationOnce` requests permission only when user clicks `"Use my current location"`.
- **Basic Tailwind v4 & reduced-motion support:** `src/index.css` cleanly configures Tailwind v4, dark variant, and `prefers-reduced-motion`.

---

## 8. Prioritized Backlog (Mapped to Phases)

| Phase | Priority | Item | Type | Linked IDs |
|---|---|---|---|---|
| **Prompt 3 — Critical Repairs** | P0 | Extract shared `src/server/apiRouter.ts`; mount in `server.ts` & `vite.config.ts`; return JSON `404` for unknown `/api/*` | Quick Win | `BUG-08`, `BUG-09` |
| **Prompt 3 — Critical Repairs** | P0 | Add server-side rate limiting across `/api/geo/reverse`, `/api/rail/stations`, `/api/rail/search` | Quick Win | `BUG-01` |
| **Prompt 3 — Critical Repairs** | P0 | Fix `/api/geo/reverse` Null Island `(0,0)`, stop falling back to `VITE_GOOGLE_MAPS_API_KEY`, add caching, return proper HTTP `400`/`429`/`503` | Quick Win | `BUG-02`, `BUG-22` |
| **Prompt 3 — Critical Repairs** | P1 | Fix `NODE_ENV=production` build output so `jsxDEV` and `/app/applet` are stripped from `dist/` | Quick Win | `BUG-03` |
| **Prompt 3 — Critical Repairs** | P1 | Update `providerClient.ts` / `App.tsx` / `BookingsView.tsx` to query live `/api/rail/status` (stop claiming no live APIs when RailRadar is connected) | Quick Win | `BUG-04` |
| **Prompt 3 — Critical Repairs** | P1 | Add Express `disable('x-powered-by')` + iframe-safe security headers | Quick Win | `BUG-07` |
| **Prompt 3 — Critical Repairs** | P2 | Fix `useLocalStorage` silent failure / cross-tab `null`, React updater side-effect, `crypto.randomUUID()`, UTC date shift, `non_veg` food term, ride pickup precedence, `sanitizeWebUrl` split | Quick Win | `BUG-15`, `BUG-16`, `BUG-17`, `BUG-18` |
| **Prompt 3 — Critical Repairs** | P2 | Remove `console.error` monkey-patch & AI Studio developer link; clean up Maps quota error detection | Quick Win | `BUG-10` |
| **Prompt 4A — Stays Discovery** | P2 | Define authorized stay provider strategy (or keep honest Google Hotels/Maps handoffs with verified-source badges and room/date prefill notice) | **Decision Needed** | `StaysView` |
| **Prompt 4B — Owner Submissions (Gated)** | P2 | Decide whether to add Firestore/Auth + moderation for owner-submitted lodges (currently zero backend DB/auth) | **Decision Needed** | Architecture |
| **Prompt 5A — Reclaim.city Buses** | P1 | Split ReclaimCity onto `/api/transit/*` so RailRadar trains and ReclaimCity buses coexist; hide rail-only controls; set `isNationwide: false`; allowlist `?system=`; fix operator URLs/labels; decouple bus result type | **Decision Needed** (which default transit networks to expose + official URLs) | `BUG-05`, `BUG-06` |
| **Prompt 5B — Maps / Geocoding** | P2 | Replace `DEMO_MAP_ID` with env config, lazy-load Maps modal, add arrow-key support to `PlacesSearchInput`, document Maps keys in `.env.example`, verify key restrictions in Cloud Console | Quick Win + **Decision Needed** (Map ID & billing cap) | `BUG-10`, `BUG-13`, `RISK-06` |
| **Prompt 6 — UX, SEO, Legal & Trust** | P2 | Shared accessible `<Modal>` (Escape, focus trap, return focus, backdrop close); bump touch targets ≥44px; complete `PlaceAutocomplete` ARIA; add `aria-current="page"`, visible labels, `role="alert"`, focus reset on nav; wire `classCode` + `onlyOperatingOnDate` filters; fix `"Available"` config badge | Quick Win | `BUG-11`, `BUG-12`, `BUG-13`, `BUG-14` |
| **Prompt 6 — UX, SEO, Legal & Trust** | P3 | Add Privacy Policy, Terms, About/Contact, RailRadar/ReclaimCity/Maps attribution, `"Clear all device data"` button; update `metadata.json` (`MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` decision), `index.html` SEO tags, `public/robots.txt`, `public/sitemap.xml`, `README.md` | **Decision Needed** (canonical domain, legal contact email, Gemini capability) | `BUG-19`, `BUG-20`, `BUG-21`, `RISK-02`, `RISK-05` |
| **Prompt 7 — Optimization & Tooling** | P3 | Remove unused `@google/genai` & `autoprefixer`, align `esbuild` with Vite 8 / `tsx`, pick single lockfile, switch `__dirname` → `import.meta.dirname`, clear blur timers, code-split Maps/Rail views, decide on `design/` archive & persistent cache | Quick Win + **Decision Needed** (npm vs bun lockfile, keep/remove `design/`) | `BUG-03`, `BUG-19`, `RISK-03`, `RISK-09`, `RISK-10` |
| **Prompt 8 — Verification** | P2 | Add tests for `geoAdapter`, `tripData`, `useLocalStorage`, `providerClient`, `railClient`, API HTTP router, and core components; run live `npm ci` check, Playwright 375px/dark-mode/contrast/keyboard pass, and verify git commit sync | Quick Win | `RISK-01`, `RISK-03`, `RISK-04` |

---

## 9. Recommended Execution Order

1. Verify GitHub sync / `8aed8d9` baseline (`RISK-01`) and confirm lockfile preference (npm vs bun).
2. Execute **Prompt 3** first (shared API router + 404 JSON + rate limiting + `/api/geo/reverse` fixes + `NODE_ENV=production` build + live `providerClient` status + security headers + `localStorage`/UTC/ride/food quick wins).
3. Execute **Prompt 5A** (decouple ReclaimCity from `/api/rail/*` to `/api/transit/*` so live trains and buses work side-by-side cleanly).
4. Execute **Prompt 5B** & **Prompt 6** (Maps hygiene, accessible modals/touch targets, wired rail filters, legal/attribution/SEO, `metadata.json`/`README.md` sync).
5. Execute **Prompt 7** (deps/lockfile cleanup, bundle split) and **Prompt 8** (expanded tests + Playwright visual/accessibility/375px verification + `npm ci` check).
6. Scope **Prompt 4A / 4B** only after product decisions on stay data sources and whether to introduce backend persistence/auth.
