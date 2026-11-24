/**
 * The Django API speaks snake_case (DRF default); the app uses camelCase.
 * Keys are converted at the HTTP boundary only. Values (anatomy IDs etc.) are
 * never touched, and the API never uses anatomy IDs as object keys.
 */
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const toCamel = (key: string) => key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const toSnake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype
  );
}

function convertKeys(value: unknown, convert: (key: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => convertKeys(item, convert));
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [convert(key), convertKeys(inner, convert)]),
    );
  }
  return value;
}

export const camelizeKeys = <T = unknown>(value: unknown): T => convertKeys(value, toCamel) as T;
export const snakeizeKeys = (value: unknown): Json => convertKeys(value, toSnake) as Json;
export const snakeKey = toSnake;
