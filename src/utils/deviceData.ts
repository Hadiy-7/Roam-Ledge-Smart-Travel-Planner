import type { ManualBookingNote, ProviderReport, TripPlan } from '../types/travel.ts';

export const ROAMLEDGER_STORAGE_KEYS = [
  'roamledger_theme',
  'roamledger_plans',
  'roamledger_active_plan',
  'roamledger_manual_refs',
  'roamledger_provider_reports',
  'roamledger_defaults_removed_v1',
  'roamledger_mock_booking_removed_v1',
  'roamledger_budget_default_cleared_v1',
] as const;

export interface DeviceDataExport {
  app: 'RoamLedger';
  schemaVersion: 1;
  exportedAt: string;
  storageNote: 'Data exported from this browser localStorage only. Booking references are user-recorded and not provider-verified.';
  theme: 'light' | 'dark';
  activePlanId: string;
  plans: TripPlan[];
  manualReferences: ManualBookingNote[];
  providerReports: ProviderReport[];
}

export function buildDeviceDataExport(input: {
  theme: 'light' | 'dark';
  activePlanId: string;
  plans: TripPlan[];
  manualReferences: ManualBookingNote[];
  providerReports: ProviderReport[];
  exportedAt?: string;
}): DeviceDataExport {
  return {
    app: 'RoamLedger',
    schemaVersion: 1,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    storageNote:
      'Data exported from this browser localStorage only. Booking references are user-recorded and not provider-verified.',
    theme: input.theme,
    activePlanId: input.activePlanId,
    plans: input.plans,
    manualReferences: input.manualReferences,
    providerReports: input.providerReports,
  };
}

export function clearRoamLedgerLocalStorage(storage: Pick<Storage, 'removeItem'>): void {
  for (const key of ROAMLEDGER_STORAGE_KEYS) {
    storage.removeItem(key);
  }
}
