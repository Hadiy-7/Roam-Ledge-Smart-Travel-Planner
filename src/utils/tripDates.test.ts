import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeTripPlan } from '../data/tripData.ts';
import { swapTripEndpoints } from './location.ts';
import {
  applyTripDateChange,
  formatRoomsLabel,
  formatStaySummaryLabel,
  isSameDayTrip,
  parseRoomsInput,
} from './tripDates.ts';

describe('tripDates helpers', () => {
  it('detects same-day trips only for valid matching ISO dates', () => {
    assert.equal(isSameDayTrip('2026-08-10', '2026-08-10'), true);
    assert.equal(isSameDayTrip('2026-08-10', '2026-08-11'), false);
    assert.equal(isSameDayTrip('', ''), false);
    assert.equal(isSameDayTrip('2026-02-30', '2026-02-30'), false);
  });

  it('preserves explicit 0 rooms and clamps bounds cleanly', () => {
    assert.equal(parseRoomsInput(0), 0);
    assert.equal(parseRoomsInput('0'), 0);
    assert.equal(parseRoomsInput(''), 1);
    assert.equal(parseRoomsInput('', 0), 0);
    assert.equal(parseRoomsInput(-3), 0);
    assert.equal(parseRoomsInput(99), 10);
    assert.equal(parseRoomsInput('abc', 2), 2);
  });

  it('formats room and stay summaries honestly', () => {
    assert.equal(formatRoomsLabel(0), '0 rooms');
    assert.equal(formatRoomsLabel(1), '1 room');
    assert.equal(formatRoomsLabel(3), '3 rooms');
    assert.equal(formatStaySummaryLabel(0, 0, true), 'Day trip · no stay');
    assert.equal(formatStaySummaryLabel(0, 1, false), 'No stay (0 nights)');
    assert.equal(formatStaySummaryLabel(2, 0, false), '2 nights · 0 rooms');
  });

  it('transitions multi-day -> same-day -> multi-day while remembering explicit 0 rooms', () => {
    const startPositive = {
      departureDate: '2026-09-10',
      returnDate: '2026-09-12',
      checkIn: '2026-09-10',
      checkOut: '2026-09-12',
      rooms: 2,
      roomsBeforeSameDay: null,
    };
    const toSameDay = applyTripDateChange(startPositive, '2026-09-10', '2026-09-10');
    assert.equal(toSameDay.checkIn, '');
    assert.equal(toSameDay.checkOut, '');
    assert.equal(toSameDay.rooms, 0);
    assert.equal(toSameDay.roomsBeforeSameDay, 2);

    const backMultiDay = applyTripDateChange(toSameDay, '2026-09-10', '2026-09-13');
    assert.equal(backMultiDay.checkIn, '2026-09-10');
    assert.equal(backMultiDay.checkOut, '2026-09-13');
    assert.equal(backMultiDay.rooms, 2);
    assert.equal(backMultiDay.roomsBeforeSameDay, null);

    // Explicit 0 before same-day stays 0 when returning to multi-day
    const startZero = { ...startPositive, rooms: 0 };
    const zeroSameDay = applyTripDateChange(startZero, '2026-09-10', '2026-09-10');
    assert.equal(zeroSameDay.rooms, 0);
    const zeroBack = applyTripDateChange(zeroSameDay, '2026-09-10', '2026-09-14');
    assert.equal(zeroBack.rooms, 0);
  });

  it('loads and swaps legacy trip plans with optional hub and bus-stop fields cleanly', () => {
    const legacy = normalizeTripPlan({
      id: 'legacy-hub',
      origin: 'Kochi',
      originHub: 'ERS',
      originBusStop: 'Vyttila',
      dest: 'Thrissur',
      destHub: 'TCR',
      destBusStop: 'Sakthan',
      departureDate: '2026-09-10',
      returnDate: '2026-09-12',
      rooms: 0,
    });
    assert.equal(legacy.rooms, 0);
    assert.equal(legacy.originHub, 'ERS');
    const swapped = swapTripEndpoints(legacy);
    assert.equal(swapped.origin, 'Thrissur');
    assert.equal(swapped.originHub, 'TCR');
    assert.equal(swapped.dest, 'Kochi');
    assert.equal(swapped.destHub, 'ERS');

    // New plans omit legacy fields altogether
    const modern = normalizeTripPlan({
      id: 'modern-plan',
      origin: 'Kochi',
      dest: 'Munnar',
      departureDate: '2026-09-10',
      returnDate: '2026-09-12',
    });
    assert.equal(modern.originHub, undefined);
    assert.equal(modern.originBusStop, undefined);
    const modernSwapped = swapTripEndpoints({
      origin: modern.origin,
      originLocation: null,
      dest: modern.dest,
      destLocation: null,
    });
    assert.equal(modernSwapped.origin, 'Munnar');
    assert.equal('originHub' in modernSwapped, false);
  });
});
