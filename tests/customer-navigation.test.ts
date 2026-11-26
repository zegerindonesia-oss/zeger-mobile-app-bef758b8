import { describe, expect, test } from 'bun:test';
import { customerNavigationDepth, customerViewFromLink, nextCustomerNavigation } from '../src/lib/customer-navigation';

describe('Customer previous screen', () => {
  test('profile to subscription keeps one back step, not a hardcoded home jump', () => {
    const profile = nextCustomerNavigation(null, 'profile');
    const subscription = nextCustomerNavigation(profile, 'subscription');
    expect(profile.cxView).toBe('profile');
    expect(subscription.cxDepth).toBe(2);
  });
  test('fallback replacement never grows history or reopens an obsolete panel', () => {
    expect(nextCustomerNavigation({ cxDepth: 3, cxPanels: { account: 'pin' } }, 'orders', true)).toEqual({ cxView: 'orders', cxDepth: 3, cxPanels: {} });
  });
  test('a directly opened order link falls back to the orders list', () => {
    expect(customerViewFromLink('order-detail', 'home', 'home')).toBe('orders');
    expect(customerViewFromLink('tracking', undefined, 'home')).toBe('orders');
    expect(customerNavigationDepth(null)).toBe(0);
  });
  test('leaving tracking restores the chosen page instead of forcing orders', () => {
    expect(customerViewFromLink(null, 'profile', 'home')).toBe('profile');
  });
});