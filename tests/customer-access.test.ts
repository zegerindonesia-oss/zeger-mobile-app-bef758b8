import { describe, expect, test } from 'bun:test';
import { entryState, validCustomerPin, validAccessCode, intlPhoneDigits } from '../supabase/functions/_shared/customer-access';

describe('Phone-first member entry', () => {
  test('new member continues to create a PIN', () => expect(entryState('register')).toBe('register'));
  test('existing app account continues to enter its PIN', () => expect(entryState('pin')).toBe('pin'));
  test('existing outlet member needs ownership activation, not a name match', () => expect(entryState('activate')).toBe('activate'));
  test('unknown lookup never creates or claims an account', () => expect(entryState(null)).toBe('support'));
  test('PIN is exactly six digits and matches its confirmation', () => {
    expect(validCustomerPin('123456', '123456')).toBe(true);
    for (const [a,b] of [['12345','12345'],['abcdef','abcdef'],['123456','654321'],['1234567','1234567']]) expect(validCustomerPin(a,b)).toBe(false);
  });
  test('a phone number or member name is not an activation code', () => {
    expect(validAccessCode('A1B2C3D4')).toBe(true);
    expect(validAccessCode('a1b2c3d4')).toBe(true);
    expect(validAccessCode('08123456789')).toBe(false);
    expect(validAccessCode('Budi')).toBe(false);
  });
  test('local and international Indonesian numbers resolve to the same credential', () => {
    expect(intlPhoneDigits('62','081234567890')).toBe('6281234567890');
    expect(intlPhoneDigits('62','+62 812-3456-7890')).toBe('6281234567890');
    expect(intlPhoneDigits('62','81234567890')).toBe('6281234567890');
    expect(intlPhoneDigits('62','1234')).toBeNull();
  });
});