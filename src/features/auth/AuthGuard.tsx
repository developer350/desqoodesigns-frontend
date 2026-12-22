import { useEffect, type ReactNode } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useCadStore } from '../../store/useCadStore';

export interface AuthGuardProps {
  children: ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const profile = useAuthStore((s) => s.profile);
  const initialize = useAuthStore((s) => s.initialize);
  const setDisplayUnit = useCadStore((s) => s.setDisplayUnit);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    void initialize().then((unsub) => {
      cleanup = unsub;
    });
    return () => {
      cleanup?.();
    };
  }, [initialize]);

  useEffect(() => {
    if (profile?.preferred_unit) {
      setDisplayUnit(profile.preferred_unit);
    }
  }, [profile?.preferred_unit, setDisplayUnit]);

  return <>{children}</>;
}
