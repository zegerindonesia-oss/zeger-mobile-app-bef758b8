import { describe, expect, test } from 'bun:test';
import { passwordResetRedirectUrl, isRecoveryLink, canResetPassword } from '../src/lib/password-recovery';

describe('password recovery', () => {
  test('email links always open the official public reset page, not localhost or preview', () => {
    expect(passwordResetRedirectUrl()).toBe('https://flowfnb.flowsstack.com/reset-password');
  });
  test('recovery links are distinct from ordinary sign-in and rejected links', () => {
    expect(isRecoveryLink('#access_token=example&type=recovery')).toBe(true);
    expect(isRecoveryLink('#type=signup')).toBe(false);
    expect(isRecoveryLink('#type=recovery&error_code=otp_expired')).toBe(false);
  });
  test('a reset requires recovery intent and an Auth-server verified user', () => {
    expect(canResetPassword(true, 'verified-user')).toBe(true);
    expect(canResetPassword(true, undefined)).toBe(false);
    expect(canResetPassword(false, 'verified-user')).toBe(false);
  });
});