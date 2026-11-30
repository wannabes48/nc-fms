import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { api, setUnauthorizedHandler, tokenStore } from '../api/client';
import type { Profile } from '../api/types';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthValue {
  status: Status;
  profile: Profile | null;
  /** True until the member has a name and a church. */
  needsSetup: boolean;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<Profile | null>;
  updateProfile: (changes: Partial<Profile> & { local_church_id?: number }) => Promise<Profile>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);

  const signOut = useCallback(async () => {
    await tokenStore.clear();
    setProfile(null);
    setStatus('signedOut');
  }, []);

  const refreshProfile = useCallback(async () => {
    const p = await api<Profile>('/api/auth/profile/');
    setProfile(p);
    return p;
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOut();
    });
    (async () => {
      const saved = await tokenStore.load().catch(() => null);
      if (!saved) {
        setStatus('signedOut');
        return;
      }
      try {
        await refreshProfile();
        setStatus('signedIn');
      } catch (e: any) {
        // Offline at launch: stay signed in; screens show their own retry.
        setStatus(e?.status === 401 ? 'signedOut' : 'signedIn');
      }
    })();
  }, [refreshProfile, signOut]);

  const signIn = useCallback(async (token: string) => {
    await tokenStore.save(token);
    await refreshProfile();
    setStatus('signedIn');
  }, [refreshProfile]);

  const updateProfile = useCallback(async (changes: Record<string, unknown>) => {
    const p = await api<Profile>('/api/auth/profile/', { method: 'PATCH', body: changes });
    setProfile(p);
    return p;
  }, []);

  const value = useMemo<AuthValue>(() => ({
    status,
    profile,
    needsSetup: !!profile && (!profile.first_name || !profile.last_name || !profile.local_church_id),
    signIn,
    signOut,
    refreshProfile,
    updateProfile,
  }), [status, profile, signIn, signOut, refreshProfile, updateProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
