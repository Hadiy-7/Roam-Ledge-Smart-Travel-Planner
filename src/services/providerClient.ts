import type { RailStatusResponse } from '../types/rail';
import type { LiveOffer, ProviderAdapterStatus, TripPlan } from '../types/travel';
import { getRailProviderStatus } from './railClient';

export const LIVE_UNAVAILABLE_MESSAGE = 'Live availability not connected—check with provider';

export interface ProviderCheckResult {
  checkedAt: string;
  statuses: ProviderAdapterStatus[];
  offers: LiveOffer[];
  summaryMessage: string;
}

const ADAPTER_DEFINITIONS: Array<{
  providerId: string;
  providerName: string;
  category: ProviderAdapterStatus['category'];
  requiredSetup: string;
}> = [
  {
    providerId: 'irctc',
    providerName: 'IRCTC / Authorized Rail Partner',
    category: 'train',
    requiredSetup: 'Requires IRCTC-authorized B2B/RSP rail partner API credentials for seat availability, fares, and booking.',
  },
  {
    providerId: 'ksrtc',
    providerName: 'KSRTC Official API',
    category: 'gov_bus',
    requiredSetup: 'Requires approved KSRTC partner/agent API access and server-side authentication.',
  },
  {
    providerId: 'redbus',
    providerName: 'redBus / Authorized Bus Partner',
    category: 'private_bus',
    requiredSetup: 'Requires authorized bus ticketing API agreement (e.g. Bitla/SeatSeller/redBus) and credentials.',
  },
  {
    providerId: 'lodging',
    providerName: 'Authorized Lodging Partner',
    category: 'stay',
    requiredSetup: 'Requires property or authorized lodging API (e.g. direct PMS, Google Hotels partner, or OTA API).',
  },
  {
    providerId: 'uber',
    providerName: 'Uber Rides API',
    category: 'ride',
    requiredSetup: 'Requires approved Uber Developer API credentials and verified pickup/drop-off coordinates.',
  },
  {
    providerId: 'rapido',
    providerName: 'Rapido Partner API',
    category: 'ride',
    requiredSetup: 'Requires authorized Rapido partner integration (no public unauthenticated fare API).',
  },
  {
    providerId: 'places',
    providerName: 'Verified Places & Contacts API',
    category: 'food',
    requiredSetup: 'Requires verified business listing API (e.g. Google Places API) for verified phones and hours.',
  },
];

export function getInitialProviderStatuses(): ProviderAdapterStatus[] {
  return ADAPTER_DEFINITIONS.map((def) => ({
    ...def,
    connectionState: 'not_connected',
    checkedAt: null,
    status: 'Not checked',
    message: LIVE_UNAVAILABLE_MESSAGE,
  }));
}

/**
 * Pure mapper converting live `/api/rail/status` into truthful adapter statuses.
 * Never marks seat availability or booking as "Available" — RailRadar Free is timetable-only.
 */
export function buildProviderStatusesFromRailStatus(
  railStatus: RailStatusResponse | null,
  checkedAt: string
): { statuses: ProviderAdapterStatus[]; summaryMessage: string } {
  const railConnected = railStatus?.state === 'connected';
  const isRailRadar = railStatus?.providerKind === 'railradar';
  const railLabel = railStatus?.providerName || 'Rail Timetable Provider';

  const statuses: ProviderAdapterStatus[] = ADAPTER_DEFINITIONS.map((def) => {
    if (def.providerId === 'irctc' && railConnected && isRailRadar) {
      return {
        ...def,
        providerName: `${railLabel} (Timetable) · IRCTC Handoff`,
        connectionState: 'connected',
        checkedAt,
        status: 'Not checked',
        requiredSetup:
          'RailRadar timetable search is connected (independent third party, not IRCTC). Seat availability, fares, PNR, and booking remain Not checked / Not booked — verify on IRCTC.',
        message: 'Timetable connected via RailRadar; seat availability and fares are not checked.',
      };
    }

    if (def.providerId === 'irctc' && railConnected) {
      return {
        ...def,
        providerName: `${railLabel} · IRCTC Handoff`,
        connectionState: 'connected',
        checkedAt,
        status: 'Not checked',
        requiredSetup: railStatus?.supportsFareAvailability
          ? `${railLabel} is connected. Run a train search to check per-train fare and availability.`
          : `${railLabel} timetable is connected. Seat availability, fares, and booking are not connected — verify on IRCTC.`,
        message: 'Rail provider connected; run a search to check specific trains.',
      };
    }

    return {
      ...def,
      connectionState: 'not_connected',
      checkedAt,
      status: 'Provider unavailable',
      message: LIVE_UNAVAILABLE_MESSAGE,
    };
  });

  let summaryMessage = 'Checked provider connections—no live APIs connected yet';
  if (railConnected && isRailRadar) {
    summaryMessage =
      'RailRadar timetable search connected (fares, seats & booking remain Not checked / Not booked)';
  } else if (railConnected) {
    summaryMessage = `${railLabel} connected · Other categories remain handoff-only`;
  } else if (railStatus?.state === 'error') {
    summaryMessage = 'Rail provider returned an error · Other categories are handoff-only';
  }

  return { statuses, summaryMessage };
}

/**
 * Checks configured authorized provider status via `/api/rail/status`.
 * Does not fabricate live offers, fares, seat availability, or booking confirmations.
 */
export async function checkAuthorizedProviders(_plan: TripPlan): Promise<ProviderCheckResult> {
  const checkedAt = new Date().toISOString();
  const railStatus = await getRailProviderStatus();
  const { statuses, summaryMessage } = buildProviderStatusesFromRailStatus(railStatus, checkedAt);

  return {
    checkedAt,
    statuses,
    offers: [],
    summaryMessage,
  };
}
