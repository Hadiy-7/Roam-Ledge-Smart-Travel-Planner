# Phase 9 Notes — Pagewise App, Simplified Trip Creation & Honest Stay/Rail UX

## Summary of Changes

1. **Path-based pagewise routing (no new dependencies)**
   - Added `src/utils/routing.ts` with a single canonical manifest of 10 routes: `/`, `/transport`, `/stays`, `/rides`, `/food`, `/bookings`, `/about`, `/privacy`, `/terms`, `/sources`, plus `not_found` (`noindex: true`).
   - Replaced `activeView` state and `TrustInfoModal` with History API navigation (`pushState` / `popstate`) in `src/App.tsx`, updating `document.title`, meta description, canonical URL, OpenGraph/Twitter tags, and `meta[name="robots"]` (`noindex` only on 404).
   - Replaced `TrustInfoModal` with full pages `src/components/TrustPage.tsx` and `src/components/NotFoundPage.tsx`.
   - Converted navigation and internal view links to real `<a href>` elements across `Header`, `BottomNav`, `Footer`, `TripPlanView`, `TransportView`, `StaysView`, `RidesView`, `FoodView`, `BookingsView`, `TrustPage`, and `NotFoundPage`, with `aria-current="page"` only on active matching routes.
   - Updated `public/sitemap.xml` to list all 10 canonical routes under `https://roamledger.ai.studio`.
   - Updated `server.ts` so known canonical routes serve HTTP `200 text/html`, unknown extensionless page paths serve HTTP `404 text/html`, `/api/*` stays JSON, and missing static assets return HTTP `404 text/plain`.

2. **Simplified trip creation & legacy compatibility**
   - Removed the 4 station/bus-stop inputs and nearby transit pickers from both `EmptyPlanCard.tsx` and `TripSetupPanel.tsx`, and removed legacy hub/bus-stop labels from closed summaries, `TransportView`, `freshness.ts`, and provider handoffs.
   - Marked `originHub`, `destHub`, `originBusStop`, and `destBusStop` optional and `@deprecated` in `src/types/travel.ts`; legacy saved plans still load and swap cleanly in memory without destructive `localStorage` rewrites.

3. **Zero rooms & same-day trip honesty**
   - Added `src/utils/tripDates.ts` (`isSameDayTrip`, `parseRoomsInput`, `formatRoomsLabel`, `formatStaySummaryLabel`, `applyTripDateChange`).
   - Both trip forms allow `0` rooms (`min={0}`, `max={10}`), never coercing explicit `0` back to `1`.
   - Same-day trips (`departureDate === returnDate`) hide Check-in/Check-out/Guests/Rooms inputs, clear stay dates, set `rooms: 0`, and remember whether the user explicitly had `0` rooms before entering same-day mode.
   - `computeStayNights` returns `0` for empty, invalid, equal, or reversed dates. `computeBudgetSummary` treats `sameDay || nights === 0 || rooms === 0` as no-stay (`₹0`, `· No stay`, excluded from `missingCategories`, ignoring stay quotes and quoted stay taxes). `buildStayHandoffs` returns `[]` in those states, and `TripPlanView` / `StaysView` render honest explanations.

4. **Auto-resolved train stations**
   - Added `src/utils/railEndpoint.ts` (`normalizeRailPlaceText`, `doesStationDifferFromTripPlace`, `resolveRailEndpoint`).
   - Rewrote `src/components/NationwideRailSearch.tsx` to derive endpoints from `activePlan.origin` / `activePlan.dest`, auto-lookup via `/api/rail/stations` when connected, auto-select **only** when a single candidate matches normalized code or name exactly, require explicit click on ambiguous/partial matches, keep a secondary `"Change station"` name search (no raw station-code inputs), flag when a selected station differs from the trip endpoint, and keep **Search Trains** disabled until both stations resolve to distinct valid codes. Timetable-only honesty (`Not checked`, `Not booked`, IRCTC handoff) is preserved.

5. **Review findings & README fixes**
   - Removed the internal owner/legal review note from the public Terms page (`src/components/TrustPage.tsx`).
   - Updated obsolete `"exact station code"` fallback copy in `NearbyTransitPanel.tsx`, `MapLocationPickerModal.tsx`, `TrustPage.tsx`, `App.tsx`, `railClient.ts`, `location.ts`, `railAdapter.ts`, and `railRadarAdapter.ts`. (Server-side API validation for `/api/rail/search?originCode=...` still validates station codes as required by the endpoint contract.)
   - Updated `README.md`: fixed the Transit badge (`Reclaim.city (keyless; live where reported)`), rewrote the garbled Phase 4A/4B/5B status sentence, replaced dialog wording with real pages, updated route/trip/rail descriptions, component map, test count, and bundle size, and preserved valid UTF-8 emojis (`0` U+FFFD characters).

## Known Limitations & Environment Notes

- **Vite dev vs Express production 404:** Vite's dev server falls back unknown extensionless paths to HTTP `200` HTML. Production Express (`server.ts`) returns HTTP `404` HTML for unknown extensionless paths and HTTP `200` HTML for the 10 canonical routes.
- **Static HTML head SEO:** Express serves the same built `dist/index.html` head for every route (no SSR or prerendering). Non-JS crawlers and link unfurlers see the root metadata, while browser sessions update `title`, description, canonical, OpenGraph/Twitter tags, and `meta[name="robots"]` (`noindex` on 404) client-side.

## Owner / Legal Review Items (Internal — Not Shown in Public UI)

- Replace placeholder publisher/operator identity, contact email, jurisdiction, and effective date before any public commercial launch.
- Confirm final Terms of Use and Privacy Policy wording with legal counsel if user accounts, payments, or server-side trip persistence are introduced later.
- Confirm ongoing compliance with RailRadar, Reclaim.city, and optional Google Maps Platform terms of service and attribution requirements before public distribution.

## Verification Results

### 1. Static checks, mocked unit tests & production build
- `npm run lint` (`tsc --noEmit`): passed (`0` errors).
- `npx tsx --test "src/utils/*.test.ts"`: **109 tests / 34 suites, 109 passed, 0 failed** (all mocked/synthetic, zero live API calls). Added `routing.test.ts`, `railEndpoint.test.ts`, and `tripDates.test.ts`; updated `budget.test.ts`, `location.test.ts`, and `providers.test.ts`.
- `npm run build` (`scripts/build-prod.mjs`): passed in `542 ms`, **15 JS chunks**, **0 warnings**, `0 jsxDEV`, `0 /app/applet`. Initial JS: `381.06 kB` raw / `108.65 kB` gzip.
- `package.json`: unchanged dependencies (`9` runtime, `8` devDependencies; no router/state/UI packages added).
- `README.md`: UTF-8 check confirmed `0` U+FFFD replacement characters and intact emojis.

### 2. Local Express production smoke test (`NODE_ENV=production PORT=43123`)
- All 10 canonical routes (`/`, `/transport`, `/stays`, `/rides`, `/food`, `/bookings`, `/about`, `/privacy`, `/terms`, `/sources`): HTTP `200 text/html`.
- `/no-such-page`: HTTP `404 text/html`.
- `/api/no-such-endpoint`: HTTP `404 application/json`.
- `/api/rail/status`: HTTP `200`, `state=not_connected` (no RailRadar key present in this shell).
- `/api/transit/status`: HTTP `200`, `state=connected` (keyless Reclaim.city).
- `/robots.txt`: HTTP `200 text/plain`.
- `/sitemap.xml`: HTTP `200`, `10` `<url>` entries.
- `/missing.js`: HTTP `404 text/plain`.

### 3. Headless Chromium (`playwright-cli`) checks against production Express
- Desktop `1280×800`:
  - Empty trip form (`EmptyPlanCard`): zero station/bus-stop inputs, `rooms` has `min="0"`; toggling same-day dates hides Check-in/out/Guests/Rooms and shows `"Same-day trip — no stay needed"`; returning to multi-day restores stay fields.
  - Creating a multi-day trip (`Kochi` → `Thrissur`) with `0` rooms showed `0 rooms`, `· No stay` (`₹0`), and excluded `Stay` from `Missing prices`.
  - In-panel `New Plan` form (`TripSetupPanel`): `0` station/bus-stop inputs, `rooms` has `min="0"`.
  - `/transport`: URL updated with `aria-current="page"`, read-only `"From trip: Kochi → Thrissur"` context shown, zero station-code inputs, Search Trains disabled while disconnected.
  - Back/Forward history navigation returned cleanly to `/`.
  - `/stays` after reload: persisted `0 rooms` and rendered no-stay explanation.
  - `/terms`: full page (`h1: "Terms of Use"`), `hasDialog: false`, `hasInternalNote: false`, `headerCurrent: 0`, `footerCurrent: "/terms"`.
  - `/no-such-page`: rendered 404 heading (`"We couldn't find that page"`), `meta[name="robots"][content="noindex"]`, `headerCurrent: 0`.
- Mobile `375×812`: `scrollWidth: 375`, `clientWidth: 375` (`overflowRoot: false`).
- Console: `0` JS errors / `0` warnings (only the expected browser `404` resource entry when visiting `/no-such-page`).

### 4. Unverified live provider checks
- **Live RailRadar station auto-resolution and train search:** not verified live in this shell because no RailRadar API key is configured here (`/api/rail/status` reported `not_connected`). Covered by mocked tests in `src/utils/railEndpoint.test.ts` and `src/utils/railSearch.test.ts` / `railRadar.test.ts`.
- **Live Google Maps picker / reverse geocoding:** not exercised live in this verification pass (no Maps key required/tested here).
