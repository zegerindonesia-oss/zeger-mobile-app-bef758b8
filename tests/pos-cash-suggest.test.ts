import { describe, it, expect } from 'bun:test';
import { suggestCash } from '../src/components/pos/POSPayment';

describe('suggestCash', () => {
  it('105rb → 110rb, 120rb, 150rb, 200rb', () => expect(suggestCash(105000)).toEqual([110000, 120000, 150000, 200000, 500000]));
  it('73rb starts 75rb, 80rb', () => expect(suggestCash(73000).slice(0, 2)).toEqual([75000, 80000]));
  it('max 5 options', () => expect(suggestCash(12500).length).toBeLessThanOrEqual(5));
});
