import { SaleItemRecord } from '../types/billing';
import { VariantLabelInfo } from './whatsappBill';

/** Product details of a sale line; undefined for a calculator line. */
export function saleItemLabel(
  item: Pick<SaleItemRecord, 'variant_id'> | undefined,
  labels: Record<string, VariantLabelInfo>,
): VariantLabelInfo | undefined {
  return item?.variant_id ? labels[item.variant_id] : undefined;
}

/** Calculator lines have no product, only an optional typed name. */
export function saleItemName(
  item: Pick<SaleItemRecord, 'item_name'> | undefined,
  info: VariantLabelInfo | undefined,
  index: number,
): string {
  return info?.productName || item?.item_name?.trim() || `Item ${index + 1}`;
}
