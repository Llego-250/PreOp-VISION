import { ErrorCode, isApiError } from '@/api/errors';

const KNOWN = [
  ErrorCode.INVALID_CREDENTIALS,
  ErrorCode.ACCOUNT_LOCKED,
  ErrorCode.ACCOUNT_INACTIVE,
  ErrorCode.RATE_LIMITED,
  ErrorCode.NETWORK_ERROR,
  ErrorCode.TERMS_REQUIRED,
  'ROLE_NOT_SELF_ASSIGNABLE',
  ErrorCode.VALIDATION_ERROR,
] as const;

export type AuthErrorKey = `errors.${(typeof KNOWN)[number] | 'generic'}`;

/** Map an API failure to a stable, user-facing message key in the `auth` namespace (TC-02). */
export function authErrorKey(error: unknown): AuthErrorKey {
  if (isApiError(error) && (KNOWN as readonly string[]).includes(error.code)) {
    return `errors.${error.code as (typeof KNOWN)[number]}`;
  }
  return 'errors.generic';
}
