'use client';

/**
 * lib/auth-context.tsx
 *
 * React context for authentication state.
 *
 * - Reads access_token + user_id from localStorage on mount.
 * - Exposes: isAuthenticated, userId, userEmail, login(), logout()
 * - login() stores token + userId in localStorage and updates state.
 * - logout() clears localStorage and redirects to /login.
 */

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { getToken, setToken, clearToken, getStoredUserId, getDatasets } from '@/lib/api';

function decodeJwt(token: string) {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
    }).join(''));
    return JSON.parse(jsonPayload);
  } catch (e) {
    return null;
  }
}

interface AuthContextValue {
  isAuthenticated: boolean;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  /** Call after a successful login/verify-otp response */
  login: (token: string, userId: string) => void;
  /** Clears token and redirects to /login */
  logout: () => void;
  /** True while the initial localStorage check is running */
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextValue>({
  isAuthenticated: false,
  userId: null,
  userEmail: null,
  userName: null,
  login: () => {},
  logout: () => {},
  isLoading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Read persisted token on app load
  useEffect(() => {
    let mounted = true;

    async function verify() {
      const token = getToken();
      const uid = getStoredUserId();
      if (!token || !uid) {
        if (mounted) setIsLoading(false);
        return;
      }

      // Decode email and name from JWT
      const payload = decodeJwt(token);
      const email = payload?.email || payload?.sub || null;
      const firstName = payload?.user_metadata?.first_name || '';
      const lastName = payload?.user_metadata?.last_name || '';
      const fullName = (firstName + ' ' + lastName).trim() || null;

      try {
        // Validate token by hitting backend
        await getDatasets();
        if (mounted) {
          setIsAuthenticated(true);
          setUserId(uid);
          setUserEmail(email);
          setUserName(fullName);
        }
      } catch (err: any) {
        // If 401 or similar, clear token
        if (err?.status === 401 || err?.status === 403) {
          clearToken();
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    verify();

    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback((token: string, uid: string) => {
    setToken(token, uid);
    setIsAuthenticated(true);
    setUserId(uid);
    const payload = decodeJwt(token);
    setUserEmail(payload?.email || payload?.sub || null);
    
    const firstName = payload?.user_metadata?.first_name || '';
    const lastName = payload?.user_metadata?.last_name || '';
    setUserName((firstName + ' ' + lastName).trim() || null);
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setIsAuthenticated(false);
    setUserId(null);
    setUserEmail(null);
    setUserName(null);
    window.location.replace('/login');
  }, []);

  return (
    <AuthContext.Provider value={{ isAuthenticated, userId, userEmail, userName, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
