import { ProductDetail, ProductVariantDetail } from '../types/product';

export function isLowStock(variant: ProductVariantDetail): boolean {
  return variant.is_active && variant.stock_qty <= variant.low_stock_level;
}

export interface StockSummary {
  minPrice: number;
  maxPrice: number;
  pieces: number;
  lowVariants: number;
  imageUri: string | null;
}

/** Price range, stock and photo of a product; null when nothing is on sale. */
export function summarizeStock(detail: ProductDetail): StockSummary | null {
  const active = detail.variants.filter(variant => variant.is_active);
  if (active.length === 0) {
    return null;
  }
  const prices = active.map(variant => variant.selling_price);
  return {
    minPrice: Math.min(...prices),
    maxPrice: Math.max(...prices),
    pieces: active.reduce((sum, variant) => sum + variant.stock_qty, 0),
    lowVariants: active.filter(isLowStock).length,
    imageUri:
      detail.product_images.find(image => isRenderableUri(image.image_uri))
        ?.image_uri ?? null,
  };
}

export function isRenderableUri(uri: string): boolean {
  return /^(https?:\/\/|file:\/\/|content:\/\/|data:)/.test(uri);
}
