import type { AppView } from '../types/travel.ts';

export const SITE_ORIGIN = 'https://roamledger.ai.studio';

export type TrustPageId = 'about' | 'privacy' | 'terms' | 'sources';
export type CanonicalRouteId = AppView | TrustPageId;
export type RouteId = CanonicalRouteId | 'not_found';

export interface RouteMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  noindex: boolean;
}

export interface RouteDefinition {
  id: CanonicalRouteId;
  path: string;
  kind: 'app' | 'trust';
  label: string;
  title: string;
  description: string;
}

export const CANONICAL_ROUTES: readonly RouteDefinition[] = [
  {
    id: 'plan',
    path: '/',
    kind: 'app',
    label: 'Trip Plan',
    title: 'RoamLedger — Travel Search, Timetables & Budget Planner',
    description:
      'Plan trips across India with live RailRadar train timetables, keyless Reclaim.city bus feeds, budget estimates, and official provider handoffs. No booking or payments.',
  },
  {
    id: 'transport',
    path: '/transport',
    kind: 'app',
    label: 'Bus & Train',
    title: 'Bus & Train Search — RoamLedger',
    description:
      'Search Indian Railways timetables via RailRadar, browse keyless Reclaim.city city and state bus feeds, and continue on official booking sites.',
  },
  {
    id: 'stays',
    path: '/stays',
    kind: 'app',
    label: 'Stays',
    title: 'Stays Search — RoamLedger',
    description:
      'Review trip stay dates and room counts and open official Google Hotels and Google Maps search links. No unverified listings or fake room rates.',
  },
  {
    id: 'rides',
    path: '/rides',
    kind: 'app',
    label: 'Local Rides',
    title: 'Local Rides — RoamLedger',
    description:
      'Open official Uber, Rapido, and Google Maps directions links for your planned stops. Live fares and ETAs are never fabricated.',
  },
  {
    id: 'food',
    path: '/food',
    kind: 'app',
    label: 'Food',
    title: 'Affordable Food Search — RoamLedger',
    description:
      'Search Google Maps for affordable dining based on your dietary preference and planned stops. No social media feeds or fabricated ratings.',
  },
  {
    id: 'bookings',
    path: '/bookings',
    kind: 'app',
    label: 'Bookings',
    title: 'Booking Tracker & Sources — RoamLedger',
    description:
      'Track self-recorded booking references, saved issue reports, and current live data provider status on this device.',
  },
  {
    id: 'about',
    path: '/about',
    kind: 'trust',
    label: 'About & Disclaimer',
    title: 'About & Disclaimer — RoamLedger',
    description:
      'RoamLedger is an independent travel-planning and budget-estimate utility — not a booking platform, OTA, IRCTC, or government agency.',
  },
  {
    id: 'privacy',
    path: '/privacy',
    kind: 'trust',
    label: 'Privacy Policy',
    title: 'Privacy Policy — RoamLedger',
    description:
      'How RoamLedger stores trip plans locally in your browser, handles on-demand location access, and proxies third-party travel API requests.',
  },
  {
    id: 'terms',
    path: '/terms',
    kind: 'trust',
    label: 'Terms of Use',
    title: 'Terms of Use — RoamLedger',
    description:
      'Terms governing use of RoamLedger as an informational travel-planning and provider handoff tool.',
  },
  {
    id: 'sources',
    path: '/sources',
    kind: 'trust',
    label: 'Data Sources & Attributions',
    title: 'Data Sources & Attributions — RoamLedger',
    description:
      'Credits and scope disclosures for RailRadar, Reclaim.city, optional Google Maps Platform, Google Fonts, and official provider handoff links.',
  },
] as const;

export const NOT_FOUND_META: Omit<RouteMeta, 'canonicalUrl'> = {
  title: 'Page Not Found — RoamLedger',
  description: 'The requested page does not exist on RoamLedger. Navigate back to your trip planner or main sections.',
  noindex: true,
};

const ROUTE_BY_PATH = new Map<string, RouteDefinition>(
  CANONICAL_ROUTES.map((route) => [route.path, route])
);

const ROUTE_BY_ID = new Map<CanonicalRouteId, RouteDefinition>(
  CANONICAL_ROUTES.map((route) => [route.id, route])
);

export const APP_NAV_ROUTES: readonly RouteDefinition[] = CANONICAL_ROUTES.filter(
  (route) => route.kind === 'app'
);

export const TRUST_ROUTES: readonly RouteDefinition[] = CANONICAL_ROUTES.filter(
  (route) => route.kind === 'trust'
);

/**
 * Normalizes a URL path for canonical route matching:
 * strips query/hash, ensures a single leading slash, collapses repeated slashes,
 * and trims trailing slashes except on the root "/".
 */
export function normalizePathname(rawPath: string): string {
  const withoutQueryOrHash = (rawPath || '/').split('?')[0].split('#')[0] || '/';
  let decoded = withoutQueryOrHash;
  try {
    decoded = decodeURIComponent(withoutQueryOrHash);
  } catch {
    decoded = withoutQueryOrHash;
  }
  const collapsed = decoded.replace(/\/{2,}/g, '/');
  const withLeadingSlash = collapsed.startsWith('/') ? collapsed : `/${collapsed}`;
  if (withLeadingSlash.length > 1 && withLeadingSlash.endsWith('/')) {
    return withLeadingSlash.slice(0, -1);
  }
  return withLeadingSlash || '/';
}

export interface RouteMatch {
  id: RouteId;
  definition: RouteDefinition | null;
  canonicalPath: string;
  isKnown: boolean;
  isAppView: boolean;
  isTrustPage: boolean;
  meta: RouteMeta;
}

export function getRouteDefinition(id: CanonicalRouteId): RouteDefinition {
  const def = ROUTE_BY_ID.get(id);
  if (!def) {
    throw new Error(`Unknown canonical route id: ${id}`);
  }
  return def;
}

export function getRoutePath(id: CanonicalRouteId): string {
  return getRouteDefinition(id).path;
}

export function isAppViewId(id: RouteId): id is AppView {
  return (
    id === 'plan' ||
    id === 'transport' ||
    id === 'stays' ||
    id === 'rides' ||
    id === 'food' ||
    id === 'bookings'
  );
}

export function isTrustPageId(id: RouteId): id is TrustPageId {
  return id === 'about' || id === 'privacy' || id === 'terms' || id === 'sources';
}

export function matchRoute(rawPath: string): RouteMatch {
  const normalized = normalizePathname(rawPath);
  const definition = ROUTE_BY_PATH.get(normalized) ?? null;

  if (!definition) {
    return {
      id: 'not_found',
      definition: null,
      canonicalPath: normalized,
      isKnown: false,
      isAppView: false,
      isTrustPage: false,
      meta: {
        ...NOT_FOUND_META,
        canonicalUrl: `${SITE_ORIGIN}${normalized}`,
      },
    };
  }

  return {
    id: definition.id,
    definition,
    canonicalPath: definition.path,
    isKnown: true,
    isAppView: definition.kind === 'app',
    isTrustPage: definition.kind === 'trust',
    meta: {
      title: definition.title,
      description: definition.description,
      canonicalUrl: `${SITE_ORIGIN}${definition.path}`,
      noindex: false,
    },
  };
}

export function isKnownRoutePath(rawPath: string): boolean {
  return matchRoute(rawPath).isKnown;
}

/**
 * Returns true only for unmodified primary-button clicks on same-tab internal links.
 */
export function shouldInterceptLinkClick(event: {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  target?: string | EventTarget | null;
  currentTarget?: { target?: string | null; download?: string | boolean | null } | null;
  download?: boolean | string | null;
}): boolean {
  if (event.defaultPrevented) return false;
  if (event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const anchorTarget =
    event.currentTarget && typeof event.currentTarget.target === 'string'
      ? event.currentTarget.target
      : typeof event.target === 'string'
        ? event.target
        : null;
  if (anchorTarget && anchorTarget !== '' && anchorTarget !== '_self') return false;
  const anchorDownload =
    event.currentTarget && event.currentTarget.download !== undefined
      ? event.currentTarget.download
      : event.download;
  if (anchorDownload) return false;
  return true;
}

export function buildSitemapXml(lastmod: string): string {
  const entries = CANONICAL_ROUTES.map(
    (route) => `  <url>\n    <loc>${SITE_ORIGIN}${route.path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}
