export interface ProductRecord {
  id: string;
  store_id: string;
  name: string;
  category: string | null;
  brand: string | null;
  category_id?: string | null;
  brand_id?: string | null;
  hsn_code: string | null;
  gst_rate: number | null;
  mrp: number | null;
  selling_price: number;
  created_at: string;
}

export interface ProductImageRecord {
  id: string;
  product_id: string;
  colour: string;
  image_uri: string;
}

export interface ProductVariantRecord {
  id: string;
  product_id: string;
  store_id: string;
  size: string;
  colour: string;
  barcode: string;
  mrp: number | null;
  selling_price: number;
  is_active: boolean;
}

export interface ProductVariantDetail extends ProductVariantRecord {
  stock_qty: number;
  low_stock_level: number;
}

export interface ProductDetail {
  product: ProductRecord & {
    low_stock_level: number;
    is_active: boolean;
  };
  product_images: ProductImageRecord[];
  variants: ProductVariantDetail[];
}

export type FetchProductResponse = ProductDetail | null;

export interface ProductChanges {
  name?: string;
  category?: string | null;
  brand?: string | null;
  category_id?: string | null;
  brand_id?: string | null;
  hsn_code?: string | null;
  gst_rate?: number | null;
  mrp?: number | null;
  selling_price?: number;
  low_stock_level?: number;
}

export interface VariantUpdatePatch {
  id: string;
  mrp?: number | null;
  selling_price?: number;
  low_stock_level?: number;
  is_active?: boolean;
}

export interface UpdateProductRequest {
  product_id: string;
  store_id: string;
  product_changes?: ProductChanges;
  product_images_upserted?: ProductImageRecord[];
  product_images_removed?: string[];
  variant_updates?: VariantUpdatePatch[];
  new_variants?: ProductVariantRecord[];
  stock_movements?: StockMovementRecord[];
}

export interface UpdateProductResponse {
  success: boolean;
  data: ProductDetail;
  updated_at: string;
}

export type StockMovementReason = 'purchase';

export type StockMovementHistoryReason =
  | 'purchase'
  | 'sale'
  | 'return'
  | 'damage'
  | 'correction';

export interface StockMovementItem {
  id: string;
  store_id: string;
  variant_id: string;
  qty: number;
  reason: StockMovementHistoryReason | string;
  sale_id: string | null;
  return_id: string | null;
  staff_id: string;
  created_at: string;
  size?: string;
  colour?: string;
  barcode?: string;
}

export interface StockMovementRecord {
  id: string;
  store_id: string;
  variant_id: string;
  qty_delta: number;
  reason: StockMovementReason;
  created_at: string;
}

export interface SaveProductRequest {
  product: ProductRecord;
  product_images: ProductImageRecord[];
  variants: ProductVariantRecord[];
  stock_movements: StockMovementRecord[];
}

export interface SaveProductResponse {
  success: boolean;
  deduplicated: boolean;
  product: ProductRecord;
  product_images: ProductImageRecord[];
  variants: ProductVariantRecord[];
  stock_movements: StockMovementRecord[];
  saved_at: string;
}

export interface CreateProductVariantPayload {
  size: string;
  colour: string;
  barcode: string;
  selling_price: number;
  mrp?: number | null;
  low_stock_level: number;
  opening_qty: number;
}

export interface CreateProductImagePayload {
  colour: string;
  url: string;
}

export interface CreateProductApiRequest {
  store_id: string;
  staff_id: string;
  name: string;
  category: string | null;
  brand: string | null;
  category_id?: string | null;
  brand_id?: string | null;
  hsn_code: string | null;
  gst_rate: number;
  variants: CreateProductVariantPayload[];
  images: CreateProductImagePayload[];
}

export interface ApiProductVariantResponse {
  id: string;
  product_id?: string;
  store_id?: string;
  size: string;
  colour: string;
  barcode: string;
  mrp?: number | string | null;
  selling_price: number | string;
  stock_qty?: number;
  low_stock_level: number;
  is_active?: boolean;
}

export interface ApiVariantByBarcodeResponse extends ApiProductVariantResponse {
  product_name: string;
  category?: string | null;
  brand?: string | null;
  gst_rate?: number | string;
  image_url?: string | null;
  images?: ApiProductImageResponse[];
}

export interface ApiProductImageResponse {
  id: string;
  store_id?: string;
  product_id?: string;
  colour: string | null;
  url: string;
}

export interface CreateProductApiResponse {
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
  variants: ApiProductVariantResponse[];
  images: ApiProductImageResponse[];
}

export interface ProductSummary {
  id: string;
  store_id: string;
  name: string;
  category: string | null;
  brand: string | null;
  category_id?: string | null;
  brand_id?: string | null;
  hsn_code: string | null;
  gst_rate: number;
  is_active: boolean;
  created_at: string;
}

export interface UpdateProductVariantApiPayload {
  id?: string;
  size: string;
  colour: string;
  barcode: string;
  selling_price: number;
  mrp?: number | null;
  low_stock_level: number;
  opening_qty?: number;
  is_active?: boolean;
}

export interface UpdateProductImageApiPayload {
  id?: string;
  colour: string;
  url: string;
}

export interface UpdateProductApiRequest {
  store_id: string;
  staff_id: string;
  name: string;
  category: string | null;
  brand: string | null;
  category_id?: string | null;
  brand_id?: string | null;
  hsn_code: string | null;
  gst_rate: number;
  variants: UpdateProductVariantApiPayload[];
  images: UpdateProductImageApiPayload[];
}

export interface PrintableVariantLabel {
  variantId: string;
  productName: string;
  size: string;
  colour: string;
  barcode: string;
  sellingPrice: number;
  quantity: number;
}

export interface PrintLabelsResult {
  queued: boolean;
  totalLabels: number;
  items: Array<{
    variantId: string;
    barcode: string;
    copies: number;
  }>;
}

export interface VariantCellState {
  variantId: string;
  stockMovementId: string;
  barcode: string;
  quantityText: string;
  disabled: boolean;
  mrpOverride: string;
  sellingPriceOverride: string;
  isExisting?: boolean;
  existingStockQty?: number;
}

export interface VariantOtherBarcodeRecord {
  id: string;
  store_id: string;
  variant_id: string;
  barcode: string;
  created_at: string;
}
