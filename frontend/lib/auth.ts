/**
 * lib/auth.ts
 *
 * Post-login routing utility — now uses real data from the API.
 *
 * NOTE: Most of the routing logic has moved into the login page itself
 * (which calls getDatasets() directly after a successful login).
 * This file is kept for any shared utilities that may be needed
 * across multiple pages.
 */

/**
 * Determine the correct redirect path after login.
 *
 * @param datasetCount  Number of datasets the user owns (from real API).
 * @returns             Route string: `/chat/<id>` or `/upload`.
 */
export function getPostLoginRedirect(datasetCount: number, lastDatasetId?: string): string {
  if (datasetCount > 0 && lastDatasetId) {
    return `/chat/${lastDatasetId}`;
  }
  return '/upload';
}

/**
 * Quick check: does the current user have at least one dataset?
 */
export function currentUserHasDatasets(datasetCount: number): boolean {
  return datasetCount > 0;
}
