import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearStoredRefreshToken,
  getStoredRefreshToken,
  googleLoginRequest,
  loginRequest,
  logoutRequest,
  refreshRequest,
  setAccessToken,
  setOnLogoutCallback,
  setStoredRefreshToken,
} from '../services/api';
import { getGoogleIdToken, signOutGoogle } from '../services/googleSignIn';
import { AuthUser } from '../types/auth';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  login: (email: string, password: string) => Promise<void>;
  /** Opens the Google account picker; resolves after sign-in, rejects on error or cancel. */
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  const clearSession = useCallback(async () => {
    setAccessToken(null);
    await clearStoredRefreshToken();
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  useEffect(() => {
    setOnLogoutCallback(() => {
      setUser(null);
      setStatus('unauthenticated');
    });
    return () => setOnLogoutCallback(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const storedRefresh = await getStoredRefreshToken();
        if (!storedRefresh) {
          if (active) setStatus('unauthenticated');
          return;
        }

        const data = await refreshRequest(storedRefresh);
        if (!active) return;

        setAccessToken(data.accessToken);
        await setStoredRefreshToken(data.refreshToken);
        setUser(data.user);
        setStatus('authenticated');
      } catch {
        if (!active) return;
        await clearSession();
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await loginRequest(email, password);
    setAccessToken(data.accessToken);
    await setStoredRefreshToken(data.refreshToken);
    setUser(data.user);
    setStatus('authenticated');
  }, []);

  const loginWithGoogle = useCallback(async () => {
    const idToken = await getGoogleIdToken();
    const data = await googleLoginRequest(idToken);
    setAccessToken(data.accessToken);
    await setStoredRefreshToken(data.refreshToken);
    setUser(data.user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      const storedRefresh = await getStoredRefreshToken();
      if (storedRefresh) {
        await logoutRequest(storedRefresh);
      }
    } catch {
      // Ignore network errors during logout; clear local session regardless
    } finally {
      await signOutGoogle();
      await clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider value={{ user, status, login, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
