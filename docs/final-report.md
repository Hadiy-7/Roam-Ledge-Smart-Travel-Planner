# RoamLedger — Final Verification & Release Handoff Report (Phase 8)

**Date:** 2 January 2027  
**Repository State:** Ready for owner review. **No push, publish, redeploy, or secret modification was performed.**

---

## 1. Summary of Completed Phases

| Phase | Status | Summary | Reference |
| --- | --- | --- | --- |
| Phase 1 | Completed | Read-only baseline audit against workspace code and build artifacts. | `docs/audit-phase1.md` |
| Phase 3 | Completed | Shared API router (`src/server/apiRouter.ts`), per-instance rate limiting (`rateLimit.ts`), strict `/api/geo/reverse` lat/lng validation + server-only key + `24h` LRU cache, deterministic `scripts/build-prod.mjs` (`0 jsxDEV`, `0 /app/applet`), security headers, honest provider status sync, local ISO dates, URL sanitization (`http(s)` vs `tel`/`mailto`), `useLocalStorage` error handling, removed console monkey-patch & `DEMO_MAP_ID`. | `docs/phase3-notes.md` |
| Phase 5A | Completed | Refactored Reclaim.city into standalone keyless `/api/transit/*` routes (`NationwideBusSearch.tsx`, `transitClient.ts`, `reclaimCityAdapter.ts`), completely decoupled from RailRadar `/api/rail/*`. Legacy `RAIL_PROVIDER_KIND=reclaimcity` / `api.reclaim.city` env vars are blocked from hijacking rail routes. KSRTC/redBus handoff cards preserved. | `docs/phase5a-notes.md` |
| Phase 5B | Deferred | **`docs/research-phase2.md` is missing**, so no replacement of optional Google Maps was performed. No Leaflet, OpenStreetMap tiles, Nominatim, or Geoapify packages/calls were added. Hardened optional Google Maps + server-only `/api/geo/reverse` and manual search fallback remain intact. | `docs/phase5b-notes.md` |
| Phase 6 | Completed | Shared accessible `<Modal>` (focus trap, Escape/backdrop close), `<TrustInfoModal>` (`About & Disclaimer`, `Privacy Policy`, `Terms of Use`, `Data Sources & Attributions`), `<Footer>` with **Export my data** (JSON) and confirmed **Clear device data**, `Header` `aria-current="page"`, fixed `BottomNav` active state, skip-to-content link, focus movement on view change, wired `NationwideRailSearch` `onlyOperatingOnDate`/`classCode` filters, raised `text-[10px]` → `text-[11px]`, enlarged touch targets, removed `autoFocus`, SEO files (`public/robots.txt`, `public/sitemap.xml`, canonical, OG/Twitter, `theme-color`, `WebApplication` JSON-LD), and `src/utils/deviceData.ts` + tests. | Commit / workspace diff |
| Phase 7 | Completed | Lazy-loaded views, modals, `MapLocationPickerModal`, `NearbyTransitPanel`, and `MapsApiShell` (`@vis.gl/react-google-maps` isolated out of initial bundle). Initial JS dropped **`529.99 kB` → `373.59 kB` (-29.5%)**, build warnings **`1` → `0`**. Added LRU refresh, in-flight deduplication, and `429`/`5xx` backoff in `railRadarAdapter.ts`, in-flight dedupe in `geoAdapter.ts`, `AbortSignal` + status caches in clients, HTTP `Cache-Control` headers in `server.ts`, removed `@google/genai` & `autoprefixer`, bumped `esbuild` to `^0.28.0` (`0.28.2` installed), deleted `bun.lock`, verified clean `npm ci`. | `docs/phase7-notes.md` |
| Phase 8 | Completed | Final automated checks, secret/bundle scan, Express production smoke check, headless Chromium verification (`playwright-cli`), documentation & README sync, release handoff report. | This file |

### Not Built / Deferred (Do Not Document as Present)
- **Phase 4A (Geoapify stays discovery):** Not implemented (`docs/research-phase2.md` missing). Stays remain official search/handoff links only.
- **Phase 4B (Database / Auth / Cloud Storage):** Not implemented (`docs/research-phase2.md` missing). All user state stays in browser `localStorage`.
- **Phase 5B (Free-first Google Maps replacement):** Deferred (`docs/research-phase2.md` missing). Optional Google Maps remains with manual fallback.

---

## 2. Verification Matrix (Automated vs Smoke vs Browser vs Unverified Live)

### A. Automated Static, Dependency & Mocked Unit Checks — **PASS**
| Command | Result | Notes |
| --- | --- | --- |
| `npm ci --no-audit --no-fund && npm ls --depth=0` | **PASS (exit 0)** | 132 packages installed cleanly from `package-lock.json`; zero peer conflicts (`vite@8.4.6`, `esbuild@0.28.2`, `react@19.3.1`, `tailwindcss@4.3.5`, `tsx@4.23.18`, `typescript@7.1.2`). `bun.lock` removed. |
| `npm run lint` (`tsc --noEmit`) | **PASS (exit 0)** | Zero TypeScript errors. |
| `compile_applet` | **PASS** | Platform build succeeded. |
| `npx tsx --test "src/utils/*.test.ts"` | **PASS (`92 / 92`, `30` suites, `0` fail, `1660.5 ms`)** | **Mocked/synthetic only — zero live API calls.** Covers rail search, RailRadar mapping/errors, Reclaim.city mapping/gating, budget, freshness, providers, location, Phase 3 router/rate-limit/build-guard, `deviceData` export/clear, and Phase 7 dedupe/backoff/LRU eviction. |
| `npm run build` (`scripts/build-prod.mjs`) | **PASS (`541 ms`, `0` warnings)** | `dist/index.html` `2.61 kB` (`0.87 kB` gzip), `dist/assets/index-CSF8_UkS.css` `46.04 kB` (`8.14 kB` gzip), `dist/assets/index-CJQKo0TA.js` `373.59 kB` (`105.17 kB` gzip) + 13 lazy JS chunks. Guard: **`0 jsxDEV`, `0 /app/applet`**. |

### B. Security & Bundle Leak Audit — **PASS**
- **Built JS scan across all 14 `dist/assets/*.js` files:**
  - `jsxDEV`: `0`
  - `/app/applet`: `0`
  - `RAILRADAR_API_KEY` / server `GOOGLE_MAPS_API_KEY` / `GEOAPIFY_API_KEY`: `0`
  - `AIza*` API key patterns: `0`
  - Direct upstream URLs (`api.railradar.in`, `api.reclaim.city`, `api.geoapify.com`): `0`
  - `RAIL_PROVIDER_API_KEY`: `1` (literal instructional setup-hint string inside `railClient.ts`, not a secret value)
  - `dangerouslySetInnerHTML`: `13` (React DOM internals only; `0` in `src/`)
- **Source checks:**
  - `target="_blank"` anchors: `21 / 21` paired with `rel="noopener noreferrer"`.
  - `VITE_*` references to server-only secrets: `0`.
  - No `.env` file present on disk.

### C. Local Express Production Smoke Test (`NODE_ENV=production`, ephemeral port `3457`, no real keys, poisoned Reclaim.city env vars) — **PASS**
- `GET /` → `200`, `Cache-Control: no-cache`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(), microphone=()`, `x-powered-by` absent, canonical + JSON-LD present.
- `GET /assets/index-CJQKo0TA.js` → `200`, `Cache-Control: public, max-age=31536000, immutable`.
- `GET /robots.txt` → `200 text/plain; charset=UTF-8`, `Cache-Control: no-cache`.
- `GET /sitemap.xml` → `200 application/xml`, `Cache-Control: no-cache`.
- `GET /api/geo/reverse` → `400`, `Cache-Control: no-store`.
- `GET /api/geo/reverse?lat=999&lng=999` → `400`.
- `GET /api/rail/status` (poisoned `RAIL_PROVIDER_KIND=reclaimcity` / `api.reclaim.city` env) → `200`, `state: "not_connected"`, `Cache-Control: no-store`.
- `GET /api/does-not-exist` → `404 application/json; charset=utf-8`.
- `GET /api/transit/stops?system=bogus_sys_999&q=anna` → `400`, `state: "error"` (rejected before upstream).

### D. Headless Browser Verification (`playwright-cli`, Chromium, ephemeral port `3458`, `NODE_ENV=production`) — **PASS**
- **Desktop (`1280×800`):** Title `RoamLedger — Travel Search, Timetables & Budget Planner`, `h1` `Create your first trip plan`, `<main>` landmark present, skip-to-content link present (`a[href="#main-content"]`), **zero horizontal overflow** (`scrollW: 1280 === innerW: 1280`).
- **Mobile (`375×812`):** **Zero horizontal overflow** (`scrollW: 375 === innerW: 375`).
- **Navigation:** Clicking **Bus & Train** set `aria-current="page"` on `Bus & Train`.
- **Keyboard & Dialogs:** Footer **About & Disclaimer** opened `role="dialog"` (`h2: "About & Disclaimer"`), closed on `Escape`; **Clear device data** confirmation dialog opened (`h2: "Clear device data?"`), closed on `Escape`.
- **Lazy Loading / Network Trace (`requests --static`):** Initial load issued only **9 requests** (HTML, CSS, main JS, Google Fonts CSS, 5 `.woff2` font files). Zero `/api/*` or Google Maps JS requests before user interaction. Clicking **About & Disclaimer** loaded only `TrustInfoModal-0hS1Ogwg.js` (`200 OK`).
- **Console:** **`0 Errors, 0 Warnings`**.

### E. **Not Verified Live** (Must Be Checked Manually on Deployed / Keyed Environment)
- **Live RailRadar `TCR → ERS` train search:** Not executed in this turn's ephemeral shell (no platform-injected RailRadar key in shell). Mocked unit tests cover parsing, filtering, run-day checks, and error states.
- **Live Reclaim.city MTC Anna Nagar departures / live bus positions:** A read-only catalog smoke test passed in Phase 5A (`73` networks, `17` live), **not** re-run live in Phase 8.
- **Live Google Maps interactive map pin & `/api/geo/reverse`:** Not executed live with real Maps keys in Phase 8 (lazy loading and `400` validation verified).
- **Physical mobile Safari/Chrome touch & screen-reader pass:** Not performed in headless Chromium.

---

## 3. Cost & Quota Summary (No Paid Services Activated)

| Layer | Current Status | Cost / Quota Risk |
| --- | --- | --- |
| AI Studio / Cloud Run hosting | Standard app runtime | Free-tier / scale-to-zero assumption; per-instance in-memory caches/rate-limiters reset on cold start |
| RailRadar | Optional server-side key (`RAILRADAR_API_KEY` or `RAIL_PROVIDER_API_KEY`) | Free plan (~`500` req/mo, `30`/min). Protected by LRU cache, in-flight dedupe, `429`/`5xx` backoff, and `60s` client status cache. Seat/fare/PNR endpoints are never called |
| Reclaim.city | Keyless public API (`/api/transit/*`) | Free. Protected by `12h`/`6h`/`10m`/`20s` caches, in-flight dedupe, `429` backoff, and manual live-bus refresh |
| Google Maps (JS + Geocoding) | Optional (`VITE_GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_API_KEY`) | **Only paid-risk switch.** Leave unset for $0. If enabled on a billed GCP project, enforce HTTP referrer restriction, billing budgets/alerts, and quotas |
| Google Fonts | Free CDN | No billing risk |
| Geoapify / Database / Auth | Not installed / not configured | `$0` |

---

## 4. Known Minor Items & Owner Legal Review

### Minor Untouched Details
- `package.json` still has `"name": "react-example"` and `"version": "0.0.0"` (left as-is to avoid affecting template tooling).
- `design/` still contains early static HTML mockups (kept pending owner approval to delete).
- `README.md` live badge points to `https://roamledger.ai.studio`; update if the final public domain changes.
- In-memory rate limits and caches are per container instance and clear on scale-to-zero restarts.
- `robots.txt` / `sitemap.xml` cover only the SPA canonical root URL (`https://roamledger.ai.studio/`).

### Legal / Privacy Items Requiring Owner Review Before Public Launch
- Confirm **operator/owner name, contact email, and governing jurisdiction** in `TrustInfoModal.tsx` (`About & Disclaimer`, `Privacy Policy`, `Terms of Use`).
- Verify third-party terms compliance for **RailRadar**, **Reclaim.city** (and individual transit agency attributions), and **Google Maps Platform** (if enabled commercially or publicly).
- Note that `localStorage` data is strictly device-local; review whether any future analytics, database, or auth changes require an updated privacy policy.
- Strict CSP and `X-Frame-Options: DENY` are intentionally omitted so AI Studio preview iframe, Google Maps, and Google Fonts keep working; evaluate tighter headers if self-hosting outside an iframe.

---

## 5. Exact Manual Release Checklist (Owner Actions)

1. **Review changes** in the AI Studio diff/workspace (`docs/phase7-notes.md`, `docs/final-report.md`, `README.md`, lazy-loaded components, `railRadarAdapter.ts`, `geoAdapter.ts`, `server.ts`, `package.json`, `package-lock.json`, removed `bun.lock`).
2. **Sync with GitHub** only after you approve the diff (use the AI Studio GitHub panel to pull/push — do not force-push over unreviewed commits).
3. **Verify platform Secrets** (do not expose secrets with `VITE_*`):
   - `RAIL_PROVIDER_KIND=railradar` + `RAILRADAR_API_KEY` (or `RAIL_PROVIDER_API_KEY`)
   - Leave legacy `RECLAIMCITY_*` rail vars unset (ignored by design)
   - Only set `VITE_GOOGLE_MAPS_API_KEY` / `GOOGLE_MAPS_API_KEY` if you intend to enable Google Maps with strict restrictions & quota caps
4. **Restart the preview server** in AI Studio so the updated `vite.config.ts`, `apiRouter.ts`, and lazy chunks take effect on port `3000`.
5. **Run a live smoke check before publishing** (do not publish if these fail and live integrations matter):
   - Confirm `/api/rail/status` shows `RailRadar` connected (timetable-only, fares/seats `Not checked`).
   - Run a real `TCR → ERS` train search and confirm direct trains, run-day badge, and IRCTC handoff link.
   - Switch to **Bus & Train → City & state buses**, verify catalog loads, search `Anna Nagar` on MTC, verify live vs timetable labels and Reclaim.city attribution.
   - Test **Export my data** (downloads valid JSON) and **Clear device data** (confirmation dialog works).
   - If Maps keys are set, open **Choose on map**, confirm pin + reverse geocode, and confirm manual fallback still works when blocked.
6. **Publish manually** from AI Studio when satisfied, then spot-check HTTPS headers, `/robots.txt`, `/sitemap.xml`, and mobile layout on the published URL.
