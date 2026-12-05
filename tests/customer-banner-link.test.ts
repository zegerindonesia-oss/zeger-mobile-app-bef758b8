import { expect, test } from 'bun:test';
import { resolveBannerLink } from '../src/lib/customer-banner-link';

const origin = 'https://member.zegercoffee.com';
test('promo menu opens the menu internally with or without a leading slash', () => {
  expect(resolveBannerLink('menu', origin)).toEqual({ kind: 'internal', view: 'menu' });
  expect(resolveBannerLink('/menu', origin)).toEqual({ kind: 'internal', view: 'menu' });
});
test('Wheels promo opens the rider map, not an order or a booking', () => {
  expect(resolveBannerLink('map', origin)).toEqual({ kind: 'internal', view: 'map' });
  expect(resolveBannerLink('wheels', origin)).toEqual({ kind: 'internal', view: 'map' });
});
test('same-origin customer URL stays in the app', () => {
  expect(resolveBannerLink(`${origin}/customer-app?tab=menu`, origin)).toEqual({ kind: 'internal', view: 'menu' });
});
test('external sites remain external and invalid links do not create blank screens', () => {
  expect(resolveBannerLink('https://www.zegercoffee.com/', origin)).toEqual({ kind: 'external', url: 'https://www.zegercoffee.com/' });
  expect(resolveBannerLink('javascript:alert(1)', origin)).toEqual({ kind: 'none' });
});