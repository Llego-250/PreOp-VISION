import type { z } from 'zod';
import { camelizeKeys, snakeizeKeys, snakeKey } from './case';
import { ApiError, ErrorCode } from './errors';
import { tokenStore } from './tokens';

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

type Query = Record<string, string | number | boolean | null | undefined | string[]>;

export interface RequestOptions<S extends z.ZodType> {
  query?: Query;
  body?: unknown;
  schema?: S;
  /** Attach the bearer token and retry once after refreshing on 401. Default true. */
  auth?: boolean;
  signal?: AbortSignal;
}

type SessionListener = () => void;
const sessionExpiredListeners = new Set<SessionListener>();

/** Subscribe to "refresh failed — user must sign in again". */
export function onSessionExpired(listener: SessionListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

function buildUrl(path: string, query?: Query): string {
  const url = `${API_BASE_URL}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    const name = snakeKey(key);
    if (Array.isArray(value)) value.forEach((item) => params.append(name, item));
    else params.set(name, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function toApiError(response: Response): Promise<ApiError> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    /* non-JSON error body */
  }
  const envelope = (
    payload as { error?: { code?: string; message?: string; details?: unknown } } | null
  )?.error;
  return new ApiError(
    response.status,
    envelope?.code ??
      (response.status === 401 ? ErrorCode.AUTHENTICATION_REQUIRED : `HTTP_${response.status}`),
    envelope?.message ?? response.statusText ?? 'Request failed',
    camelizeKeys(envelope?.details ?? {}),
  );
}

let refreshInFlight: Promise<boolean> | null = null;

/** Single-flight refresh: concurrent 401s share one rotation request. */
export function refreshAccessToken(): Promise<boolean> {
  const refresh = tokenStore.getRefresh();
  if (!refresh) return Promise.resolve(false);
  refreshInFlight ??= fetch(buildUrl('/auth/token/refresh/'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ refresh }),
  })
    .then(async (response) => {
      if (!response.ok) return false;
      const data = (await response.json()) as { access: string; refresh?: string };
      tokenStore.set({ access: data.access, refresh: data.refresh ?? refresh });
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

async function send(
  method: string,
  path: string,
  options: RequestOptions<z.ZodType>,
  retried: boolean,
): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const auth = options.auth ?? true;
  const access = tokenStore.getAccess();
  if (auth && access) headers.Authorization = `Bearer ${access}`;
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(snakeizeKeys(options.body));
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body,
      signal: options.signal,
      credentials: 'same-origin',
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, ErrorCode.NETWORK_ERROR, 'Network unavailable');
  }

  if (response.status === 401 && auth && !retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return send(method, path, options, true);
    tokenStore.clear();
    sessionExpiredListeners.forEach((listener) => listener());
  }
  return response;
}

export async function request<S extends z.ZodType>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: RequestOptions<S> = {},
): Promise<z.output<S>> {
  const response = await send(method, path, options, false);
  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as z.output<S>;

  const data = camelizeKeys(await response.json());
  if (!options.schema) return data as z.output<S>;
  const parsed = options.schema.safeParse(data);
  if (!parsed.success) {
    // Never log payloads (they may contain note text) — only the failing path.
    console.error(
      `[api] ${method} ${path} response did not match schema`,
      parsed.error.issues.map((i) => i.path.join('.')),
    );
    throw new ApiError(
      response.status,
      ErrorCode.SCHEMA_MISMATCH,
      'Unexpected response from server',
    );
  }
  return parsed.data;
}

export const http = {
  get: <S extends z.ZodType>(path: string, options?: RequestOptions<S>) =>
    request('GET', path, options),
  post: <S extends z.ZodType>(path: string, options?: RequestOptions<S>) =>
    request('POST', path, options),
  put: <S extends z.ZodType>(path: string, options?: RequestOptions<S>) =>
    request('PUT', path, options),
  patch: <S extends z.ZodType>(path: string, options?: RequestOptions<S>) =>
    request('PATCH', path, options),
  delete: <S extends z.ZodType>(path: string, options?: RequestOptions<S>) =>
    request('DELETE', path, options),
};
