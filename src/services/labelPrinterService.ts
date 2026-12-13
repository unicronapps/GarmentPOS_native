import { PrintableVariantLabel, PrintLabelsResult } from '../types/product';

/**
 * Stub for 50 x 25 mm Code 128 barcode label printing.
 * Defaults copies for each variant to its purchase quantity.
 */
export async function printLabels(
  variants: PrintableVariantLabel[],
  copies?: Record<string, number>,
): Promise<PrintLabelsResult> {
  const items = variants
    .map(variant => {
      const requestedCopies = copies?.[variant.variantId] ?? variant.quantity;
      const normalizedCopies = Math.max(0, Math.floor(requestedCopies));
      return {
        variantId: variant.variantId,
        barcode: variant.barcode,
        copies: normalizedCopies,
      };
    })
    .filter(item => item.copies > 0);

  const totalLabels = items.reduce((sum, item) => sum + item.copies, 0);

  return {
    queued: items.length > 0,
    totalLabels,
    items,
  };
}
