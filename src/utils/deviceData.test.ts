import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildDeviceDataExport,
  clearRoamLedgerLocalStorage,
  ROAMLEDGER_STORAGE_KEYS,
} from './deviceData.ts';
import { DEFAULT_PLANS, normalizeTripPlan } from '../data/tripData.ts';

describe('deviceData local-storage helpers', () => {
  it('builds a schema-versioned export with honest localStorage note', () => {
    const samplePlan = normalizeTripPlan({
      id: 'plan-test',
      name: 'Test Trip',
      origin: 'Chennai',
      dest: 'Madurai',
      departureDate: '2027-02-01',
      returnDate: '2027-02-03',
      checkIn: '2027-02-01',
      checkOut: '2027-02-03',
      travellers: 2,
      guests: 2,
      rooms: 1,
      budget: null,
      budgetIsUserSet: false,
      preferredClass: 'sleeper',
      comfortLevel: 'budget',
      foodPreferences: 'veg',
      places: '',
    });

    const exported = buildDeviceDataExport({
      theme: 'dark',
      activePlanId: 'plan-test',
      plans: [samplePlan],
      manualReferences: [
        {
          id: 'ref-1',
          planId: 'plan-test',
          category: 'train',
          providerName: 'IRCTC',
          itemLabel: 'IRCTC · MAS → MDU',
          status: 'self_recorded',
          referenceCode: 'ABC123',
          recordedAt: '2027-01-02T00:00:00.000Z',
          quotedAmount: 1200,
          notes: 'Booked manually',
        },
      ],
      providerReports: [
        {
          id: 'rpt-1',
          planId: 'plan-test',
          providerName: 'RailRadar',
          itemLabel: '12637 Pandian SF Express',
          reason: 'wrong_price',
          details: 'Timetable checked',
          createdAt: '2027-01-02T00:00:00.000Z',
          status: 'saved_locally',
        },
      ],
      exportedAt: '2027-01-02T12:00:00.000Z',
    });

    assert.equal(exported.app, 'RoamLedger');
    assert.equal(exported.schemaVersion, 1);
    assert.equal(exported.exportedAt, '2027-01-02T12:00:00.000Z');
    assert.equal(exported.theme, 'dark');
    assert.equal(exported.activePlanId, 'plan-test');
    assert.equal(exported.plans.length, 1);
    assert.equal(exported.manualReferences.length, 1);
    assert.equal(exported.providerReports.length, 1);
    assert.match(exported.storageNote, /localStorage/i);
    assert.match(exported.storageNote, /not provider-verified/i);
    assert.equal(DEFAULT_PLANS.length, 0);
  });

  it('removes every RoamLedger localStorage key without touching unrelated keys', () => {
    const store = new Map<string, string>([
      ['roamledger_theme', 'dark'],
      ['roamledger_plans', '[]'],
      ['roamledger_active_plan', 'plan-1'],
      ['roamledger_manual_refs', '[]'],
      ['roamledger_provider_reports', '[]'],
      ['roamledger_defaults_removed_v1', 'true'],
      ['roamledger_mock_booking_removed_v1', 'true'],
      ['roamledger_budget_default_cleared_v1', 'true'],
      ['other_app_key', 'keep-me'],
    ]);

    clearRoamLedgerLocalStorage({
      removeItem(key: string) {
        store.delete(key);
      },
    });

    for (const key of ROAMLEDGER_STORAGE_KEYS) {
      assert.equal(store.has(key), false, `Expected ${key} to be cleared`);
    }
    assert.equal(store.get('other_app_key'), 'keep-me');
  });
});
