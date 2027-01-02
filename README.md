<div align="center">

# 🧭 RoamLedger

**Smart Travel Planner — search wide, book direct.**

[![Live](https://img.shields.io/badge/live-roamledger.ai.studio-0F766E)](https://roamledger.ai.studio)
![Live trains](https://img.shields.io/badge/live%20trains-RailRadar%20timetable-0F766E)
![Transit](https://img.shields.io/badge/transit-Reclaim.city%20%28keyless%3B%20live%20where%20reported%29-0F766E)
![Mode](https://img.shields.io/badge/booking-official%20provider%20handoff-0B3B38)
![Stack](https://img.shields.io/badge/React%20%2B%20Vite%20%2B%20TypeScript%20%2B%20Express-3178C6)
![Tests](https://img.shields.io/badge/tests-109%20passing-brightgreen)

An India-focused travel planner that helps you plan a trip, estimate the budget, and continue on the provider's official website to check real availability and pay.

**RoamLedger is not a travel agency.** No ticket sales, no payments, no fake confirmations.

</div>

---

## 🟡 Honest status

| | |
| --- | --- |
| ✅ **Works today** | Path-based multi-page planner (current location / map pin / search), dates (including same-day day trips), travellers, rooms (`0`–`10`), class & comfort, optional budget, food preferences, light/dark theme, saved on this device |
| ✅ **Live train timetables (RailRadar)** | `/api/rail/status` returns `connected` with `providerName: RailRadar`; `/api/rail/stations` and `/api/rail/search` return real station lookups and date-specific direct trains. RailRadar is an independent third-party data provider — **not IRCTC or Indian Railways** |
| ✅ **Handoff only** | Every "Check on…" / "Book on…" opens an official provider page (IRCTC for trains); status stays **Not booked** |
| ⛔ **Seat availability, fares & PNR are not connected** | RailRadar's Free plan does not include availability, fare or PNR endpoints. Coach classes stay empty, availability/fare show **Not checked**, and you verify class and fare on IRCTC — nothing is fabricated |
| ✅ **City & state bus transit (Reclaim.city)** | Keyless `/api/transit/*` routes load the dynamic network catalog, boardable stops (excluding landmarks), stop departures (live predictions separated from weekday timetables), timetable journey planner (A→B), and live bus positions (only for networks reporting `liveBuses`). Independent open-data aggregator — **no fares, seats, occupancy, or booking** |
| ⛔ **Stays, rides, food, intercity bus inventory** | Official search/handoff links only (including KSRTC and redBus cards) — no live inventory connected |

> **About the tests:** the 109 tests (34 suites) in `src/utils/*.test.ts` use synthetic timetables and mocked RailRadar/Reclaim.city/Geocoding responses defined inside the test files. They prove the routing, station auto-resolution, same-day/0-room date math, matching, filtering, freshness, budget, provider-link, shared API router, rate-limit, bundle-guard, rail/transit separation, local-data export/clear, cache eviction/deduplication/backoff, and mapping/error-handling logic — they do not call live APIs.

## ✨ Features

- **Trip planner** — origin & destination with text search, "Use my current location" (permission requested only on tap), or "Choose on map" with reverse geocoding; depart & return dates and times (same-day trips hide check-in/out and set stay cost to ₹0); adults, children, seniors; preferred class; comfort level; hotel check-in/out, guests, rooms (`0`–`10` supported); places to visit; total budget left blank by default as optional. No station-code or bus-stop inputs clutter the trip form.
- **Pagewise routes** — real path-based URLs via the History API (`/`, `/transport`, `/stays`, `/rides`, `/food`, `/bookings`, `/about`, `/privacy`, `/terms`, `/sources`) with real `<a href>` navigation, `aria-current="page"`, Back/Forward support, and a dedicated 404 page (`noindex`, HTTP `404` on Express).
- **Nationwide rail search** — live RailRadar timetables via `/api/rail/*` when a server-side RailRadar key is configured: train stations are auto-resolved from the trip's origin and destination only when a single candidate matches exactly by name or code (ambiguous or partial matches require explicit selection; no station is silently substituted). Includes date-specific direct trains, run-day checks against the train-origin date, overnight/multi-day day offsets, halt counts, filters, pagination, a RailRadar source link, and a secondary "Change station" name search.
- **City & state bus transit (Reclaim.city)** — separate keyless `/api/transit/*` feature (never shares `/api/rail/*` or rail controls): pick a network from the dynamically cached catalog, search boardable stops (non-boardable landmarks excluded), view stop departures (live predictions strictly separated from weekday timetables, with provider stop warnings preserved verbatim), plan A→B timetable journeys, and refresh live bus positions manually for supported networks (`>120s` stale threshold). Always credits the network + `reclaim.city` and labels links `"View map on Reclaim.city"`.
- **Timetable-only honesty** — on RailRadar's Free plan there are no coach classes, seat availability or fares. Trains with unknown classes stay visible under any class filter, cards read **Availability & fare: Not checked · verify class and fare on IRCTC**, and booking remains an official IRCTC handoff.
- **Three separate truths** — *scheduled*, *running status*, and *seat availability* are never blurred. Unknown fields say **Not checked**.
- **Explicit states** — `Available`, `Sold out`, `Not checked`, `Stale`, `Provider unavailable`, `Not connected`.
- **Budget breakdown** — itemized estimates separating **Live Provider Quotes** from **User Estimates**: travel, rooms × nights, local rides, meals × days × travellers, attractions, taxes/fees, and an optional contingency buffer.
- **Freshness by design** — every search is fingerprinted by trip inputs; changing route, dates, passengers, rooms, or stops invalidates previous checks. Offers go **Stale** after their expiry. Results show source and checked-at time.
- **Reports & references** — "Report incorrect result" is built in; any booking reference you add is labelled **"Reference added by you (Not provider-verified)"**.
- **Theme** — light/dark, responsive layout, trips saved locally on this device.

## 🔗 Where the handoffs go

| Category | Opens |
| --- | --- |
| 🚆 Trains | IRCTC search (shows which details to re-enter) — RailRadar is only the timetable source |
| 🚌 KSRTC buses | KSRTC official site |
| 🚌 Private buses | redBus |
| 🏨 Stays | Google Hotels / Google Maps search for the entered destination & dates |
| 🛺 Local rides | Uber, Rapido, and Google Maps directions per selected place |
| 🍛 Food | Google Maps place search based on food preference (no Instagram / social feeds) |

RoamLedger never claims these pages are pre-filled or payment-only; each card lists what the provider must re-check.

## 🏗️ How it's built

```
React 19 + Vite + TypeScript + Tailwind CSS v4   (src/)
        │
        ├── /api/rail/status · /api/rail/stations · /api/rail/search
        │        └─▶ src/server/apiRouter.ts → src/server/railAdapter.ts
        │                         ├─▶ src/server/railRadarAdapter.ts → https://api.railradar.in (RailRadar, timetable only)
        │                         └─▶ generic authorized rail provider (when configured; api.reclaim.city is rejected)
        │                         (credentials stay server-side; RailRadar key is pinned to its HTTPS origin)
        ├── /api/transit/status · /systems · /stops · /departures · /plan · /buses
        │        └─▶ src/server/apiRouter.ts → src/server/reclaimCityAdapter.ts → https://api.reclaim.city (keyless, cached, catalog-validated)
        ├── /api/geo/reverse ─▶ src/server/apiRouter.ts → src/server/geoAdapter.ts (server-only Google Geocoding, 24h LRU cache)
        └── "Check on…" buttons ─▶ official provider websites (IRCTC for trains, KSRTC/redBus for intercity buses)
```

- **Dev & Production API parity:** both `vite.config.ts` and `server.ts` (Express) mount the same `src/server/apiRouter.ts` handler with strict query validation, per-instance in-memory rate limits (`429` + `Retry-After`), JSON `404`/`405`/`500` responses, and real `404` for missing `/robots.txt` / `/sitemap.xml`.
- **Production build guard:** `npm run build` runs `scripts/build-prod.mjs`, forcing `NODE_ENV=production` and failing if `dist/assets/*.js` contains any `jsxDEV` or `/app/applet` occurrences.
- **Security & HTTP caching:** provider keys and `GOOGLE_MAPS_API_KEY` live only in server env (no `VITE_*` fallback for server calls); `x-powered-by` is disabled; conservative iframe-compatible headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, conditional HTTPS `HSTS`) are set on Express responses (strict CSP / `X-Frame-Options: DENY` are omitted so the AI Studio preview iframe continues to work); external URLs (`http:`/`https:`) and contact URLs (`tel:`/`mailto:`) are sanitized separately. Express serves hashed `/assets/*` with `public, max-age=31536000, immutable`, HTML/`robots.txt`/`sitemap.xml` with `no-cache`, and `/api/*` with `no-store`.
- **Map & lazy loading:** secondary views, modals, `TrustPage`, `NotFoundPage`, `MapLocationPickerModal`, `NearbyTransitPanel`, and `@vis.gl/react-google-maps` (`MapsApiShell`) are lazy-loaded so the map SDK never enters the initial bundle (`381.06 kB` raw / `108.65 kB` gzip) and never loads until the user opens the map. Without a Maps key, manual search stays fully usable.

## 🚀 Run locally

```bash
npm ci                           # reproducible install from package-lock.json (npm install also works)
npm run dev                      # http://localhost:3000 (app + API middleware)
npm run lint                     # tsc --noEmit
npx tsx --test "src/utils/*.test.ts"   # 109 tests, 34 suites (mocked/synthetic)
npm run build                    # production bundle in dist/ (guarded by scripts/build-prod.mjs)
npx tsx server.ts                # production server (PORT env, default 3000)
```

- **Package manager:** standardized on `npm` + `package-lock.json` (`bun.lock` removed; `esbuild` aligned to `^0.28.0` for Vite 8 compatibility; unused `@google/genai` and `autoprefixer` removed).
- No provider credentials are required to run — the app starts in its honest **not connected** state. To use live RailRadar locally, add the server-side RailRadar variables below to `.env` (never `VITE_*`).

## 🔐 Environment variables

All optional for local UI work. Leave rail vars unset to stay in "not connected".

```env
# RailRadar — server-side only (never prefix with VITE_)
RAIL_PROVIDER_KIND=railradar
RAILRADAR_API_KEY=              # RailRadar API key (or use RAIL_PROVIDER_API_KEY)
# RAIL_PROVIDER_BASE_URL=       # optional for RailRadar; if set, must be https://api.railradar.in

# Generic authorized rail provider (used only when RailRadar is not configured)
RAIL_PROVIDER_NAME=
RAIL_PROVIDER_BASE_URL=         # https:// public host from provider docs
RAIL_PROVIDER_API_KEY=
RAIL_PROVIDER_API_HOST=         # optional
RAIL_PROVIDER_STATIONS_PATH=/stations
RAIL_PROVIDER_SEARCH_PATH=/trains/between
RAIL_PROVIDER_SUPPORTS_FARES=false
RAIL_PROVIDER_SUPPORTS_CONNECTIONS=false

# Maps (optional — map picker + reverse geocoding)
VITE_GOOGLE_MAPS_API_KEY=       # browser key; restrict by HTTP referrer
VITE_GOOGLE_MAPS_MAP_ID=        # optional Map ID for AdvancedMarker (defaults to standard Marker)
GOOGLE_MAPS_API_KEY=            # server-side only key for /api/geo/reverse
```

RailRadar is selected when `RAIL_PROVIDER_KIND=railradar`, `RAILRADAR_API_KEY` is set, or `RAIL_PROVIDER_BASE_URL` is `https://api.railradar.in`. Reclaim.city (`/api/transit/*`) is completely separate, keyless, and needs no env vars; legacy `RAIL_PROVIDER_KIND=reclaimcity`, `RAIL_PROVIDER_BASE_URL=https://api.reclaim.city`, and `RECLAIMCITY_SYSTEM` env vars can never hijack `/api/rail/*`. While RailRadar is selected, any other base URL is rejected so the key is never sent to another host. On RailRadar's Free plan, seat availability, fare and PNR endpoints are not called.

`.env.example` documents placeholders for `APP_URL`, Maps keys (including optional `VITE_GOOGLE_MAPS_MAP_ID`), and server-only rail variables. Never use `VITE_*` for secrets. Never commit `.env`.

## 📁 Project map

```
server.ts                     Express API + static dist/ server + security headers
vite.config.ts                React/Tailwind plugins + shared dev API middleware
scripts/build-prod.mjs        Deterministic NODE_ENV=production build + dist/ guard
src/
  App.tsx, main.tsx           App shell, History API routing, lazy views/pages/modals, state
  components/                 Trip planner, auto-resolved rail search, bus transit search (NationwideBusSearch), handoff cards, MapsApiShell, Modal, TrustPage, NotFoundPage, Footer, budget card
  services/                   railClient, transitClient, providerClient, geoClient (status caching + AbortSignal)
  server/                     apiRouter, rateLimit, railAdapter, railRadarAdapter, reclaimCityAdapter (keyless /api/transit/*), geoAdapter
  utils/                      routing, tripDates, railEndpoint, railSearch, budget, freshness, providers, location, deviceData (+ *.test.ts)
  data/                       tripData (no seeded plans; legacy budget migration), places
  types/                      rail + transit + travel types
docs/                         audit-phase1, phase3-notes, phase5a-notes, phase5b-notes, phase7-notes, phase9-notes, final-report
design/                       Early static HTML design mockups
```

## 🗺️ Roadmap

| Category | Intended source | Status |
| --- | --- | --- |
| 🚆 Trains | RailRadar timetable API + IRCTC-authorized partner API for availability/fares | Timetable live via RailRadar (independent third party); seat availability, fares & PNR not connected on Free plan — verify on IRCTC |
| 🚌 KSRTC buses | Official KSRTC partner/agent API | Not connected |
| 🚌 Private buses | Authorized bus API (redBus / SeatSeller / Bitla) | Not connected |
| 🏨 Stays | Authorized lodging inventory API | Not connected |
| 🛺 Local rides | Approved Uber Developer API / Rapido partner API | Handoff links only |
| 📍 Places & phones | Verified business-listing API (e.g. Google Places) | Search links only |

A public booking page is not an API. Each integration needs approved provider access before live offers can appear in the app.

## 📌 Non-negotiables

- No fabricated trains, buses, rooms, prices, ratings, phone numbers, ETAs, or seat counts.
- No scraping booking sites or claiming access we don't have.
- No local checkout, card/UPI fields, fake PNRs, or "Booking confirmed" screens.
- No Instagram/viral-food discovery.
- Changing the trip never reuses another trip's offers.
- RailRadar Free is timetable-only: coach classes, seat availability and fares stay **Not checked** until a provider actually supplies them.

## 📄 Data sources, privacy & SEO notes

- **Local-only data & controls:** Trip plans, optional budgets, confirmed map pins, theme preference, self-recorded booking references, and issue reports live solely in this browser's `localStorage`. Use **Export my data** (JSON backup) or **Clear device data** (confirmed removal) in the footer at any time.
- **Trust & attribution pages:** Real routes at `/about`, `/privacy`, `/terms`, and `/sources` cover only the integrations actually in the app (RailRadar, Reclaim.city, optional Google Maps / Google Fonts, and official handoff links).
- **Phase 4A / 4B / 5B status:** `docs/research-phase2.md` is not present in this repository, so Phases 4A, 4B, and 5B were not built or were deferred (Geoapify remains gated), and optional Google Maps (`@vis.gl/react-google-maps`) + server-only `/api/geo/reverse` remain in place with manual fallback (no Leaflet/OSM/Nominatim/Geoapify replacement). See [`docs/phase5b-notes.md`](docs/phase5b-notes.md).
- **Zero-cost / quota notes:** RailRadar Free (~500 req/month, 30/min) and keyless Reclaim.city are protected by bounded in-memory LRU caches, in-flight request deduplication, `429`/`5xx` backoff, and 60 s client status caches (caches and rate limiters are per container instance and reset on scale-to-zero). Google Maps keys are the only optional paid-risk switch — leave unset for zero cost. See [`docs/phase7-notes.md`](docs/phase7-notes.md), [`docs/phase9-notes.md`](docs/phase9-notes.md), and [`docs/final-report.md`](docs/final-report.md).
- **SEO & static HTML note:** `index.html` includes canonical metadata, OpenGraph/Twitter tags, `theme-color`, and a `WebApplication` JSON-LD block (without fake ratings or offers). `public/sitemap.xml` lists all 10 canonical routes under `https://roamledger.ai.studio`. Express serves HTTP `200` for known routes and HTTP `404` HTML for unknown page paths, while sharing the same built `index.html` head (per-route title, description, canonical, OG/Twitter tags, and `noindex` on 404 are updated client-side on navigation).

---

<div align="center">

**Built as a personal project to make trip planning simpler for family — and honest about what the data can actually prove.**

</div>
