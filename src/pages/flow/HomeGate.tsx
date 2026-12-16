import { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import FlowLanding from './FlowLanding';

/** Signed-out visitors see the FlowF&B marketing site; un-onboarded trial signups go to onboarding; onboarded owners & staff enter the Back Office app. */
export const HomeGate = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <FlowLanding />;
  const meta = (user.user_metadata || {}) as Record<string, any>;
  if (meta.flow_tenant && !meta.onboarded) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
};
