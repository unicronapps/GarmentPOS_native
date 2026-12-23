import { API_BASE_URL } from '../config/api';
import {
  SendOtpResponse,
  TenantAuthData,
  VerifyOtpResponse,
} from '../types/auth';
import { buildApiHeaders, extractApiErrorMessage } from './apiHelpers';

function validatePhone(phone: string): string {
  const normalized = phone.trim();
  if (normalized.replace(/\D/g, '').length < 10) {
    throw new Error('Please enter a valid 10-digit phone number.');
  }
  return normalized;
}

function resolveTokenExpiryIso(token: string): string {
  try {
    const parts = token.split('.');
    const atobFn = (
      globalThis as unknown as { atob?: (data: string) => string }
    ).atob;
    if (parts.length === 3 && typeof atobFn === 'function') {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(
        base64.length + ((4 - (base64.length % 4)) % 4),
        '=',
      );
      const decoded = JSON.parse(atobFn(padded)) as { exp?: number };
      if (typeof decoded.exp === 'number' && Number.isFinite(decoded.exp)) {
        return new Date(decoded.exp * 1000).toISOString();
      }
    }
  } catch {
    // Non-JWT or unavailable base64 decoder falls back to 12h session window.
  }

  return new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
}

export async function sendOtp(phoneNumber: string): Promise<SendOtpResponse> {
  const phone = validatePhone(phoneNumber);

  const response = await fetch(`${API_BASE_URL}/auth/send-otp`, {
    method: 'POST',
    headers: buildApiHeaders(null, true),
    body: JSON.stringify({ phone }),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  try {
    return (await response.json()) as SendOtpResponse;
  } catch {
    return { message: 'OTP sent' };
  }
}

export async function verifyOtp(
  phoneNumber: string,
  otp: string,
): Promise<TenantAuthData> {
  const phone = validatePhone(phoneNumber);
  const trimmedOtp = otp.trim();
  if (trimmedOtp.length < 4) {
    throw new Error('Please enter the 4-digit OTP.');
  }

  const response = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
    method: 'POST',
    headers: buildApiHeaders(null, true),
    body: JSON.stringify({ phone, otp: trimmedOtp }),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const payload = (await response.json()) as Partial<VerifyOtpResponse>;
  const { token, staff, store } = payload;
  // Every request is scoped by these IDs, so a mismatch must not sign in
  if (
    !token ||
    !staff?.id ||
    !store?.id ||
    (staff.store_id && staff.store_id !== store.id)
  ) {
    throw new Error('Invalid authentication response from server.');
  }

  return {
    storeName: store.name,
    storeId: store.id,
    phoneNumber: staff.phone || phone,
    accessToken: token,
    validPlan: 'ACTIVE',
    validUpto: resolveTokenExpiryIso(token),
    staff,
    store,
  };
}
