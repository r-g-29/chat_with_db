'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Wraps a page's content and ensures the user has a valid auth token
 * before rendering it. Redirects to /login if no token is present.
 *
 * Usage:
 *   <ProtectedRoute>
 *     <YourPageContent />
 *   </ProtectedRoute>
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    const token =
      typeof window !== 'undefined'
        ? window.localStorage.getItem('access_token')
        : null;

    if (!token) {
      router.replace('/login');
      return;
    }

    setAuthorized(true);
    setChecking(false);
  }, [router]);

  // Avoid flashing protected content before the check completes
  if (checking) {
    return null;
  }

  if (!authorized) {
    return null;
  }

  return <>{children}</>;
}
