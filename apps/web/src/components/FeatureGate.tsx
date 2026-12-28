import type { ReactNode } from 'react';
import { useFeatures } from '../context/FeatureContext';

export function FeatureGate({
  featureKey,
  children,
  fallback = null,
}: {
  featureKey: string;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { isEnabled, loading } = useFeatures();
  if (loading || !isEnabled(featureKey)) return <>{fallback}</>;
  return <>{children}</>;
}
