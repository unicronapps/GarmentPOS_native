import {
  API_BASE_URL,
  resolveApiStoreId,
  STATIC_STAFF_ID,
} from '../config/api';
import { CreateReturnRequest, ReturnRecord } from '../types/billing';
import { buildApiHeaders, extractApiErrorMessage } from './apiHelpers';
import { clearStoreDetailsCache } from './productService';

export async function createReturn(
  request: Omit<CreateReturnRequest, 'store_id' | 'staff_id'> & {
    store_id?: string | null;
    staff_id?: string;
  },
  accessToken?: string | null,
): Promise<ReturnRecord> {
  const payload: CreateReturnRequest = {
    store_id: resolveApiStoreId(request.store_id),
    staff_id: request.staff_id ?? STATIC_STAFF_ID,
    sale_id: request.sale_id,
    ...(request.reason?.trim() ? { reason: request.reason.trim() } : {}),
    refund_method: request.refund_method,
    items: request.items,
  };

  const response = await fetch(`${API_BASE_URL}/returns`, {
    method: 'POST',
    headers: buildApiHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  clearStoreDetailsCache();
  return (await response.json()) as ReturnRecord;
}

export async function fetchReturns(
  params: {
    storeId?: string | null;
    saleId?: string;
  },
  accessToken?: string | null,
): Promise<ReturnRecord[]> {
  const apiStoreId = resolveApiStoreId(params.storeId);
  const queryParts = [`store_id=${encodeURIComponent(apiStoreId)}`];
  if (params.saleId) {
    queryParts.push(`sale_id=${encodeURIComponent(params.saleId)}`);
  }

  const response = await fetch(
    `${API_BASE_URL}/returns?${queryParts.join('&')}`,
    {
      method: 'GET',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as ReturnRecord[];
  return Array.isArray(items) ? items : [];
}

export async function fetchReturnById(
  returnId: string,
  accessToken?: string | null,
): Promise<ReturnRecord | null> {
  const response = await fetch(
    `${API_BASE_URL}/returns/${encodeURIComponent(returnId)}`,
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

  return (await response.json()) as ReturnRecord;
}
