/**
 * Mock data layer for the PromptQL frontend.
 *
 * This file is the single source of truth for mock auth state and seed
 * datasets. When the real auth API is wired up (Person B), replace the
 * exports here — every consumer already imports from this file.
 *
 * HOW TO TEST BOTH PATHS:
 *   • User WITH datasets  → set  MOCK_CURRENT_USER = MOCK_USERS.returning
 *   • User with NO datasets → set  MOCK_CURRENT_USER = MOCK_USERS.brand_new
 */

// ─── Dataset type (re-exported so the rest of the app can import from one place)
export interface MockDataset {
  id: string;
  name: string;
  type: string;                                       // human-readable label
  format: 'csv' | 'sql' | 'nosql' | 'postgresql' | 'parquet' | 'mysql';
  status: 'ready' | 'processing';
  createdAt: string;                                  // ISO date string
}

// ─── User type
export interface MockUser {
  id: string;
  name: string;
  email: string;
  datasetIds: string[];                               // IDs of datasets this user owns
}

// ─── Seed datasets ────────────────────────────────────────────────────────
// Empty by default — real first-time-user state.
// To test the "returning user" path, add entries here and add their IDs
// to MOCK_USERS.returning.datasetIds below.
export const SEED_DATASETS: MockDataset[] = [];

// ─── Two mock user profiles ───────────────────────────────────────────────
export const MOCK_USERS = {
  /** A returning user — add seed dataset IDs here to test the "has datasets" path */
  returning: {
    id: 'user_returning_001',
    name: 'Sifty',
    email: 'sifty@promptql.dev',
    datasetIds: [] as string[],   // populate with SEED_DATASETS ids to test returning path
  } satisfies MockUser,

  /** A brand-new user with zero datasets */
  brand_new: {
    id: 'user_new_001',
    name: 'New User',
    email: 'newuser@promptql.dev',
    datasetIds: [],
  } satisfies MockUser,
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 🔀  TOGGLE to switch test paths:
export const MOCK_CURRENT_USER: MockUser = MOCK_USERS.brand_new;
// export const MOCK_CURRENT_USER: MockUser = MOCK_USERS.returning;

// ─── Helpers ──────────────────────────────────────────────────────────────

/** Returns the seed datasets that belong to the given user. */
export function getUserDatasets(user: MockUser): MockDataset[] {
  return SEED_DATASETS.filter((d) => user.datasetIds.includes(d.id));
}

/** Returns a single dataset by ID (seed or localStorage). */
export function getDatasetById(id: string): MockDataset | undefined {
  return SEED_DATASETS.find((d) => d.id === id);
}

/**
 * Merges seed datasets with any datasets the user uploaded via the UI
 * (stored in localStorage under `promptql_datasets`).
 * This is what the sidebar should display.
 */
export function getAllUserDatasets(user: MockUser): MockDataset[] {
  const seedOwned = getUserDatasets(user);

  // Also pull in anything created via the upload page (localStorage)
  let localDatasets: MockDataset[] = [];
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('promptql_datasets');
      if (raw) {
        const parsed: MockDataset[] = JSON.parse(raw);
        // Avoid duplicates with seed data
        const seedIds = new Set(seedOwned.map((d) => d.id));
        localDatasets = parsed.filter((d) => !seedIds.has(d.id));
      }
    } catch {
      // ignore
    }
  }

  return [...seedOwned, ...localDatasets];
}
