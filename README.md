<div align="center">

# 🧭 RoamLedger

**Smart Travel Planner — search wide, book direct.**

[![Live](https://img.shields.io/badge/live-roamledger.ai.studio-0F766E)](https://roamledger.ai.studio)
![Live data](https://img.shields.io/badge/live%20inventory-not%20connected-F59E0B)
![Mode](https://img.shields.io/badge/booking-official%20provider%20handoff-0B3B38)
![Stack](https://img.shields.io/badge/React%20%2B%20Vite%20%2B%20TypeScript%20%2B%20Express-3178C6)
![Tests](https://img.shields.io/badge/tests-41%20passing-brightgreen)

An India-focused travel planner that helps you plan a trip, estimate the budget, and continue on the provider's official website to check real availability and pay.

**RoamLedger is not a travel agency.** No ticket sales, no payments, no fake confirmations.

</div>

---

## 🟡 Honest status

| | |
| --- | --- |
| ✅ **Works today** | Trip planner (current location / map pin / search), dates, travellers, rooms, class & comfort, optional budget, food preferences, light/dark theme, saved on this device |
| ✅ **Rail API is live** | `/api/rail/*` proxy running on the deployed site and responds with explicit states |
| ✅ **Handoff only** | Every "Check on…" / "Book on…" opens an official provider page; status stays **Not booked** |
| ⛔ **Live train data is not connected** | With no authorized rail-provider credentials, `/api/rail/status` returns `not_connected`, and search returns zero trains, zero fares, zero seat counts + an official IRCTC link |
| ⛔ **Buses, stays, rides, food** | Official search links only — no live inventory connected |

> **About the tests:** the 41 tests in `src/utils/*.test.ts` use synthetic timetables defined inside the test files. They prove the matching, filtering, freshness, budget, and provider-link logic — **not** that live railway data is connected.

## ✨ Features

- **Trip planner** — origin & destination with text search, "Use my current location" (permission requested only on tap), or "Choose on map" with reverse geocoding; optional exact station code / bus stop; depart & return dates and times; adults, children, seniors; preferred class; comfort level; hotel check-in/out, guests, rooms; places to visit; total budget left blank by default as optional.
- **Nationwide rail search** — any supported station pair via `/api/rail/*`, exact station-code matching (no silent nearby swaps), forward-order stop checks, weekly operating days, overnight/multi-day journeys, direct trains separated from verified connections, filters (journey type, departure window, max duration, train type, sort), pagination, and a coverage banner listing unchecked stations/routes.
- **Three separate truths** — *scheduled*, *running status*, and *seat availability* are never blurred. Unknown fields say **Not checked**.
- **Explicit states** — `Available`, `Sold out`, `Not checked`, `Stale`, `Provider unavailable`, `Not connected`.
- **Budget breakdown** — itemized estimates separating **Live Provider Quotes** from **User Estimates**: travel, rooms × nights, local rides, meals × days × travellers, attractions, taxes/fees, and an optional contingency buffer.
- **Freshness by design** — every search is fingerprinted by trip inputs; changing route, dates, passengers, rooms, or stops invalidates previous checks. Offers go **Stale** after their expiry. Results show source and checked-at time.
- **Reports & references** — "Report incorrect result" is built in; any booking reference you add is labelled **"Reference added by you (Not provider-verified)"**.
- **Theme** — light/dark, responsive layout, trips saved locally on this device.

## 🔗 Where the handoffs go

| Category | Opens |
| --- | --- |
| 🚆 Trains | IRCTC search (shows which details to re-enter) |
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
        │        └─▶ server.ts → src/server/railAdapter.ts → authorized rail provider
        │                         (credentials stay server-side; not connected yet)
        ├── /api/geo/reverse ─▶ server-side Google reverse geocoding
        └── "Check on…" buttons ─▶ official provider websites
```

- **Dev:** `vite.config.ts` serves the same `/api/rail/*` and `/api/geo/reverse` routes as middleware, so one command runs everything.
- **Production:** `server.ts` (Express) serves the API and the built `dist/` folder.
- **Security:** provider keys live only in server env (never in the browser bundle); upstream rail URLs must be HTTPS public hosts; station/date/class/quota inputs are allowlisted; external links are sanitized.
- **Map:** optional `@vis.gl/react-google-maps` (Places + Marker); without a Maps key, manual search stays fully usable.

## 🚀 Run locally

```bash
npm install --legacy-peer-deps   # see note below
npm run dev                      # http://localhost:3000 (app + API middleware)
npm run lint                     # tsc --noEmit
npx tsx --test "src/utils/*.test.ts"   # 41 tests, 15 suites
npm run build                    # production bundle in dist/
npx tsx server.ts                # production server (PORT env, default 3000)
```

- **Install note:** a fresh `npm ci` currently fails because the lockfile is missing some platform optional deps, and npm reports a peer conflict between `esbuild@^0.25` and Vite 8's optional peer (`^0.27 || ^0.28`). `npm install --legacy-peer-deps` works; regenerating the lockfile and aligning esbuild would remove the caveat.
- No provider credentials are required to run — the app starts in its honest **not connected** state.

## 🔐 Environment variables

All optional for local UI work. Leave rail vars unset to stay in "not connected".

```env
# Authorized rail provider — server-side only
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
GOOGLE_MAPS_API_KEY=            # server-side key for /api/geo/reverse
```

`.env.example` currently lists the AI Studio defaults (`GEMINI_API_KEY`, `APP_URL`) and the rail variables — add the Maps keys there if you use map picking. Never use `VITE_*` for secrets. Never commit `.env`.

## 📁 Project map

```
server.ts                     Express API + static dist/ server
vite.config.ts                React/Tailwind plugins + dev API middleware
src/
  App.tsx, main.tsx           App shell, views, state
  components/                 Trip planner, rail search, handoff cards, modals, budget card
  services/                   railClient, providerClient, geoClient
  server/                     railAdapter (provider config + SSRF guards), geoAdapter
  utils/                      railSearch, budget, freshness, providers, location (+ *.test.ts)
  data/                       tripData (no seeded plans; legacy budget migration), places
  types/                      rail + travel types
design/                       Early static HTML design mockups
```

## 🗺️ Roadmap

| Category | Intended source | Status |
| --- | --- | --- |
| 🚆 Trains | IRCTC-authorized B2B/RSP partner API | Waiting for approved credentials |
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

---

<div align="center">

**Built as a personal project to make trip planning simpler for family — and honest about what the data can actually prove.**

</div>
