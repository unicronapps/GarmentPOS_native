import { ENV } from './env.generated';

const rawApiUrl = ENV.API_URL;

if (!rawApiUrl) {
  throw new Error('API_URL is missing in .env/.env.dev');
}

export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '');

/**
 * The store and staff always come from the signed-in session. There is no
 * fallback: sending another store's ID would show or change its data.
 */
export class MissingSessionError extends Error {
  constructor() {
    super('Your session has ended. Please sign in again.');
    this.name = 'MissingSessionError';
  }
}

function requireId(id?: string | null): string {
  const trimmed = id?.trim();
  if (!trimmed) {
    throw new MissingSessionError();
  }
  return trimmed;
}

export function requireStoreId(storeId?: string | null): string {
  return requireId(storeId);
}

export function requireStaffId(staffId?: string | null): string {
  return requireId(staffId);
}
