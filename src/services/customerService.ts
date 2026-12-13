import { API_BASE_URL, resolveApiStoreId } from '../config/api';
import {
  CreateCustomerRequest,
  CustomerRecord,
  LoyaltyEntryRecord,
} from '../types/billing';
import { buildApiHeaders, extractApiErrorMessage } from './apiHelpers';

export async function fetchCustomers(
  storeId?: string | null,
  accessToken?: string | null,
): Promise<CustomerRecord[]> {
  const apiStoreId = resolveApiStoreId(storeId);
  const query = `store_id=${encodeURIComponent(apiStoreId)}`;

  const response = await fetch(`${API_BASE_URL}/customers?${query}`, {
    method: 'GET',
    headers: buildApiHeaders(accessToken, false),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as CustomerRecord[];
  return Array.isArray(items) ? items : [];
}

export async function searchCustomersByPhone(
  phone: string,
  storeId?: string | null,
  accessToken?: string | null,
): Promise<CustomerRecord[]> {
  const apiStoreId = resolveApiStoreId(storeId);
  const trimmedPhone = phone.trim();
  const query = `store_id=${encodeURIComponent(apiStoreId)}&phone=${encodeURIComponent(trimmedPhone)}`;

  const response = await fetch(`${API_BASE_URL}/customers?${query}`, {
    method: 'GET',
    headers: buildApiHeaders(accessToken, false),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as CustomerRecord[];
  return Array.isArray(items) ? items : [];
}

export async function findCustomerByExactPhone(
  phone: string,
  storeId?: string | null,
  accessToken?: string | null,
): Promise<CustomerRecord | null> {
  const cleanDigits = phone.replace(/\D/g, '');
  const trimmed = phone.trim();
  if (!trimmed) {
    return null;
  }

  const matches = await searchCustomersByPhone(trimmed, storeId, accessToken);
  const exact = matches.find(customer => {
    const custDigits = customer.phone.replace(/\D/g, '');
    return (
      customer.phone.trim() === trimmed ||
      (cleanDigits.length > 0 && custDigits === cleanDigits)
    );
  });

  return exact ?? null;
}

export async function createCustomer(
  payload: Omit<CreateCustomerRequest, 'store_id'> & { store_id?: string | null },
  accessToken?: string | null,
): Promise<CustomerRecord> {
  const requestBody: CreateCustomerRequest = {
    store_id: resolveApiStoreId(payload.store_id),
    phone: payload.phone.trim(),
    name: payload.name?.trim() || null,
  };

  const response = await fetch(`${API_BASE_URL}/customers`, {
    method: 'POST',
    headers: buildApiHeaders(accessToken, true),
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  return (await response.json()) as CustomerRecord;
}

export async function fetchCustomerById(
  customerId: string,
  accessToken?: string | null,
): Promise<CustomerRecord | null> {
  const response = await fetch(
    `${API_BASE_URL}/customers/${encodeURIComponent(customerId)}`,
    {
      method: 'GET',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  return (await response.json()) as CustomerRecord;
}

export async function fetchCustomerLoyaltyEntries(
  customerId: string,
  accessToken?: string | null,
): Promise<LoyaltyEntryRecord[]> {
  const response = await fetch(
    `${API_BASE_URL}/customers/${encodeURIComponent(customerId)}/loyalty-entries`,
    {
      method: 'GET',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as LoyaltyEntryRecord[];
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map(entry => ({
    ...entry,
    points: Number(entry.points ?? 0),
    bill_no: entry.bill_no ?? null,
  }));
}
