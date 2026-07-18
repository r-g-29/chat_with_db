/**
 * Post-login routing utility.
 *
 * This is the ONE function the login page calls to decide where to send
 * the user after successful authentication. When Person B wires up the
 * real auth API, swap the mock imports for real user/dataset data —
 * nothing else in the login component needs to change.
 */

import { type MockUser, getAllUserDatasets } from '@/lib/mock-data';

/**
 * Determine the correct redirect path after login/signup.
 *
 * @param user  The authenticated user object (mock for now).
 * @returns     A route string: `/dashboard` (optionally with a dataset) or `/upload`.
 */
export function getPostLoginRedirect(user: MockUser): string {
  const datasets = getAllUserDatasets(user);

  if (datasets.length > 0) {
    // Send returning users straight to their most-recent dataset chat
    const mostRecent = datasets[datasets.length - 1];
    return `/chat/${mostRecent.id}`;
  }

  // Brand-new user with no datasets → upload flow
  return '/upload';
}

/**
 * Quick check: does the current user have at least one dataset?
 * Useful for showing "Back to my datasets" links on the upload page.
 */
export function currentUserHasDatasets(user: MockUser): boolean {
  return getAllUserDatasets(user).length > 0;
}

/**
 * Mock OTP Verification
 * Validate the provided 6-digit code. In this mock, '123456' succeeds, everything else fails.
 */
export async function verifyOtp(code: string): Promise<{ success: boolean; error?: string }> {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 800));
  
  if (code === '123456') {
    return { success: true };
  }
  return { success: false, error: 'Invalid code, try again' };
}
