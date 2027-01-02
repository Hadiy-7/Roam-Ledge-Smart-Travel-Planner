# Phase 5B Notes — Maps & Geocoding Gate

**Date:** 2 Jan 2027  
**Status:** Replacement deferred (optional Google Maps retained with existing hardening)

## Why a free-first replacement was deferred

Phase 5B explicitly required reading `docs/research-phase2.md` first and forbade replacing Google Maps unless that memo approved a genuinely free, production-permitted tile + geocoding stack (no mandatory payment card, acceptable attribution and terms of use).

When inspecting `/docs/`, only the following files existed:
- `docs/audit-phase1.md`
- `docs/phase3-notes.md`
- `docs/phase5a-notes.md`

**`docs/research-phase2.md` does not exist in this workspace.**

Therefore, per Phase 5B rules:
- Google Maps (`@vis.gl/react-google-maps`) was **not** ripped out.
- No Leaflet, OpenStreetMap public tile server (`tile.openstreetmap.org`), Nominatim, or Geoapify packages, calls, or attributions were added.
- No new dependencies, API keys, or paid capabilities were introduced.

## Preserved protections & low-risk improvements

- **Optional browser map:** `MapsProvider` skips `<APIProvider>` whenever `VITE_GOOGLE_MAPS_API_KEY` is blank. Manual text entry and station-code search remain fully usable without any Maps key.
- **Hardened server-only reverse geocoding:** `/api/geo/reverse` uses server-only `GOOGLE_MAPS_API_KEY` (no `VITE_*` fallback), validates `lat`/`lng` strictly, applies per-instance rate limiting (`429` + `Retry-After`), caches results in a bounded 24-hour LRU cache, and returns honest `not_configured`, `quota_exceeded`, `zero_results`, or `error` states.
- **Accessible fallback UX (Phase 6):** `MapLocationPickerModal` now uses the shared accessible `<Modal>` dialog with focus trapping, Escape/backdrop dismissal, and a keyboard-navigable ARIA combobox (`PlacesSearchInput`); `NearbyTransitPanel` marks errors with `role="alert"`; quota banner dismissal uses a 44 px touch target.
- **Accurate attribution & documentation:** Trust dialogs (`About & Disclaimer`, `Privacy Policy`, `Terms of Use`, `Data Sources & Attributions`) and `README.md` accurately list only the real integrations (RailRadar, Reclaim.city, optional Google Maps / Google Fonts) with no Geoapify or OSM attributions.

## Next step to revisit Phase 5B

Create `docs/research-phase2.md` comparing production-permitted tile + geocoding providers (terms of use, commercial/public rate limits, card requirements, attribution rules, and fallback behavior) before evaluating any replacement of optional Google Maps.
