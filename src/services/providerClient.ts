import type { LiveOffer, ProviderAdapterStatus, TripPlan } from '../types/travel';

export const LIVE_UNAVAILABLE_MESSAGE = 'Live availability not connected—check with provider';

export interface ProviderCheckResult {
  checkedAt: string;
  statuses: ProviderAdapterStatus[];
  offers: LiveOffer[];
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
    requiredSetup: 'Requires IRCTC-authorized B2B/RSP rail partner API credentials and server proxy.',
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
 * Checks configured authorized provider adapters for the exact trip inputs.
 * Because no authorized backend partner integrations or credentials are configured in this
 * environment, this honestly returns zero live offers and "Provider unavailable".
 */
export async function checkAuthorizedProviders(_plan: TripPlan): Promise<ProviderCheckResult> {
  const checkedAt = new Date().toISOString();
  const statuses: ProviderAdapterStatus[] = ADAPTER_DEFINITIONS.map((def) => ({
    ...def,
    connectionState: 'not_connected',
    checkedAt,
    status: 'Provider unavailable',
    message: LIVE_UNAVAILABLE_MESSAGE,
  }));

  return {
    checkedAt,
    statuses,
    offers: [],
  };
}
