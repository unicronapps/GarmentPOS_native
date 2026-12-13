import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { dummySignIn } from '../services/authService';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from '../storage/authStorage';
import { LoginCredentials, TenantAuthData } from '../types/auth';

interface AuthContextValue {
  tenant: TenantAuthData | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  isSigningIn: boolean;
  signIn: (credentials: LoginCredentials) => Promise<TenantAuthData>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [tenant, setTenant] = useState<TenantAuthData | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function hydrateSession() {
      try {
        const storedSession = await loadAuthSession();
        if (isMounted && storedSession) {
          setTenant(storedSession);
        }
      } finally {
        if (isMounted) {
          setIsRestoring(false);
        }
      }
    }

    hydrateSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const signIn = useCallback(async (credentials: LoginCredentials) => {
    setIsSigningIn(true);
    try {
      const session = await dummySignIn(credentials);
      await saveAuthSession(session);
      setTenant(session);
      return session;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    await clearAuthSession();
    setTenant(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      tenant,
      accessToken: tenant?.accessToken ?? null,
      isAuthenticated: Boolean(tenant?.accessToken),
      isRestoring,
      isSigningIn,
      signIn,
      signOut,
    }),
    [tenant, isRestoring, isSigningIn, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
