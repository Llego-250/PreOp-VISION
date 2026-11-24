/**
 * In-memory mock database. In the browser it is persisted to localStorage so a
 * page reload keeps the session and study data; tests start from a fresh seed.
 */
import { createSeed, type MockDb } from './data/seed';

const STORAGE_KEY = 'pv.mockdb.v1';
const persistent =
  typeof window !== 'undefined' &&
  typeof window.localStorage !== 'undefined' &&
  import.meta.env.MODE !== 'test';

function fresh(): MockDb {
  return { ...createSeed(), accessTokens: {}, refreshTokens: {} };
}

function load(): MockDb {
  if (!persistent) return fresh();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as MockDb;
  } catch {
    /* corrupted or blocked storage → reseed */
  }
  return fresh();
}

export let db: MockDb = load();

export function persist() {
  if (!persistent) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    /* storage full or blocked — mock data stays in memory */
  }
}

export function resetDb() {
  db = fresh();
  persist();
}

let counter = 0;
export const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(counter += 1).toString(36)}`;
