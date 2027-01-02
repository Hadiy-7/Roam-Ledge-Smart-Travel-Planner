# Phase 5A Notes — Reclaim.city Transit Refactor & Rail Decoupling

Date: 2027-01-01 (workspace snapshot)

## Step 0 — Official OpenAPI Verification & Inventory
- Verified official Reclaim.city OpenAPI 3.1.0 (`https://api.reclaim.city/transit/v1/openapi.json`) and docs (`https://api.reclaim.city/docs/`). Zero contradictions with the Phase 5A specification.
- Note: upstream `/transit/v1/systems` accepts `?query=`; RoamLedger caches the full catalog for 12 h and filters in memory for `/api/transit/systems?q=`.
- Legacy coupling removed from `src/types/rail.ts`, `src/server/railAdapter.ts`, `src/server/apiRouter.ts`, `src/services/railClient.ts`, `src/services/providerClient.ts`, `src/components/NationwideRailSearch.tsx`, and `.env.example`.
- `src/server/reclaimCityAdapter.ts` refactored into a standalone, keyless `/transit/v1/*` adapter pinned to `https://api.reclaim.city` with zero rail imports or rail fields.

## Files Created / Updated
- Created: `src/types/transit.ts`, `src/services/transitClient.ts`, `src/components/NationwideBusSearch.tsx`, `docs/phase5a-notes.md`
- Updated: `src/types/rail.ts`, `src/server/reclaimCityAdapter.ts`, `src/server/railAdapter.ts` (also rejects `api.reclaim.city` / `*.reclaim.city` in `validateUpstreamBaseUrl`), `src/server/apiRouter.ts`, `src/services/railClient.ts`, `src/services/providerClient.ts`, `src/components/NationwideRailSearch.tsx`, `src/components/TransportView.tsx`, `src/utils/reclaimCity.test.ts`, `.env.example`, `README.md`

## Automated Verification (Mocked — zero live API calls in tests)
- `npm run lint` (`tsc --noEmit`): **PASS** (exit 0)
- `npx tsx --test "src/utils/*.test.ts"`: **86/86 tests, 28 suites PASS** (exit 0, 2376.67 ms)
  - Covers dynamic catalog parsing, `isNationwide: false`, attribution (`"View map on Reclaim.city"`), unknown-system `400` rejection before upstream call, input clamping/validation, stop normalization excluding landmarks (`stop_ids: []`), strict separation of live predictions / `live.note` / weekday timetable + verbatim `stop.warning`, plan walk + bus legs + `also_matched` + non-live/non-date-specific labels, `live_not_supported` gating with zero `/buses` call, stale threshold `>120s`, caching TTLs & in-flight deduplication, `429` backoff, non-JSON / oversized / timeout / redaction error mapping, and RailRadar/Reclaim.city separation (including rejecting `api.reclaim.city` even when a generic `RAIL_PROVIDER_API_KEY` is present).
- `compile_applet` (production build): **PASS**
- Bundle check (`dist/assets/*.js`): `jsFiles: 1, jsxDev: 0, appPath: 0, directReclaimApi: 0`

## Express Ephemeral-Port Smoke Test (Live Reclaim.city read-only check)
Tested `server.ts` on an ephemeral port with poisoned env (`RAIL_PROVIDER_KIND=reclaimcity`, `RAIL_PROVIDER_BASE_URL=https://api.reclaim.city`, `RECLAIMCITY_SYSTEM=mtc`):
- `GET /api/rail/status` → `200 {"state":"not_connected","providerName":null}`
- `GET /api/transit/status` → `200 {"state":"connected","providerName":"Reclaim.city","systemsCount":73,"message":"73 transit networks loaded from Reclaim.city (17 report live data). No fares, seats, or bo"}`
- `GET /api/transit/systems?q=chennai` → `200 {"state":"connected","providerName":"Reclaim.city","matchedCount":1,"message":"Showing 1 of 73 networks from Reclaim.city."}`
- `GET /api/transit/stops?system=notreal99&q=test` → `400 {"state":"error","providerName":"Reclaim.city","message":"Unknown transit network \"notreal99\". Select a network from the Reclaim.city catalog."}`
- `GET /api/nonexistent` → `404 {"error":"Not found","message":"API endpoint not found."}`

## Notes / Out of Scope
- Embedded maps (Phase 5B), SEO/legal pages (Phase 6), lockfile changes, protobuf parsing, and push/publish/redeploy remain untouched.
- The preview dev server on port 3000 runs separately from the ephemeral Express smoke test and will pick up `apiRouter`/UI changes automatically once reloaded/restarted by the platform.
