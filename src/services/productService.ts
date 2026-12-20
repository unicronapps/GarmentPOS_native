import {
  API_BASE_URL,
  resolveApiStoreId,
  STATIC_STAFF_ID,
} from '../config/api';
import {
  ApiVariantByBarcodeResponse,
  CreateProductApiRequest,
  CreateProductApiResponse,
  FetchProductResponse,
  ProductDetail,
  ProductImageRecord,
  ProductSummary,
  ProductVariantDetail,
  ProductVariantRecord,
  SaveProductRequest,
  SaveProductResponse,
  StockMovementItem,
  UpdateProductApiRequest,
  UpdateProductRequest,
  UpdateProductResponse,
  VariantOtherBarcodeRecord,
} from '../types/product';
import { buildApiHeaders, extractApiErrorMessage } from './apiHelpers';

export interface SaveProductOptions {
  accessToken?: string | null;
  lowStockLevel?: number;
  staffId?: string;
}

export interface UpdateProductOptions {
  accessToken?: string | null;
  apiPayload?: UpdateProductApiRequest;
}

const savedByClientProductId = new Map<string, SaveProductResponse>();

export function clearProductRequestCache(): void {
  savedByClientProductId.clear();
}

export function mapApiProductToDetail(
  apiData: CreateProductApiResponse,
): ProductDetail {
  const variants: ProductVariantDetail[] = (apiData.variants ?? []).map(v => ({
    id: v.id,
    product_id: v.product_id ?? apiData.id,
    store_id: v.store_id ?? apiData.store_id,
    size: v.size,
    colour: v.colour,
    barcode: v.barcode,
    mrp:
      v.mrp !== undefined && v.mrp !== null && Number.isFinite(Number(v.mrp))
        ? Number(v.mrp)
        : null,
    selling_price: Number(v.selling_price ?? 0),
    stock_qty: Number(v.stock_qty ?? 0),
    low_stock_level: Number(v.low_stock_level ?? 3),
    is_active: v.is_active ?? true,
  }));

  const defaultMrp = variants.length > 0 ? variants[0].mrp : null;
  const defaultSelling = variants.length > 0 ? variants[0].selling_price : 0;
  const defaultLowStock = variants.length > 0 ? variants[0].low_stock_level : 3;

  const productImages: ProductImageRecord[] = (apiData.images ?? []).map(
    img => ({
      id: img.id,
      product_id: img.product_id ?? apiData.id,
      colour: img.colour ?? 'Default',
      image_uri: img.url,
    }),
  );

  return {
    product: {
      id: apiData.id,
      store_id: apiData.store_id,
      name: apiData.name,
      category: apiData.category,
      brand: apiData.brand,
      category_id: apiData.category_id ?? null,
      brand_id: apiData.brand_id ?? null,
      hsn_code: apiData.hsn_code,
      gst_rate:
        apiData.gst_rate !== undefined && apiData.gst_rate !== null
          ? Number(apiData.gst_rate)
          : 0,
      mrp: defaultMrp,
      selling_price: defaultSelling,
      low_stock_level: defaultLowStock,
      is_active: apiData.is_active ?? true,
      created_at: apiData.created_at ?? new Date().toISOString(),
    },
    product_images: productImages,
    variants,
  };
}

export async function getKnownStoreBarcodes(
  _storeId: string,
): Promise<Set<string>> {
  return new Set<string>();
}

export async function fetchProducts(
  storeId?: string | null,
  accessToken?: string | null,
): Promise<ProductSummary[]> {
  const apiStoreId = resolveApiStoreId(storeId);
  const url = `${API_BASE_URL}/products?store_id=${encodeURIComponent(
    apiStoreId,
  )}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: buildApiHeaders(accessToken, false),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as Array<{
    id: string;
    store_id: string;
    name: string;
    category: string | null;
    brand: string | null;
    category_id?: string | null;
    brand_id?: string | null;
    hsn_code: string | null;
    gst_rate: number | string;
    is_active?: boolean;
    created_at?: string;
  }>;

  if (!Array.isArray(items)) {
    return [];
  }

  return items.map(item => ({
    id: item.id,
    store_id: item.store_id,
    name: item.name,
    category: item.category ?? null,
    brand: item.brand ?? null,
    category_id: item.category_id ?? null,
    brand_id: item.brand_id ?? null,
    hsn_code: item.hsn_code ?? null,
    gst_rate: Number(item.gst_rate ?? 0),
    is_active: item.is_active ?? true,
    created_at: item.created_at ?? '',
  }));
}

export async function fetchProduct(
  productId: string,
  _storeId?: string,
  accessToken?: string | null,
): Promise<FetchProductResponse> {
  const response = await fetch(
    `${API_BASE_URL}/products/${encodeURIComponent(productId)}`,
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

  const data = (await response.json()) as CreateProductApiResponse;
  return mapApiProductToDetail(data);
}

const STORE_DETAILS_MAX_AGE_MS = 5 * 60 * 1000;

let storeDetailsCache: {
  key: string;
  loadedAt: number;
  details: Promise<ProductDetail[]>;
} | null = null;

/** Call after anything that changes products, prices or stock. */
export function clearStoreDetailsCache(): void {
  storeDetailsCache = null;
}

/**
 * Takes sold pieces off the shared list, so the next bill can open at once
 * instead of downloading every product again.
 */
export function applySaleToStoreDetailsCache(
  items: Array<{ variant_id: string; qty: number }>,
): void {
  if (!storeDetailsCache || items.length === 0) {
    return;
  }
  const soldById = new Map<string, number>();
  for (const item of items) {
    soldById.set(
      item.variant_id,
      (soldById.get(item.variant_id) ?? 0) + item.qty,
    );
  }
  const details = storeDetailsCache.details.then(list =>
    list.map(detail =>
      detail.variants.some(variant => soldById.has(variant.id))
        ? {
            ...detail,
            variants: detail.variants.map(variant => ({
              ...variant,
              stock_qty: variant.stock_qty - (soldById.get(variant.id) ?? 0),
            })),
          }
        : detail,
    ),
  );
  details.catch(() => {});
  storeDetailsCache = { ...storeDetailsCache, details };
}

/**
 * Every product with its variants. The API only returns these one product at a
 * time, so the result is shared for a few minutes unless `fresh` is set.
 */
export function fetchStoreProductDetails(
  storeId?: string | null,
  accessToken?: string | null,
  fresh = false,
): Promise<ProductDetail[]> {
  const apiStoreId = resolveApiStoreId(storeId);
  const key = `${apiStoreId}|${accessToken ?? ''}`;
  if (
    !fresh &&
    storeDetailsCache?.key === key &&
    Date.now() - storeDetailsCache.loadedAt < STORE_DETAILS_MAX_AGE_MS
  ) {
    return storeDetailsCache.details;
  }

  const details = fetchProducts(apiStoreId, accessToken)
    .then(summaries =>
      Promise.all(
        summaries.map(summary =>
          fetchProduct(summary.id, apiStoreId, accessToken),
        ),
      ),
    )
    .then(list =>
      list.filter((detail): detail is ProductDetail => detail !== null),
    );
  const entry = { key, loadedAt: Date.now(), details };
  storeDetailsCache = entry;
  details.catch(() => {
    if (storeDetailsCache === entry) {
      storeDetailsCache = null;
    }
  });
  return details;
}

export async function fetchVariantByBarcode(
  barcode: string,
  storeId?: string | null,
  accessToken?: string | null,
): Promise<ApiVariantByBarcodeResponse | null> {
  const apiStoreId = resolveApiStoreId(storeId);
  const query = `store_id=${encodeURIComponent(
    apiStoreId,
  )}&barcode=${encodeURIComponent(barcode.trim())}`;
  const response = await fetch(
    `${API_BASE_URL}/products/variants/by-barcode?${query}`,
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

  return (await response.json()) as ApiVariantByBarcodeResponse;
}

export async function saveProduct(
  request: SaveProductRequest,
  options?: SaveProductOptions,
): Promise<SaveProductResponse> {
  // Idempotency guard: retrying with the same client product UUID returns the stored result.
  const cached = savedByClientProductId.get(request.product.id);
  if (cached) {
    return {
      ...cached,
      deduplicated: true,
    };
  }

  const apiStoreId = resolveApiStoreId(request.product.store_id);
  const apiStaffId = options?.staffId ?? STATIC_STAFF_ID;
  const resolvedLowStockLevel = options?.lowStockLevel ?? 3;
  const stockQtyByVariantId = new Map<string, number>();
  for (const movement of request.stock_movements) {
    stockQtyByVariantId.set(
      movement.variant_id,
      (stockQtyByVariantId.get(movement.variant_id) ?? 0) + movement.qty_delta,
    );
  }

  const apiPayload: CreateProductApiRequest = {
    store_id: apiStoreId,
    staff_id: apiStaffId,
    name: request.product.name,
    category: request.product.category,
    brand: request.product.brand,
    category_id: request.product.category_id ?? null,
    brand_id: request.product.brand_id ?? null,
    hsn_code: request.product.hsn_code,
    gst_rate: request.product.gst_rate ?? 0,
    variants: request.variants.map(variant => ({
      size: variant.size,
      colour: variant.colour,
      barcode: variant.barcode,
      selling_price: variant.selling_price,
      ...(variant.mrp !== null && variant.mrp !== undefined
        ? { mrp: variant.mrp }
        : {}),
      low_stock_level: resolvedLowStockLevel,
      opening_qty: stockQtyByVariantId.get(variant.id) ?? 0,
    })),
    images: request.product_images.map(image => ({
      colour: image.colour,
      url: image.image_uri,
    })),
  };

  const httpResponse = await fetch(`${API_BASE_URL}/products`, {
    method: 'POST',
    headers: buildApiHeaders(options?.accessToken, true),
    body: JSON.stringify(apiPayload),
  });

  if (!httpResponse.ok) {
    throw new Error(await extractApiErrorMessage(httpResponse));
  }
  clearStoreDetailsCache();

  const created = (await httpResponse.json()) as CreateProductApiResponse;
  const createdProductId = created.id || request.product.id;

  const mappedVariants: ProductVariantRecord[] =
    Array.isArray(created.variants) && created.variants.length > 0
      ? created.variants.map(v => ({
          id: v.id,
          product_id: v.product_id ?? createdProductId,
          store_id: v.store_id ?? created.store_id ?? apiStoreId,
          size: v.size,
          colour: v.colour,
          barcode: v.barcode,
          mrp:
            v.mrp !== undefined &&
            v.mrp !== null &&
            Number.isFinite(Number(v.mrp))
              ? Number(v.mrp)
              : null,
          selling_price: Number(v.selling_price),
          is_active: v.is_active ?? true,
        }))
      : request.variants.map(v => ({
          ...v,
          product_id: createdProductId,
          store_id: apiStoreId,
        }));

  const mappedImages: ProductImageRecord[] =
    Array.isArray(created.images) && created.images.length > 0
      ? created.images.map(img => ({
          id: img.id,
          product_id: img.product_id ?? createdProductId,
          colour: img.colour ?? 'Default',
          image_uri: img.url,
        }))
      : request.product_images.map(img => ({
          ...img,
          product_id: createdProductId,
        }));

  const response: SaveProductResponse = {
    success: true,
    deduplicated: false,
    product: {
      ...request.product,
      id: createdProductId,
      store_id: created.store_id ?? apiStoreId,
      name: created.name ?? request.product.name,
      category:
        created.category !== undefined
          ? created.category
          : request.product.category,
      brand:
        created.brand !== undefined ? created.brand : request.product.brand,
      category_id:
        created.category_id !== undefined
          ? created.category_id
          : request.product.category_id ?? null,
      brand_id:
        created.brand_id !== undefined
          ? created.brand_id
          : request.product.brand_id ?? null,
      hsn_code:
        created.hsn_code !== undefined
          ? created.hsn_code
          : request.product.hsn_code,
      gst_rate:
        created.gst_rate !== undefined
          ? Number(created.gst_rate)
          : request.product.gst_rate,
      created_at: created.created_at ?? request.product.created_at,
    },
    product_images: mappedImages,
    variants: mappedVariants,
    stock_movements: request.stock_movements,
    saved_at: new Date().toISOString(),
  };

  savedByClientProductId.set(request.product.id, response);

  return response;
}

export async function updateProduct(
  payload: UpdateProductRequest,
  options?: UpdateProductOptions,
): Promise<UpdateProductResponse> {
  if (!options?.apiPayload) {
    throw new Error('apiPayload is required to update product on server.');
  }

  const httpResponse = await fetch(
    `${API_BASE_URL}/products/${encodeURIComponent(payload.product_id)}`,
    {
      method: 'PUT',
      headers: buildApiHeaders(options.accessToken, true),
      body: JSON.stringify(options.apiPayload),
    },
  );

  if (!httpResponse.ok) {
    throw new Error(await extractApiErrorMessage(httpResponse));
  }

  clearStoreDetailsCache();
  const updated = (await httpResponse.json()) as CreateProductApiResponse;
  return {
    success: true,
    data: mapApiProductToDetail(updated),
    updated_at: new Date().toISOString(),
  };
}

export async function deleteProduct(
  productId: string,
  accessToken?: string | null,
): Promise<void> {
  const httpResponse = await fetch(
    `${API_BASE_URL}/products/${encodeURIComponent(productId)}`,
    {
      method: 'DELETE',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!httpResponse.ok && httpResponse.status !== 204) {
    throw new Error(await extractApiErrorMessage(httpResponse));
  }
  clearStoreDetailsCache();
}

export interface FetchStockMovementsParams {
  storeId?: string | null;
  productId?: string;
  variantId?: string;
  accessToken?: string | null;
}

export async function fetchStockMovements({
  storeId,
  productId,
  variantId,
  accessToken,
}: FetchStockMovementsParams): Promise<StockMovementItem[]> {
  const apiStoreId = resolveApiStoreId(storeId);
  const queryParts = [`store_id=${encodeURIComponent(apiStoreId)}`];

  if (variantId) {
    queryParts.push(`variant_id=${encodeURIComponent(variantId)}`);
  } else if (productId) {
    queryParts.push(`product_id=${encodeURIComponent(productId)}`);
  } else {
    throw new Error('Either productId or variantId is required.');
  }

  const response = await fetch(
    `${API_BASE_URL}/stock-movements?${queryParts.join('&')}`,
    {
      method: 'GET',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as Array<{
    id: string;
    store_id: string;
    variant_id: string;
    qty?: number;
    qty_delta?: number;
    reason: string;
    sale_id?: string | null;
    return_id?: string | null;
    staff_id: string;
    created_at: string;
    size?: string;
    colour?: string;
    barcode?: string;
  }>;

  if (!Array.isArray(items)) {
    return [];
  }

  return items.map(item => ({
    id: item.id,
    store_id: item.store_id,
    variant_id: item.variant_id,
    qty: Number(item.qty ?? item.qty_delta ?? 0),
    reason: item.reason,
    sale_id: item.sale_id ?? null,
    return_id: item.return_id ?? null,
    staff_id: item.staff_id,
    created_at: item.created_at,
    ...(item.size ? { size: item.size } : {}),
    ...(item.colour ? { colour: item.colour } : {}),
    ...(item.barcode ? { barcode: item.barcode } : {}),
  }));
}

export class BarcodeConflictError extends Error {
  variantId?: string;

  constructor(
    message = 'This barcode is already used by another variant.',
    variantId?: string,
  ) {
    super(message);
    this.name = 'BarcodeConflictError';
    this.variantId = variantId;
  }
}

async function parseBarcodeConflictError(
  response: Response,
): Promise<BarcodeConflictError> {
  const fallback = 'This barcode is already used by another variant.';
  try {
    const raw = await response.text();
    if (!raw) {
      return new BarcodeConflictError(fallback);
    }
    const parsed = JSON.parse(raw) as {
      error?: string;
      detail?: string;
      message?: string;
      variant_id?: string;
    };
    const msg = parsed.error || parsed.detail || parsed.message || fallback;
    const variantId =
      typeof parsed.variant_id === 'string' ? parsed.variant_id : undefined;
    return new BarcodeConflictError(msg, variantId);
  } catch {
    return new BarcodeConflictError(fallback);
  }
}

export async function fetchVariantOtherBarcodes(
  variantId: string,
  accessToken?: string | null,
): Promise<VariantOtherBarcodeRecord[]> {
  const response = await fetch(
    `${API_BASE_URL}/products/variants/${encodeURIComponent(
      variantId,
    )}/other-barcodes`,
    {
      method: 'GET',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  const items = (await response.json()) as VariantOtherBarcodeRecord[];
  return Array.isArray(items) ? items : [];
}

export async function addVariantOtherBarcode(
  variantId: string,
  barcode: string,
  accessToken?: string | null,
): Promise<VariantOtherBarcodeRecord> {
  const response = await fetch(
    `${API_BASE_URL}/products/variants/${encodeURIComponent(
      variantId,
    )}/other-barcodes`,
    {
      method: 'POST',
      headers: buildApiHeaders(accessToken, true),
      body: JSON.stringify({ barcode: barcode.trim() }),
    },
  );

  if (response.status === 409) {
    throw await parseBarcodeConflictError(response);
  }

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  return (await response.json()) as VariantOtherBarcodeRecord;
}

export async function updateVariantOtherBarcode(
  otherBarcodeId: string,
  barcode: string,
  accessToken?: string | null,
): Promise<VariantOtherBarcodeRecord> {
  const response = await fetch(
    `${API_BASE_URL}/products/other-barcodes/${encodeURIComponent(
      otherBarcodeId,
    )}`,
    {
      method: 'PUT',
      headers: buildApiHeaders(accessToken, true),
      body: JSON.stringify({ barcode: barcode.trim() }),
    },
  );

  if (response.status === 409) {
    throw await parseBarcodeConflictError(response);
  }

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  return (await response.json()) as VariantOtherBarcodeRecord;
}

export async function deleteVariantOtherBarcode(
  otherBarcodeId: string,
  accessToken?: string | null,
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/products/other-barcodes/${encodeURIComponent(
      otherBarcodeId,
    )}`,
    {
      method: 'DELETE',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!response.ok && response.status !== 204) {
    throw new Error(await extractApiErrorMessage(response));
  }
}
