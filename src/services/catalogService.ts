import { API_BASE_URL, resolveApiStoreId } from '../config/api';
import {
  BrandRecord,
  CatalogItem,
  CatalogKind,
  CategoryRecord,
  CreateCatalogItemRequest,
  UpdateCatalogItemRequest,
} from '../types/catalog';
import { buildApiHeaders, extractApiErrorMessage } from './apiHelpers';

function parseCatalogList(raw: unknown): CatalogItem[] {
  if (Array.isArray(raw)) {
    return raw as CatalogItem[];
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      return obj.items as CatalogItem[];
    }
    if (Array.isArray(obj.categories)) {
      return obj.categories as CatalogItem[];
    }
    if (Array.isArray(obj.brands)) {
      return obj.brands as CatalogItem[];
    }
  }
  return [];
}

function singularLabel(kind: CatalogKind): string {
  return kind === 'categories' ? 'category' : 'brand';
}

export async function fetchCatalogItems(
  kind: CatalogKind,
  storeId?: string | null,
  accessToken?: string | null,
): Promise<CatalogItem[]> {
  const apiStoreId = resolveApiStoreId(storeId);
  const query = `store_id=${encodeURIComponent(apiStoreId)}`;

  const response = await fetch(`${API_BASE_URL}/${kind}?${query}`, {
    method: 'GET',
    headers: buildApiHeaders(accessToken, false),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  return parseCatalogList(await response.json());
}

export async function createCatalogItem(
  kind: CatalogKind,
  name: string,
  storeId?: string | null,
  accessToken?: string | null,
): Promise<CatalogItem> {
  const apiStoreId = resolveApiStoreId(storeId);
  const body: CreateCatalogItemRequest = {
    store_id: apiStoreId,
    name: name.trim(),
  };

  const response = await fetch(`${API_BASE_URL}/${kind}`, {
    method: 'POST',
    headers: buildApiHeaders(accessToken, true),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  return (await response.json()) as CatalogItem;
}

export async function updateCatalogItem(
  kind: CatalogKind,
  itemId: string,
  name: string,
  accessToken?: string | null,
): Promise<CatalogItem> {
  const body: UpdateCatalogItemRequest = {
    name: name.trim(),
  };

  const response = await fetch(
    `${API_BASE_URL}/${kind}/${encodeURIComponent(itemId)}`,
    {
      method: 'PUT',
      headers: buildApiHeaders(accessToken, true),
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    throw new Error(await extractApiErrorMessage(response));
  }

  return (await response.json()) as CatalogItem;
}

export async function deleteCatalogItem(
  kind: CatalogKind,
  itemId: string,
  accessToken?: string | null,
): Promise<void> {
  const response = await fetch(
    `${API_BASE_URL}/${kind}/${encodeURIComponent(itemId)}`,
    {
      method: 'DELETE',
      headers: buildApiHeaders(accessToken, false),
    },
  );

  if (!response.ok) {
    const serverMessage = await extractApiErrorMessage(response);
    if (
      response.status === 409 &&
      serverMessage.startsWith('Request failed with status')
    ) {
      throw new Error(
        `Cannot delete this ${singularLabel(kind)} because one or more products still reference it.`,
      );
    }
    throw new Error(serverMessage);
  }
}

export function fetchCategories(
  storeId?: string | null,
  accessToken?: string | null,
): Promise<CategoryRecord[]> {
  return fetchCatalogItems('categories', storeId, accessToken);
}

export function createCategory(
  name: string,
  storeId?: string | null,
  accessToken?: string | null,
): Promise<CategoryRecord> {
  return createCatalogItem('categories', name, storeId, accessToken);
}

export function updateCategory(
  categoryId: string,
  name: string,
  accessToken?: string | null,
): Promise<CategoryRecord> {
  return updateCatalogItem('categories', categoryId, name, accessToken);
}

export function deleteCategory(
  categoryId: string,
  accessToken?: string | null,
): Promise<void> {
  return deleteCatalogItem('categories', categoryId, accessToken);
}

export function fetchBrands(
  storeId?: string | null,
  accessToken?: string | null,
): Promise<BrandRecord[]> {
  return fetchCatalogItems('brands', storeId, accessToken);
}

export function createBrand(
  name: string,
  storeId?: string | null,
  accessToken?: string | null,
): Promise<BrandRecord> {
  return createCatalogItem('brands', name, storeId, accessToken);
}

export function updateBrand(
  brandId: string,
  name: string,
  accessToken?: string | null,
): Promise<BrandRecord> {
  return updateCatalogItem('brands', brandId, name, accessToken);
}

export function deleteBrand(
  brandId: string,
  accessToken?: string | null,
): Promise<void> {
  return deleteCatalogItem('brands', brandId, accessToken);
}
