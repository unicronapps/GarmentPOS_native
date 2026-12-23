import AsyncStorage from '@react-native-async-storage/async-storage';
import { StaffProfile, StoreProfile, TenantAuthData } from '../types/auth';

export const AUTH_STORAGE_KEY = '@garment_pos/auth_session';

function isValidStaffProfile(value: unknown): value is StaffProfile {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.store_id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.phone === 'string' &&
    typeof candidate.role === 'string'
  );
}

function isValidStoreProfile(value: unknown): value is StoreProfile {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.phone === 'string'
  );
}

function isValidTenantAuthData(value: unknown): value is TenantAuthData {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const baseValid =
    typeof candidate.storeName === 'string' &&
    typeof candidate.storeId === 'string' &&
    typeof candidate.phoneNumber === 'string' &&
    typeof candidate.accessToken === 'string' &&
    candidate.accessToken.length > 0 &&
    (typeof candidate.validPlan === 'string' ||
      typeof candidate.validPlan === 'boolean') &&
    typeof candidate.validUpto === 'string';

  if (!baseValid) {
    return false;
  }

  if (
    candidate.staff !== undefined &&
    candidate.staff !== null &&
    !isValidStaffProfile(candidate.staff)
  ) {
    return false;
  }

  if (
    candidate.store !== undefined &&
    candidate.store !== null &&
    !isValidStoreProfile(candidate.store)
  ) {
    return false;
  }

  return true;
}

/** A token past its expiry would only fail, so the session is dropped. */
function isExpired(validUpto: string): boolean {
  const expiresAt = Date.parse(validUpto);
  return Number.isFinite(expiresAt) && expiresAt <= Date.now();
}

export async function saveAuthSession(data: TenantAuthData): Promise<void> {
  const payload: TenantAuthData = {
    storeName: data.storeName,
    storeId: data.storeId,
    phoneNumber: data.phoneNumber,
    accessToken: data.accessToken,
    validPlan: data.validPlan,
    validUpto: data.validUpto,
    ...(data.staff !== undefined ? { staff: data.staff } : {}),
    ...(data.store !== undefined ? { store: data.store } : {}),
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
    if (!isValidTenantAuthData(parsed) || isExpired(parsed.validUpto)) {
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
      ...(parsed.staff !== undefined ? { staff: parsed.staff } : {}),
      ...(parsed.store !== undefined ? { store: parsed.store } : {}),
    };
  } catch {
    return null;
  }
}

export async function clearAuthSession(): Promise<void> {
  await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
}
