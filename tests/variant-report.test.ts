import { describe, it, expect } from 'bun:test';
import { addonPriceMap, parseLineModifiers } from '../src/lib/variant-report';
describe('variant report', () => {
  it('parses modifiers before free note', () => {
    expect(parseLineModifiers('Normal Ice, Normal • tanpa sedotan')).toEqual(['Normal Ice', 'Normal']);
  });
  it('prices Telur add-on at 5000', () => {
    const m = addonPriceMap([{ name: 'Topping', options: [{ name: 'Telur Kampung (Rebus)', price: 5000 }] }]);
    expect(m.get('telur kampung (rebus)')?.price).toBe(5000);
  });
});
