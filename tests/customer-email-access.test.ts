import { describe, expect, test } from 'bun:test';
import { customerPinRedirect, emailMatchesAccount, hasRecentEmailProof, realRecoveryEmail } from '../supabase/functions/_shared/customer-email-access';

describe('Free email PIN recovery', () => {
  test('only the email already associated with the account can receive recovery', () => {
    expect(emailMatchesAccount('Member@Gmail.com', 'member@gmail.com')).toBe(true);
    expect(emailMatchesAccount('other@gmail.com', 'member@gmail.com')).toBe(false);
    expect(emailMatchesAccount('', '')).toBe(false);
  });
  test('synthetic phone credentials are never treated as deliverable recovery email', () => {
    expect(realRecoveryEmail('628123456789@member.zegercoffee.com')).toBeNull();
    expect(realRecoveryEmail('member@gmail.com')).toBe('member@gmail.com');
  });
  test('normal password login cannot authorize a forgotten-PIN replacement', () => {
    expect(hasRecentEmailProof({ amr: [{ method: 'password', timestamp: 1000 }] }, 1100)).toBe(false);
    expect(hasRecentEmailProof({}, 1100)).toBe(false);
  });
  test('email verification expires after 15 minutes and rejects future proof', () => {
    expect(hasRecentEmailProof({ amr: [{ method: 'otp', timestamp: 1000 }] }, 1900)).toBe(true);
    expect(hasRecentEmailProof({ amr: [{ method: 'otp', timestamp: 1000 }] }, 1901)).toBe(false);
    expect(hasRecentEmailProof({ amr: [{ method: 'otp', timestamp: 2000 }] }, 1900)).toBe(false);
  });
  test('email links use the published member origin, never the preview origin', () => {
    expect(customerPinRedirect('628123456789')).toBe('https://member.zegercoffee.com/reset-pin?phone=628123456789');
  });
});