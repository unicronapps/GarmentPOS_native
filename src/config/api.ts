import { ENV } from './env.generated';

const rawApiUrl = ENV.API_URL;
const rawStoreId = ENV.STORE_ID;
const rawStaffId = ENV.STAFF_ID;

if (!rawApiUrl) {
  throw new Error('API_URL is missing in .env/.env.dev');
}

if (!rawStoreId) {
  throw new Error('STORE_ID is missing in .env/.env.dev');
}

if (!rawStaffId) {
  throw new Error('STAFF_ID is missing in .env/.env.dev');
}

export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '');
export const STATIC_STORE_ID = rawStoreId;
export const STATIC_STAFF_ID = rawStaffId;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveApiStoreId(storeId?: string | null): string {
  if (storeId && UUID_REGEX.test(storeId.trim())) {
    return storeId.trim();
  }
  return STATIC_STORE_ID;
}
