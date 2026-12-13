import { ProductFormErrors } from '../components/product/ProductFormFields';

interface ValidationInput {
  name: string;
  sellingPrice: string;
  costPrice: string;
  gstRate: string;
  lowStockLevel?: string;
  validateLowStock?: boolean;
  totalVariants: number;
}

export function validateProductFields({
  name,
  sellingPrice,
  costPrice,
  gstRate,
  lowStockLevel = '',
  validateLowStock = false,
  totalVariants,
}: ValidationInput): ProductFormErrors {
  const nextErrors: ProductFormErrors = {};

  if (!name.trim()) {
    nextErrors.name = 'Product name is required.';
  }

  const trimmedSelling = sellingPrice.trim();
  const parsedSelling = Number(trimmedSelling);
  if (
    !trimmedSelling ||
    !Number.isFinite(parsedSelling) ||
    parsedSelling <= 0
  ) {
    nextErrors.sellingPrice = 'Enter a valid selling price greater than 0.';
  }

  const trimmedCost = costPrice.trim();
  if (trimmedCost) {
    const parsedCost = Number(trimmedCost);
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      nextErrors.costPrice = 'Cost price must be 0 or greater.';
    }
  }

  const trimmedGst = gstRate.trim();
  if (trimmedGst) {
    const parsedGst = Number(trimmedGst);
    if (!Number.isFinite(parsedGst) || parsedGst < 0 || parsedGst > 100) {
      nextErrors.gstRate = 'GST rate must be between 0 and 100.';
    }
  }

  if (validateLowStock) {
    const trimmedLow = lowStockLevel.trim();
    const parsedLow = Number(trimmedLow);
    if (
      !trimmedLow ||
      !Number.isInteger(parsedLow) ||
      parsedLow < 0
    ) {
      nextErrors.lowStockLevel =
        'Low-stock level must be a whole number (0 or greater).';
    }
  }

  if (totalVariants === 0) {
    nextErrors.variants =
      'Enable at least one size and colour combination to save.';
  }

  return nextErrors;
}
