import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import type { Permission, UserProfile, UserRole } from '@quizom/shared';
import { apiRequest } from '../lib/api';
import { getClientAuth } from '../lib/firebase';
import { isFirebaseWebConfigured } from '../lib/env';

interface AuthContextValue {
  firebaseConfigured: boolean;
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  roles: UserRole[];
  permissions: Set<Permission>;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseWebConfigured();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [permissions, setPermissions] = useState<Set<Permission>>(new Set(['catalog:read']));
  const [loading, setLoading] = useState<boolean>(configured);

  useEffect(() => {
    const auth = getClientAuth();
    if (!auth) return setLoading(false);

    return onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPermissions(new Set(['catalog:read']));
        setLoading(false);
        return;
      }
      try {
        const res = await apiRequest<{ user: UserProfile; permissions: Permission[] }>('/api/v1/auth/me');
        setProfile(res.user);
        setPermissions(new Set(res.permissions));
      } catch {
        setProfile(null);
        setPermissions(new Set(['catalog:read']));
      } finally {
        setLoading(false);
      }
    });
  }, []);

  async function signIn(email: string, password: string) {
    const auth = getClientAuth();
    if (!auth) throw new Error('Firebase Web SDK is not configured.');
    await signInWithEmailAndPassword(auth, email, password);
  }

  async function register(email: string, password: string, displayName: string) {
    const auth = getClientAuth();
    if (!auth) throw new Error('Firebase Web SDK is not configured.');
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName.trim()) await updateProfile(cred.user, { displayName: displayName.trim() });
    try {
      const res = await apiRequest<{ user: UserProfile; permissions: Permission[] }>('/api/v1/auth/sync-profile', {
        method: 'POST',
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      setProfile(res.user);
      setPermissions(new Set(res.permissions));
    } catch {
      // retry on next session load
    }
  }

  async function resetPassword(email: string) {
    const auth = getClientAuth();
    if (!auth) throw new Error('Firebase Web SDK is not configured.');
    await sendPasswordResetEmail(auth, email);
  }

  async function signOut() {
    const auth = getClientAuth();
    if (auth) await firebaseSignOut(auth);
  }

  const roles: UserRole[] = profile?.roles ?? (firebaseUser ? ['student'] : ['guest']);

  return (
    <AuthContext.Provider
      value={{
        firebaseConfigured: configured,
        firebaseUser,
        profile,
        roles,
        permissions,
        loading,
        signIn,
        register,
        resetPassword,
        signOut,
        hasPermission: (perm) => roles.includes('super_admin') || permissions.has(perm),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
