import { resolveApiStoreId, STATIC_STAFF_ID } from '../config/api';
import {
  ProductChanges,
  ProductDetail,
  ProductImageRecord,
  ProductVariantRecord,
  StockMovementRecord,
  UpdateProductApiRequest,
  UpdateProductImageApiPayload,
  UpdateProductRequest,
  UpdateProductVariantApiPayload,
  VariantCellState,
  VariantUpdatePatch,
} from '../types/product';
import { getVariantCellKey, parseNonNegativeInt } from './variantGrid';

export interface ProductDiffFormInput {
  name: string;
  category: string;
  brand: string;
  categoryId?: string | null;
  brandId?: string | null;
  hsnCode: string;
  gstRate: string;
  mrp: string;
  sellingPrice: string;
  lowStockLevel: string;
  effectiveColours: string[];
  effectiveSizes: string[];
  photosByColour: Record<string, string>;
  cells: Record<string, VariantCellState>;
  getOrCreateImageId: (colourKey: string) => string;
  staffId?: string;
}

export interface ProductDiffResult {
  hasChanges: boolean;
  payload: UpdateProductRequest;
  apiPayload: UpdateProductApiRequest;
}

export function computeProductUpdateDiff(
  original: ProductDetail,
  input: ProductDiffFormInput,
): ProductDiffResult {
  const productId = original.product.id;
  const storeId = resolveApiStoreId(original.product.store_id);
  const now = new Date().toISOString();

  const nextName = input.name.trim();
  const nextCategory = input.category.trim() || null;
  const nextBrand = input.brand.trim() || null;
  const nextCategoryId =
    input.categoryId !== undefined
      ? input.categoryId || null
      : (original.product.category_id ?? null);
  const nextBrandId =
    input.brandId !== undefined
      ? input.brandId || null
      : (original.product.brand_id ?? null);
  const nextHsn = input.hsnCode.trim() || null;
  const nextGst = input.gstRate.trim() ? Number(input.gstRate.trim()) : null;
  const nextMrp = input.mrp.trim() ? Number(input.mrp.trim()) : null;
  const nextSelling = Number(input.sellingPrice.trim());
  const nextLowStock = Number(input.lowStockLevel.trim());

  const productChanges: ProductChanges = {};
  if (nextName !== original.product.name) {
    productChanges.name = nextName;
  }
  if (nextCategory !== original.product.category) {
    productChanges.category = nextCategory;
  }
  if (nextBrand !== original.product.brand) {
    productChanges.brand = nextBrand;
  }
  if (nextCategoryId !== (original.product.category_id ?? null)) {
    productChanges.category_id = nextCategoryId;
  }
  if (nextBrandId !== (original.product.brand_id ?? null)) {
    productChanges.brand_id = nextBrandId;
  }
  if (nextHsn !== original.product.hsn_code) {
    productChanges.hsn_code = nextHsn;
  }
  if (nextGst !== original.product.gst_rate) {
    productChanges.gst_rate = nextGst;
  }
  if (nextMrp !== original.product.mrp) {
    productChanges.mrp = nextMrp;
  }
  if (
    Number.isFinite(nextSelling) &&
    nextSelling !== original.product.selling_price
  ) {
    productChanges.selling_price = nextSelling;
  }
  if (
    Number.isInteger(nextLowStock) &&
    nextLowStock !== original.product.low_stock_level
  ) {
    productChanges.low_stock_level = nextLowStock;
  }

  // Photos diff + PUT images list
  const origImagesByColour = new Map<string, ProductImageRecord>();
  for (const img of original.product_images) {
    origImagesByColour.set(img.colour.trim().toLowerCase(), img);
  }

  const imagesUpserted: ProductImageRecord[] = [];
  const imagesRemoved: string[] = [];
  const apiImages: UpdateProductImageApiPayload[] = [];

  for (const colour of input.effectiveColours) {
    const colourKey = colour.trim().toLowerCase();
    const currentUri = input.photosByColour[colourKey];
    const origImg = origImagesByColour.get(colourKey);

    if (currentUri) {
      apiImages.push({
        ...(origImg ? { id: origImg.id } : {}),
        colour,
        url: currentUri,
      });
    }

    if (currentUri && currentUri !== origImg?.image_uri) {
      imagesUpserted.push({
        id: origImg?.id ?? input.getOrCreateImageId(colourKey),
        product_id: productId,
        colour,
        image_uri: currentUri,
      });
    }
  }

  for (const origImg of original.product_images) {
    const colourKey = origImg.colour.trim().toLowerCase();
    if (!input.photosByColour[colourKey]) {
      imagesRemoved.push(origImg.id);
    }
  }

  // Existing variants diff + PUT variants list
  const existingKeys = new Set<string>();
  const variantUpdates: VariantUpdatePatch[] = [];
  const apiVariants: UpdateProductVariantApiPayload[] = [];

  for (const origVariant of original.variants) {
    const key = getVariantCellKey(origVariant.colour, origVariant.size);
    existingKeys.add(key);
    const cell = input.cells[key];

    const nextIsActive = cell ? !cell.disabled : origVariant.is_active;
    const resolvedMrp = cell?.mrpOverride.trim()
      ? Number(cell.mrpOverride.trim())
      : nextMrp;
    const resolvedSelling = cell?.sellingPriceOverride.trim()
      ? Number(cell.sellingPriceOverride.trim())
      : Number.isFinite(nextSelling)
        ? nextSelling
        : origVariant.selling_price;
    const resolvedLowStock = Number.isInteger(nextLowStock)
      ? nextLowStock
      : origVariant.low_stock_level;

    apiVariants.push({
      id: origVariant.id,
      size: origVariant.size,
      colour: origVariant.colour,
      barcode: origVariant.barcode,
      selling_price: resolvedSelling,
      ...(resolvedMrp !== null ? { mrp: resolvedMrp } : {}),
      low_stock_level: resolvedLowStock,
      is_active: nextIsActive,
    });

    if (!cell) {
      continue;
    }

    const patch: VariantUpdatePatch = { id: origVariant.id };
    let variantChanged = false;

    if (resolvedMrp !== origVariant.mrp) {
      patch.mrp = resolvedMrp;
      variantChanged = true;
    }
    if (
      Number.isFinite(resolvedSelling) &&
      resolvedSelling !== origVariant.selling_price
    ) {
      patch.selling_price = resolvedSelling;
      variantChanged = true;
    }
    if (resolvedLowStock !== origVariant.low_stock_level) {
      patch.low_stock_level = resolvedLowStock;
      variantChanged = true;
    }
    if (nextIsActive !== origVariant.is_active) {
      patch.is_active = nextIsActive;
      variantChanged = true;
    }

    if (variantChanged) {
      variantUpdates.push(patch);
    }
  }

  // New variants + purchase stock movements
  const newVariants: ProductVariantRecord[] = [];
  const stockMovements: StockMovementRecord[] = [];

  for (const colour of input.effectiveColours) {
    for (const size of input.effectiveSizes) {
      const key = getVariantCellKey(colour, size);
      if (existingKeys.has(key)) {
        continue;
      }

      const cell = input.cells[key];
      if (!cell || cell.disabled) {
        continue;
      }

      const qty = parseNonNegativeInt(cell.quantityText);
      const resolvedMrp = cell.mrpOverride.trim()
        ? Number(cell.mrpOverride.trim())
        : nextMrp;
      const resolvedSelling = cell.sellingPriceOverride.trim()
        ? Number(cell.sellingPriceOverride.trim())
        : nextSelling;
      const resolvedLowStock = Number.isInteger(nextLowStock)
        ? nextLowStock
        : original.product.low_stock_level;

      newVariants.push({
        id: cell.variantId,
        product_id: productId,
        store_id: storeId,
        size,
        colour,
        barcode: cell.barcode,
        mrp: resolvedMrp,
        selling_price: resolvedSelling,
        is_active: true,
      });

      apiVariants.push({
        size,
        colour,
        barcode: cell.barcode,
        selling_price: resolvedSelling,
        ...(resolvedMrp !== null ? { mrp: resolvedMrp } : {}),
        low_stock_level: resolvedLowStock,
        opening_qty: qty,
      });

      if (qty > 0) {
        stockMovements.push({
          id: cell.stockMovementId,
          store_id: storeId,
          variant_id: cell.variantId,
          qty_delta: qty,
          reason: 'purchase',
          created_at: now,
        });
      }
    }
  }

  const hasProductChanges = Object.keys(productChanges).length > 0;
  const hasChanges =
    hasProductChanges ||
    imagesUpserted.length > 0 ||
    imagesRemoved.length > 0 ||
    variantUpdates.length > 0 ||
    newVariants.length > 0;

  const payload: UpdateProductRequest = {
    product_id: productId,
    store_id: storeId,
    ...(hasProductChanges ? { product_changes: productChanges } : {}),
    ...(imagesUpserted.length > 0
      ? { product_images_upserted: imagesUpserted }
      : {}),
    ...(imagesRemoved.length > 0
      ? { product_images_removed: imagesRemoved }
      : {}),
    ...(variantUpdates.length > 0 ? { variant_updates: variantUpdates } : {}),
    ...(newVariants.length > 0 ? { new_variants: newVariants } : {}),
    ...(stockMovements.length > 0 ? { stock_movements: stockMovements } : {}),
  };

  const apiPayload: UpdateProductApiRequest = {
    store_id: storeId,
    staff_id: input.staffId ?? STATIC_STAFF_ID,
    name: nextName,
    category: nextCategory,
    brand: nextBrand,
    category_id: nextCategoryId,
    brand_id: nextBrandId,
    hsn_code: nextHsn,
    gst_rate: nextGst ?? 0,
    variants: apiVariants,
    images: apiImages,
  };

  return {
    hasChanges,
    payload,
    apiPayload,
  };
}
