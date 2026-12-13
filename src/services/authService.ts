import { STATIC_STORE_ID } from '../config/api';
import { LoginCredentials, TenantAuthData } from '../types/auth';

export const DEMO_CREDENTIALS: Required<LoginCredentials> = {
  phoneNumber: '9876543210',
  password: '1234',
  storeName: 'Urban Threads POS',
};

function getOneYearFromTodayIsoDate(): string {
  const expiry = new Date();
  expiry.setFullYear(expiry.getFullYear() + 1);
  return expiry.toISOString().split('T')[0];
}

export async function dummySignIn(
  credentials: LoginCredentials,
): Promise<TenantAuthData> {
  const normalizedPhone = credentials.phoneNumber.trim();
  const normalizedPassword = credentials.password.trim();

  if (normalizedPhone.replace(/\D/g, '').length < 10) {
    throw new Error('Please enter a valid 10-digit phone number.');
  }

  if (normalizedPassword.length < 4) {
    throw new Error('PIN / password must be at least 4 characters.');
  }

  const digitsOnly = normalizedPhone.replace(/\D/g, '');
  const storeSuffix = digitsOnly.slice(-4).padStart(4, '0');
  const resolvedStoreName =
    credentials.storeName?.trim() || DEMO_CREDENTIALS.storeName;

  return {
    storeName: resolvedStoreName,
    storeId: STATIC_STORE_ID,
    phoneNumber: normalizedPhone,
    accessToken: `dummy-token-${storeSuffix}-${Date.now().toString(36)}`,
    validPlan: 'PRO',
    validUpto: getOneYearFromTodayIsoDate(),
  };
}
