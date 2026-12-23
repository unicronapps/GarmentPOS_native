import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { setUnauthorizedHandler } from '../services/apiHelpers';
import { sendOtp, verifyOtp } from '../services/authService';
import {
  clearProductRequestCache,
  clearStoreDetailsCache,
} from '../services/productService';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from '../storage/authStorage';
import {
  SendOtpResponse,
  StaffProfile,
  StoreProfile,
  TenantAuthData,
} from '../types/auth';

interface AuthContextValue {
  tenant: TenantAuthData | null;
  staff: StaffProfile | null;
  store: StoreProfile | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  isSendingOtp: boolean;
  isSigningIn: boolean;
  requestOtp: (phoneNumber: string) => Promise<SendOtpResponse>;
  verifyOtpAndSignIn: (
    phoneNumber: string,
    otp: string,
  ) => Promise<TenantAuthData>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function clearStoreCaches() {
  clearStoreDetailsCache();
  clearProductRequestCache();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [tenant, setTenant] = useState<TenantAuthData | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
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

  const requestOtp = useCallback(async (phoneNumber: string) => {
    setIsSendingOtp(true);
    try {
      return await sendOtp(phoneNumber);
    } finally {
      setIsSendingOtp(false);
    }
  }, []);

  const verifyOtpAndSignIn = useCallback(
    async (phoneNumber: string, otp: string) => {
      setIsSigningIn(true);
      try {
        const session = await verifyOtp(phoneNumber, otp);
        // Nothing loaded for an earlier store may carry over
        clearStoreCaches();
        await saveAuthSession(session);
        setTenant(session);
        return session;
      } finally {
        setIsSigningIn(false);
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    clearStoreCaches();
    await clearAuthSession();
    setTenant(null);
  }, []);

  // A token the server no longer accepts signs the app out
  useEffect(() => {
    if (!tenant) {
      return;
    }
    setUnauthorizedHandler(() => {
      signOut();
    });
    return () => setUnauthorizedHandler(null);
  }, [tenant, signOut]);

  const value = useMemo<AuthContextValue>(
    () => ({
      tenant,
      staff: tenant?.staff ?? null,
      store: tenant?.store ?? null,
      accessToken: tenant?.accessToken ?? null,
      isAuthenticated: Boolean(tenant?.accessToken),
      isRestoring,
      isSendingOtp,
      isSigningIn,
      requestOtp,
      verifyOtpAndSignIn,
      signOut,
    }),
    [
      tenant,
      isRestoring,
      isSendingOtp,
      isSigningIn,
      requestOtp,
      verifyOtpAndSignIn,
      signOut,
    ],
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
