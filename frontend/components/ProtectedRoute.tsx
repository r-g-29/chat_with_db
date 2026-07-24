'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Database } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

/**
 * Wraps a page's content and ensures the user is authenticated
 * before rendering it. Uses AuthContext (shared source of truth)
 * instead of reading localStorage directly — avoids split-brain
 * auth state that caused the flickering / failed redirect issue.
 *
 * Usage:
 *   <ProtectedRoute>
 *     <YourPageContent />
 *   </ProtectedRoute>
 */
export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    // Wait until the auth context has finished its initial check
    if (isLoading) return;

    if (!isAuthenticated) {
      router.replace('/login');
    }
  }, [isAuthenticated, isLoading, router]);

  // While loading auth state, show a neutral loading screen
  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col min-h-screen bg-brand-bg items-center justify-center text-brand-textMuted text-sm font-semibold select-none">
        <div className="flex items-center gap-2">
          <Database className="h-5 w-5 text-brand-accent animate-pulse" />
          <span>Loading Workspace...</span>
        </div>
      </div>
    );
  }

  // Not authenticated — nothing to render (redirect is in-flight)
  if (!isAuthenticated) {
    return null;
  }

  return <>{children}</>;
}
