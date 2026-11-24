/** Stable error codes mirrored from backend apps/common/constants.py (SRS §8.4). */
export const ErrorCode = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  AUTHENTICATION_REQUIRED: 'AUTHENTICATION_REQUIRED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  FORBIDDEN_RESOURCE: 'FORBIDDEN_RESOURCE',
  NOT_FOUND: 'NOT_FOUND',
  RATE_LIMITED: 'RATE_LIMITED',
  CONFLICT: 'CONFLICT',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  ACCOUNT_INACTIVE: 'ACCOUNT_INACTIVE',
  TERMS_REQUIRED: 'TERMS_REQUIRED',
  INVALID_PASSWORD: 'INVALID_PASSWORD',
  TOKEN_REVOKED: 'TOKEN_REVOKED',
  PROFILE_NOT_PUBLISHED: 'PROFILE_NOT_PUBLISHED',
  MODEL_VERSION_MISMATCH: 'MODEL_VERSION_MISMATCH',
  INVALID_SECTION_ID: 'INVALID_SECTION_ID',
  PROFILE_VERSION_MISMATCH: 'PROFILE_VERSION_MISMATCH',
  NOTE_TOO_LONG: 'NOTE_TOO_LONG',
  HTML_NOT_ALLOWED: 'HTML_NOT_ALLOWED',
  DUPLICATE_BOOKMARK: 'DUPLICATE_BOOKMARK',
  // Client-side only
  NETWORK_ERROR: 'NETWORK_ERROR',
  SCHEMA_MISMATCH: 'SCHEMA_MISMATCH',
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode] | (string & {});

export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCodeValue;
  readonly details: unknown;

  constructor(status: number, code: ErrorCodeValue, message: string, details: unknown = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field errors from DRF validation (`details.{field}: string[]`), camelCased. */
  fieldErrors(): Record<string, string> {
    if (!this.details || typeof this.details !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(this.details as Record<string, unknown>)) {
      const first = Array.isArray(value) ? value[0] : value;
      if (typeof first === 'string') out[key] = first;
    }
    return out;
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;
