import { expect, test } from 'bun:test';
import { normalizeReferralConfig } from '../src/lib/customer-referral-config';
test('Ajak Teman uses the Back Office 10 point setting, not 50', () => {
  expect(normalizeReferralConfig({ reward_points: 10, code_prefix: 'ZG-' }).reward_points).toBe(10);
});
test('later Back Office changes remain authoritative', () => {
  expect(normalizeReferralConfig({ reward_points: 20 }).reward_points).toBe(20);
});
test('missing config does not promise an unconfigured 50 point reward', () => {
  expect(normalizeReferralConfig(null).reward_points).toBe(0);
  expect(normalizeReferralConfig({ reward_points: -1 }).reward_points).toBe(0);
});