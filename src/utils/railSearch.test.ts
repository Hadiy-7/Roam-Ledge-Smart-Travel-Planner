import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildRailStatus, validateUpstreamBaseUrl } from '../server/railAdapter.ts';
import type {
  RailConnectionItinerary,
  RailStation,
  RailTrainSchedule,
} from '../types/rail.ts';
import {
  filterAndPaginateTrains,
  findDirectTrainsFromTimetables,
  formatDurationMinutes,
  resolveExactStation,
  searchStationsByQuery,
  validateConnectionItineraries,
} from './railSearch.ts';

/**
 * NOTE: The station and timetable records below exist ONLY inside this unit test file
 * to verify dynamic search, ordering, multi-day duration, operating-day, connection,
 * filtering, and pagination logic across unrelated Indian regions (including Thrissur TCR).
 * Zero test schedules are imported into or served by the application.
 */
const TEST_DIRECTORY: RailStation[] = [
  { code: 'TCR', name: 'Thrissur', state: 'Kerala', zone: 'SR' },
  { code: 'ERS', name: 'Ernakulam Jn', state: 'Kerala', zone: 'SR' },
  { code: 'ERN', name: 'Ernakulam Town', state: 'Kerala', zone: 'SR' },
  { code: 'TVC', name: 'Thiruvananthapuram Central', state: 'Kerala', zone: 'SR' },
  { code: 'NDLS', name: 'New Delhi', state: 'Delhi', zone: 'NR' },
  { code: 'CSMT', name: 'Mumbai CSMT', state: 'Maharashtra', zone: 'CR' },
  { code: 'ADI', name: 'Ahmedabad Jn', state: 'Gujarat', zone: 'WR' },
  { code: 'HWH', name: 'Howrah Jn', state: 'West Bengal', zone: 'ER' },
  { code: 'GHY', name: 'Guwahati', state: 'Assam', zone: 'NFR' },
];

const TEST_TIMETABLES: RailTrainSchedule[] = [
  // South (Kerala) -> North (Delhi) multi-day crossing, Tue/Thu/Sat from TVC
  {
    trainNumber: 'TEST-S2N',
    trainName: 'Synthetic Kerala-Delhi Exp',
    trainType: 'Superfast',
    runsOnDays: ['Tue', 'Thu', 'Sat'],
    classes: ['2A', '3A', 'SL'],
    stops: [
      { stationCode: 'TVC', stationName: 'Thiruvananthapuram Central', arrivalTime: null, departureTime: '18:00', dayOffset: 0, distanceKm: 0 },
      { stationCode: 'ERS', stationName: 'Ernakulam Jn', arrivalTime: '21:50', departureTime: '22:00', dayOffset: 0, distanceKm: 220 },
      { stationCode: 'TCR', stationName: 'Thrissur', arrivalTime: '23:10', departureTime: '23:15', dayOffset: 0, distanceKm: 294 },
      { stationCode: 'NDLS', stationName: 'New Delhi', arrivalTime: '13:15', departureTime: null, dayOffset: 2, distanceKm: 3032 },
    ],
    sourceName: 'Test Feed',
    sourceUrl: 'https://example.org/timetable',
    checkedAt: '2026-08-01T10:00:00.000Z',
  },
  // Reverse direction North -> South (must NOT match TCR -> NDLS)
  {
    trainNumber: 'TEST-N2S',
    trainName: 'Synthetic Delhi-Kerala Exp',
    trainType: 'Superfast',
    runsOnDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    classes: ['2A', '3A', 'SL'],
    stops: [
      { stationCode: 'NDLS', stationName: 'New Delhi', arrivalTime: null, departureTime: '10:00', dayOffset: 0, distanceKm: 0 },
      { stationCode: 'TCR', stationName: 'Thrissur', arrivalTime: '23:00', departureTime: '23:05', dayOffset: 1, distanceKm: 2738 },
      { stationCode: 'ERS', stationName: 'Ernakulam Jn', arrivalTime: '00:25', departureTime: null, dayOffset: 2, distanceKm: 2812 },
    ],
    sourceName: 'Test Feed',
    sourceUrl: 'https://example.org/timetable',
    checkedAt: '2026-08-01T10:00:00.000Z',
  },
  // Regional Kerala TCR -> ERS morning Intercity
  {
    trainNumber: 'TEST-IC',
    trainName: 'Synthetic Malabar Intercity',
    trainType: 'Intercity',
    runsOnDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    classes: ['CC', '2S'],
    stops: [
      { stationCode: 'TCR', stationName: 'Thrissur', arrivalTime: null, departureTime: '07:15', dayOffset: 0, distanceKm: 0 },
      { stationCode: 'ERN', stationName: 'Ernakulam Town', arrivalTime: '08:30', departureTime: '08:32', dayOffset: 0, distanceKm: 72 },
      { stationCode: 'ERS', stationName: 'Ernakulam Jn', arrivalTime: '08:45', departureTime: null, dayOffset: 0, distanceKm: 74 },
    ],
    fareAvailability: [
      {
        classCode: 'CC',
        quota: 'GN',
        status: 'Available',
        availabilityLabel: 'Available (provider test)',
        fareTotal: 280,
        taxesAndFees: 15,
        checkedAt: '2026-08-01T09:55:00.000Z',
        expiresAt: '2026-08-01T10:30:00.000Z',
      },
    ],
    sourceName: 'Test Feed',
    sourceUrl: 'https://example.org/timetable',
    checkedAt: '2026-08-01T10:00:00.000Z',
  },
  // West region: CSMT -> ADI
  {
    trainNumber: 'TEST-WEST',
    trainName: 'Synthetic West Express',
    trainType: 'Vande Bharat',
    runsOnDays: ['Mon', 'Tue', 'Wed', 'Fri', 'Sat', 'Sun'],
    classes: ['CC', 'EC'],
    stops: [
      { stationCode: 'CSMT', stationName: 'Mumbai CSMT', arrivalTime: null, departureTime: '06:00', dayOffset: 0, distanceKm: 0 },
      { stationCode: 'ADI', stationName: 'Ahmedabad Jn', arrivalTime: '11:30', departureTime: null, dayOffset: 0, distanceKm: 491 },
    ],
    sourceName: 'Test Feed',
    sourceUrl: 'https://example.org/timetable',
    checkedAt: '2026-08-01T10:00:00.000Z',
  },
  // East -> Northeast: HWH -> GHY
  {
    trainNumber: 'TEST-ENE',
    trainName: 'Synthetic East-NE Mail',
    trainType: 'Mail / Express',
    runsOnDays: ['Mon', 'Wed', 'Fri'],
    classes: ['2A', '3A', 'SL'],
    stops: [
      { stationCode: 'HWH', stationName: 'Howrah Jn', arrivalTime: null, departureTime: '15:55', dayOffset: 0, distanceKm: 0 },
      { stationCode: 'GHY', stationName: 'Guwahati', arrivalTime: '09:30', departureTime: null, dayOffset: 1, distanceKm: 989 },
    ],
    sourceName: 'Test Feed',
    sourceUrl: 'https://example.org/timetable',
    checkedAt: '2026-08-01T10:00:00.000Z',
  },
];

describe('exact station directory search (no silent substitution)', () => {
  it('prioritizes exact station code TCR and never confuses ERS with ERN', () => {
    const matches = searchStationsByQuery(TEST_DIRECTORY, 'TCR');
    assert.equal(matches[0].code, 'TCR');
    assert.equal(resolveExactStation(TEST_DIRECTORY, 'TCR')?.name, 'Thrissur');
    assert.equal(resolveExactStation(TEST_DIRECTORY, 'ERS')?.name, 'Ernakulam Jn');
    assert.equal(resolveExactStation(TEST_DIRECTORY, 'ERN')?.name, 'Ernakulam Town');
  });

  it('returns null for unknown station codes rather than substituting a nearby station', () => {
    assert.equal(resolveExactStation(TEST_DIRECTORY, 'ZZZ'), null);
    assert.equal(resolveExactStation(TEST_DIRECTORY, 'Unknown Town'), null);
  });
});

describe('dynamic nationwide timetable search across unrelated regions', () => {
  const now = Date.parse('2026-08-01T10:00:00.000Z');

  it('finds Thrissur (TCR) -> Ernakulam Jn (ERS) dynamically including overnight reverse leg', () => {
    const res = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'TCR', 'ERS', '2026-08-04', 'CC', 'GN', now);
    // Should include TEST-IC (07:15 -> 08:45, 90m) and TEST-N2S (23:05 -> 00:25+1, 80m)
    assert.equal(res.length, 2);
    assert.equal(res[0].trainNumber, 'TEST-IC');
    assert.equal(res[0].durationMinutes, 90);
    assert.equal(res[0].selectedClassAvailability.status, 'Available');
    assert.equal(res[0].selectedClassAvailability.fareTotal, 280);
    assert.equal(res[1].trainNumber, 'TEST-N2S');
    assert.equal(res[1].arrivalDayOffset, 1);
    assert.equal(res[1].durationMinutes, 80);
    assert.equal(res[1].selectedClassAvailability.status, 'Not checked');
  });

  it('finds Thrissur (TCR) -> New Delhi (NDLS) multi-day and rejects reverse NDLS -> TCR train', () => {
    // 2026-08-04 is Tuesday (runs)
    const tue = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'TCR', 'NDLS', '2026-08-04', '3A', 'GN', now);
    assert.equal(tue.length, 1);
    assert.equal(tue[0].trainNumber, 'TEST-S2N');
    assert.equal(tue[0].operatesOnDate, true);
    assert.equal(tue[0].arrivalDayOffset, 2);
    assert.equal(tue[0].arrivalDate, '2026-08-06');
    assert.equal(formatDurationMinutes(tue[0].durationMinutes), '38h');
    assert.equal(tue[0].selectedClassAvailability.status, 'Not checked');
    assert.equal(tue[0].selectedClassAvailability.fareTotal, null);

    // 2026-08-05 is Wednesday (does not run)
    const wed = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'TCR', 'NDLS', '2026-08-05', '3A', 'GN', now);
    assert.equal(wed.length, 1);
    assert.equal(wed[0].operatesOnDate, false);
  });

  it('handles unrelated West (CSMT -> ADI) and East-Northeast (HWH -> GHY) corridors', () => {
    const west = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'CSMT', 'ADI', '2026-08-04', 'EC', 'GN', now);
    assert.equal(west.length, 1);
    assert.equal(west[0].trainType, 'Vande Bharat');
    assert.equal(west[0].distanceKm, 491);

    const ene = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'HWH', 'GHY', '2026-08-05', 'SL', 'GN', now);
    assert.equal(ene.length, 1);
    assert.equal(ene[0].operatesOnDate, true);
    assert.equal(ene[0].arrivalDayOffset, 1);
  });

  it('returns zero direct trains for unconnected TCR -> GHY without inventing a route', () => {
    const empty = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'TCR', 'GHY', '2026-08-04', 'SL', 'GN', now);
    assert.equal(empty.length, 0);
  });

  it('marks expired fare/availability responses as Stale', () => {
    const later = Date.parse('2026-08-01T11:00:00.000Z');
    const res = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'TCR', 'ERS', '2026-08-04', 'CC', 'GN', later);
    const ic = res.find((r) => r.trainNumber === 'TEST-IC')!;
    assert.equal(ic.selectedClassAvailability.status, 'Stale');
  });
});

describe('connections, filters, and pagination', () => {
  it('accepts only provider-verified continuous connections', () => {
    const valid: RailConnectionItinerary = {
      kind: 'connecting',
      id: 'c-1',
      originStation: { code: 'TCR', name: 'Thrissur' },
      destStation: { code: 'GHY', name: 'Guwahati' },
      transferStation: { code: 'HWH', name: 'Howrah Jn' },
      transferMinutes: 120,
      totalDurationMinutes: 3000,
      departureDate: '2026-08-04',
      departureTime: '08:00',
      arrivalDate: '2026-08-06',
      arrivalTime: '10:00',
      legs: [
        {
          trainNumber: 'L1',
          trainName: 'Leg 1',
          trainType: 'Superfast',
          fromStation: { code: 'TCR', name: 'Thrissur' },
          toStation: { code: 'HWH', name: 'Howrah Jn' },
          departureDate: '2026-08-04',
          departureTime: '08:00',
          arrivalDate: '2026-08-05',
          arrivalTime: '16:00',
          durationMinutes: 1920,
          classes: ['SL', '3A'],
          operatesOnDate: true,
          availability: {
            classCode: 'SL',
            quota: 'GN',
            status: 'Not checked',
            availabilityLabel: 'Not checked',
            fareTotal: null,
            taxesAndFees: null,
            checkedAt: null,
            expiresAt: null,
          },
        },
        {
          trainNumber: 'L2',
          trainName: 'Leg 2',
          trainType: 'Mail / Express',
          fromStation: { code: 'HWH', name: 'Howrah Jn' },
          toStation: { code: 'GHY', name: 'Guwahati' },
          departureDate: '2026-08-05',
          departureTime: '18:00',
          arrivalDate: '2026-08-06',
          arrivalTime: '10:00',
          durationMinutes: 960,
          classes: ['SL', '3A'],
          operatesOnDate: true,
          availability: {
            classCode: 'SL',
            quota: 'GN',
            status: 'Not checked',
            availabilityLabel: 'Not checked',
            fareTotal: null,
            taxesAndFees: null,
            checkedAt: null,
            expiresAt: null,
          },
        },
      ],
      combinedClasses: ['SL', '3A'],
      sourceName: 'Test Provider',
      sourceUrl: 'https://example.org',
      checkedAt: '2026-08-01T10:00:00.000Z',
      providerVerified: true,
    };
    const unverified = { ...valid, id: 'c-2', providerVerified: false };
    const brokenTransfer = {
      ...valid,
      id: 'c-3',
      legs: [
        valid.legs[0],
        { ...valid.legs[1], fromStation: { code: 'NDLS', name: 'New Delhi' } },
      ] as RailConnectionItinerary['legs'],
    };

    const filtered = validateConnectionItineraries([valid, unverified, brokenTransfer], 'TCR', 'GHY');
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, 'c-1');
  });

  it('filters by departure window, duration, train type, class, journey kind, and paginates', () => {
    const direct = findDirectTrainsFromTimetables(TEST_TIMETABLES, 'TCR', 'ERS', '2026-08-04', 'all', 'GN');
    const page1 = filterAndPaginateTrains(
      direct,
      [],
      {
        departureWindow: 'morning',
        maxDurationHours: 2,
        trainType: 'Intercity',
        classCode: 'CC',
        journeyKind: 'direct',
        sortBy: 'duration',
        onlyOperatingOnDate: true,
      },
      1,
      1
    );
    assert.equal(page1.totalItems, 1);
    assert.equal(page1.items[0].kind, 'direct');

    const paginated = filterAndPaginateTrains(
      direct,
      [],
      {
        departureWindow: 'all',
        maxDurationHours: null,
        trainType: 'all',
        classCode: 'all',
        journeyKind: 'direct',
        sortBy: 'duration',
        onlyOperatingOnDate: true,
      },
      2,
      1
    );
    assert.equal(paginated.totalItems, 2);
    assert.equal(paginated.totalPages, 2);
    assert.equal(paginated.page, 2);
    assert.equal(paginated.items.length, 1);
  });
});

describe('server rail adapter security & honest coverage', () => {
  it('blocks SSRF/private/http upstream URLs and reports not_connected without env secrets', () => {
    assert.equal(validateUpstreamBaseUrl('http://api.example.com'), null);
    assert.equal(validateUpstreamBaseUrl('https://127.0.0.1/api'), null);
    assert.equal(validateUpstreamBaseUrl('https://localhost:8080/api'), null);
    assert.equal(validateUpstreamBaseUrl('https://169.254.169.254/latest'), null);
    assert.equal(validateUpstreamBaseUrl('https://10.0.0.5/api'), null);
    assert.equal(validateUpstreamBaseUrl('https://rail-partner.example.com/v1/'), 'https://rail-partner.example.com/v1');

    const status = buildRailStatus({});
    assert.equal(status.state, 'not_connected');
    assert.equal(status.coverage.isNationwide, false);
  });
});
