export type CatalogKind = 'categories' | 'brands';

export interface CatalogItem {
  id: string;
  store_id: string;
  name: string;
  created_at?: string;
}

export type CategoryRecord = CatalogItem;
export type BrandRecord = CatalogItem;

export interface CreateCatalogItemRequest {
  store_id: string;
  name: string;
}

export interface UpdateCatalogItemRequest {
  name: string;
}
