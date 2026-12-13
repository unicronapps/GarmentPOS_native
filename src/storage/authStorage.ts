import AsyncStorage from '@react-native-async-storage/async-storage';
import { TenantAuthData } from '../types/auth';

export const AUTH_STORAGE_KEY = '@garment_pos/auth_session';

function isValidTenantAuthData(value: unknown): value is TenantAuthData {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.storeName === 'string' &&
    typeof candidate.storeId === 'string' &&
    typeof candidate.phoneNumber === 'string' &&
    typeof candidate.accessToken === 'string' &&
    candidate.accessToken.length > 0 &&
    (typeof candidate.validPlan === 'string' ||
      typeof candidate.validPlan === 'boolean') &&
    typeof candidate.validUpto === 'string'
  );
}

export async function saveAuthSession(data: TenantAuthData): Promise<void> {
  const payload: TenantAuthData = {
    storeName: data.storeName,
    storeId: data.storeId,
    phoneNumber: data.phoneNumber,
    accessToken: data.accessToken,
    validPlan: data.validPlan,
    validUpto: data.validUpto,
  };
  await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
}

export async function loadAuthSession(): Promise<TenantAuthData | null> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isValidTenantAuthData(parsed)) {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }

    return {
      storeName: parsed.storeName,
      storeId: parsed.storeId,
      phoneNumber: parsed.phoneNumber,
      accessToken: parsed.accessToken,
      validPlan: parsed.validPlan,
      validUpto: parsed.validUpto,
    };
  } catch {
    return null;
  }
}

export async function clearAuthSession(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
}
