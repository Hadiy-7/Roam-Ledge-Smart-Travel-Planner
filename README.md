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
