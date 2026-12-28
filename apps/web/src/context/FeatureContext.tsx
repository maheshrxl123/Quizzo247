import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest } from '../lib/api';
import { useAuth } from './AuthContext';

interface FeatureContextValue {
  flags: Record<string, boolean>;
  loading: boolean;
  error: string | null;
  isEnabled: (key: string) => boolean;
  refresh: () => Promise<void>;
}

const FeatureContext = createContext<FeatureContextValue | null>(null);

export function FeatureProvider({ children }: { children: ReactNode }) {
  const { firebaseUser } = useAuth();
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ flags: Record<string, boolean> }>('/api/v1/features/effective');
      setFlags(data.flags);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load feature flags.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <FeatureContext.Provider value={{ flags, loading, error, isEnabled: (k) => Boolean(flags[k]), refresh }}>
      {children}
    </FeatureContext.Provider>
  );
}

export function useFeatures(): FeatureContextValue {
  const ctx = useContext(FeatureContext);
  if (!ctx) throw new Error('useFeatures must be used inside FeatureProvider');
  return ctx;
}
