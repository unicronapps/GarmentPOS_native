import {
  API_BASE_URL,
  resolveApiStoreId,
  STATIC_STAFF_ID,
} from '../config/api';
import { BillCartItem, CreateSaleRequest, SaleRecord } from '../types/billing';
import { buildApiHeaders, extractApiErrorMessage } from './apiHelpers';
import { VariantLabelInfo } from '../utils/whatsappBill';
import {
  applySaleToStoreDetailsCache,
  fetchStoreProductDetails,
} from './productService';

export async function loadStoreBarcodeIndex(
  storeId?: string | null,
  accessToken?: string | null,
  fresh = false,
): Promise<Map<string, Omit<BillCartItem, 'qty'>>> {
  const details = await fetchStoreProductDetails(storeId, accessToken, fresh);

  const index = new Map<string, Omit<BillCartItem, 'qty'>>();
  for (const detail of details) {
    for (const variant of detail.variants) {
      if (!variant.is_active) {
        continue;
      }
      index.set(variant.barcode.trim(), {
        variantId: variant.id,
        productId: detail.product.id,
        productName: detail.product.name,
        size: variant.size,
        colour: variant.colour,
        barcode: variant.barcode,
        unitPrice: variant.selling_price,
        gstRate: detail.product.gst_rate ?? 0,
        stockQty: variant.stock_qty,
      });
    }
  }

  return index;
}

/** Product names by variant id, for records that only store the id. */
export async function loadVariantLabels(
  storeId?: string | null,
  accessToken?: string | null,
): Promise<Record<string, VariantLabelInfo>> {
  const labels: Record<string, VariantLabelInfo> = {};
  for (const detail of await fetchStoreProductDetails(storeId, accessToken)) {
    for (const variant of detail.variants) {
      labels[variant.id] = {
        productName: detail.product.name,
        colour: variant.colour,
        size: variant.size,
      };
    }
  }
  return labels;
}

export async function createSale(
  request: Omit<CreateSaleRequest, 'store_id' | 'staff_id'> & {
    store_id?: string | null;
    staff_id?: string;
  },
  accessToken?: string | null,
): Promise<SaleRecord> {
  const payload: CreateSaleRequest = {
    store_id: resolveApiStoreId(request.store_id),
    staff_id: request.staff_id ?? STATIC_STAFF_ID,
    ...(request.customer_id ? { customer_id: request.customer_id } : {}),
    items: request.items,
    ...(request.discount !== undefined ? { discount: request.discount } : {}),
    ...(request.points_to_redeem !== undefined && request.points_to_redeem > 0
      ? { points_to_redeem: request.points_to_redeem }
      : {}),
    payments: request.payments,
  };

  const response = await fetch(`${API_BASE_URL}/sales`, {
    method: 'POST',
    headers: buildApiHeaders(accessToken, true),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  applySaleToStoreDetailsCache(
    payload.items.flatMap(item => ('variant_id' in item ? [item] : [])),
  );
  return (await response.json()) as SaleRecord;
}

export async function fetchSales(
  storeId?: string | null,
  customerId?: string,
  accessToken?: string | null,
): Promise<SaleRecord[]> {
  const apiStoreId = resolveApiStoreId(storeId);
  const queryParts = [`store_id=${encodeURIComponent(apiStoreId)}`];
  if (customerId) {
    queryParts.push(`customer_id=${encodeURIComponent(customerId)}`);
  }

  const response = await fetch(
    `${API_BASE_URL}/sales?${queryParts.join('&')}`,
    {
      method: 'GET',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as SaleRecord[];
  return Array.isArray(items) ? items : [];
}

export async function fetchSaleById(
  saleId: string,
  accessToken?: string | null,
): Promise<SaleRecord | null> {
  const response = await fetch(
    `${API_BASE_URL}/sales/${encodeURIComponent(saleId)}`,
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

  return (await response.json()) as SaleRecord;
}
