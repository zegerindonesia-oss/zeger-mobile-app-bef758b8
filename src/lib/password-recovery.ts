import { PUBLIC_ORIGIN } from './table-qr';

/** Email links must be reachable outside the browser that requested them. */
export const passwordResetRedirectUrl = () => `${PUBLIC_ORIGIN}/reset-password`;

export const isRecoveryLink = (hash: string) => {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return params.get('type') === 'recovery' && !params.has('error') && !params.has('error_code');
};

export const canResetPassword = (recovery: boolean, verifiedUserId: string | undefined) =>
  recovery && Boolean(verifiedUserId);