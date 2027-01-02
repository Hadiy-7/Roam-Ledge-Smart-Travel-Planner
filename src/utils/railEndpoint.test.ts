import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  doesStationDifferFromTripPlace,
  normalizeRailPlaceText,
  resolveRailEndpoint,
} from './railEndpoint.ts';

describe('railEndpoint resolution', () => {
  it('normalizes whitespace and case', () => {
    assert.equal(normalizeRailPlaceText('  Thrissur   Jn  '), 'thrissur jn');
  });

  it('auto-resolves ONLY when exactly one candidate matches code or name exactly', () => {
    const exactName = resolveRailEndpoint('  thrissur ', [
      { code: 'TCR', name: 'Thrissur', state: 'Kerala' },
      { code: 'TCRS', name: 'Thrissur South', state: 'Kerala' },
    ]);
    assert.equal(exactName.status, 'auto_resolved');
    assert.equal(exactName.station?.code, 'TCR');

    const exactCode = resolveRailEndpoint('ers', [
      { code: 'ERS', name: 'Ernakulam Junction', state: 'Kerala' },
      { code: 'ERN', name: 'Ernakulam Town', state: 'Kerala' },
    ]);
    assert.equal(exactCode.status, 'auto_resolved');
    assert.equal(exactCode.station?.code, 'ERS');
  });

  it('requires explicit selection for prefix, substring, fuzzy, or ambiguous candidates', () => {
    const prefixOnly = resolveRailEndpoint('Ernakulam', [
      { code: 'ERS', name: 'Ernakulam Junction' },
      { code: 'ERN', name: 'Ernakulam Town' },
    ]);
    assert.equal(prefixOnly.status, 'ambiguous');
    assert.equal(prefixOnly.station, null);
    assert.equal(prefixOnly.candidates.length, 2);

    const singleNonExact = resolveRailEndpoint('Kochi', [
      { code: 'ERS', name: 'Ernakulam Junction' },
    ]);
    assert.equal(singleNonExact.status, 'ambiguous');
    assert.equal(singleNonExact.station, null);

    const duplicateExact = resolveRailEndpoint('Central', [
      { code: 'MAS', name: 'Central' },
      { code: 'BCT', name: 'Central' },
    ]);
    assert.equal(duplicateExact.status, 'ambiguous');
    assert.equal(duplicateExact.station, null);
  });

  it('handles empty queries, zero matches, and duplicate codes safely', () => {
    assert.equal(resolveRailEndpoint('   ', []).status, 'empty');
    assert.equal(resolveRailEndpoint('Munnar', []).status, 'no_match');

    const deduped = resolveRailEndpoint('Thrissur', [
      { code: 'tcr', name: 'Thrissur' },
      { code: 'TCR', name: 'Thrissur' },
    ]);
    assert.equal(deduped.status, 'auto_resolved');
    assert.equal(deduped.candidates.length, 1);
  });

  it('flags when a manually selected station differs from the trip endpoint text', () => {
    assert.equal(doesStationDifferFromTripPlace({ code: 'TCR', name: 'Thrissur' }, 'Thrissur'), false);
    assert.equal(doesStationDifferFromTripPlace({ code: 'TCR', name: 'Thrissur' }, 'tcr'), false);
    assert.equal(doesStationDifferFromTripPlace({ code: 'ERS', name: 'Ernakulam Junction' }, 'Kochi'), true);
  });
});
