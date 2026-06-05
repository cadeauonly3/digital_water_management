import React, { createContext, useContext, useEffect, useState } from 'react';
import type { WaterUser } from '../types';
import {
  clearSession,
  registerWithBackend,
  restoreSession,
  signInWithBackend,
  type SessionUser,
} from '../services/authService';

interface AuthState {
  user: SessionUser | null;
  waterUser: WaterUser | null;
  isAdmin: boolean;
  loading: boolean;
  customerId: string | null;
  showWelcomeScreen: boolean;
  authWarning: string | null;
  resetCount: number;
}

interface AuthContextValue extends AuthState {
  signIn: (email: string, password: string) => Promise<void>;
  signUpAdmin: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setShowWelcomeScreen: (show: boolean) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    waterUser: null,
    isAdmin: false,
    loading: true,
    customerId: null,
    showWelcomeScreen: true,
    authWarning: null,
    resetCount: 0,
  });

  const loadProfile = async () => {
    try {
      const session = await restoreSession();
      if (!session) {
        setState((prev) => ({
          ...prev,
          user: null,
          waterUser: null,
          isAdmin: false,
          loading: false,
          customerId: null,
          authWarning: null,
          resetCount: prev.resetCount,
        }));
        return;
      }

      setState((prev) => ({
          ...prev,
          user: session.user,
          waterUser: session.waterUser ?? null,
          isAdmin: session.user.role === 'admin',
          loading: false,
          customerId: session.user.customerId ?? session.waterUser?.customerId ?? null,
          showWelcomeScreen: false,
          authWarning:
            session.user.role === 'user' && !session.waterUser
              ? 'Profile data is unavailable right now. Check your internet connection.'
              : null,
          resetCount: prev.resetCount,
        }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load profile';
      setState((prev) => ({
          ...prev,
          user: null,
          waterUser: null,
          isAdmin: false,
          loading: false,
          customerId: null,
          authWarning: message,
          resetCount: prev.resetCount,
        }));
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  const signIn = async (email: string, password: string) => {
    const session = await signInWithBackend(email.trim(), password);
    setState((prev) => ({
      ...prev,
      user: session.user,
      waterUser: session.waterUser ?? null,
      isAdmin: session.user.role === 'admin',
      loading: false,
      customerId: session.user.customerId ?? session.waterUser?.customerId ?? null,
      authWarning: null,
      resetCount: prev.resetCount,
    }));
  };

  const signUpAdmin = async (email: string, password: string) => {
    await registerWithBackend({ email: email.trim(), password, role: 'admin' });
  };

  const signOut = async () => {
    try {
      await clearSession();
    } catch {
      // ignore storage errors
    }
    setState((prev) => ({
      user: null,
      waterUser: null,
      isAdmin: false,
      loading: false,
      customerId: null,
      showWelcomeScreen: true,
      authWarning: null,
      resetCount: prev.resetCount + 1,
    }));
  };

  const setShowWelcomeScreen = (show: boolean) => {
    setState((prev) => ({ ...prev, showWelcomeScreen: show }));
  };

  const refreshProfile = async () => {
    await loadProfile();
  };

  return (
    <AuthContext.Provider
      value={{
        ...state,
        signIn,
        signUpAdmin,
        signOut,
        refreshProfile,
        setShowWelcomeScreen,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
