export const CUSTOMER_PUBLIC_ORIGIN = 'https://member.zegercoffee.com';

export function realRecoveryEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /@(member\.zegercoffee\.com|app\.local|example\.(com|org|net))$/.test(email)) return null;
  return email;
}

export function customerPinRedirect(phone: string): string {
  return `${CUSTOMER_PUBLIC_ORIGIN}/reset-pin?phone=${encodeURIComponent(phone)}`;
}

/** Only a recent, server-verified email OTP/recovery session can replace a forgotten PIN. */
export function hasRecentEmailProof(claims: { amr?: unknown }, now: number): boolean {
  if (!Array.isArray(claims.amr)) return false;
  return claims.amr.some((proof: { method?: string; timestamp?: number }) => proof?.method === 'otp' &&
    typeof proof.timestamp === 'number' && proof.timestamp <= now && now - proof.timestamp <= 15 * 60);
}

export function emailMatchesAccount(requested: unknown, stored: unknown) {
  const a = realRecoveryEmail(requested);
  return a !== null && a === realRecoveryEmail(stored);
}