export interface CustomerRecord {
  id: string;
  store_id: string;
  phone: string;
  name: string | null;
  points_balance: number;
  created_at: string;
}

export interface LoyaltyEntryRecord {
  id: string;
  store_id: string;
  customer_id: string;
  sale_id: string | null;
  return_id: string | null;
  points: number;
  created_at: string;
  bill_no: string | number | null;
}

export interface CreateCustomerRequest {
  store_id: string;
  phone: string;
  name: string | null;
}

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'exchange_credit';

export interface ProductSaleItemRequest {
  variant_id: string;
  qty: number;
}

/** Calculator line: no product, so no stock change. */
export interface CustomSaleItemRequest {
  is_custom: true;
  item_name?: string;
  qty: number;
  unit_price: number;
}

export type SaleItemRequest = ProductSaleItemRequest | CustomSaleItemRequest;

export interface SalePaymentRequest {
  method: PaymentMethod;
  amount: number;
  reference?: string;
}

export interface CreateSaleRequest {
  store_id: string;
  staff_id: string;
  customer_id?: string | null;
  items: SaleItemRequest[];
  discount?: number;
  points_to_redeem?: number;
  payments: SalePaymentRequest[];
}

export interface SaleItemRecord {
  id: string;
  store_id: string;
  sale_id: string;
  /** Null for a calculator line. */
  variant_id: string | null;
  is_custom?: boolean;
  item_name?: string | null;
  qty: number;
  unit_price: number | string;
  unit_cost: number | string;
  gst_rate: number | string;
  line_total: number | string;
}

export interface SalePaymentRecord {
  id: string;
  store_id: string;
  sale_id: string | null;
  return_id: string | null;
  staff_id: string;
  method: PaymentMethod;
  amount: number | string;
  reference: string | null;
  created_at: string;
}

export interface SaleRecord {
  id: string;
  store_id: string;
  bill_no: number;
  customer_id: string | null;
  staff_id: string;
  subtotal: number | string;
  discount: number | string;
  tax: number | string;
  total: number | string;
  created_at: string;
  items?: SaleItemRecord[];
  payments?: SalePaymentRecord[];
  points_redeemed?: number | string;
  points_earned?: number | string;
}

export interface BillCartItem {
  variantId: string;
  productId: string;
  productName: string;
  size: string;
  colour: string;
  barcode: string;
  unitPrice: number;
  gstRate: number;
  stockQty: number;
  qty: number;
}

export type ReturnRefundMethod = 'cash' | 'points';

export interface CreateReturnItemPayload {
  sale_item_id: string;
  qty: number;
  refund_amount: number;
}

export interface CreateReturnRequest {
  store_id: string;
  staff_id: string;
  sale_id: string;
  reason?: string | null;
  refund_method: ReturnRefundMethod;
  items: CreateReturnItemPayload[];
}

export interface ReturnItemRecord {
  id: string;
  store_id: string;
  return_id: string;
  sale_item_id: string;
  qty: number;
  refund_amount: number | string;
}

export interface ReturnRecord {
  id: string;
  store_id: string;
  sale_id: string;
  exchange_sale_id: string | null;
  staff_id: string;
  reason: string | null;
  created_at: string;
  items: ReturnItemRecord[];
  refund_method?: ReturnRefundMethod;
  refund_amount?: number | string;
  payment?: SalePaymentRecord | null;
  payments?: SalePaymentRecord[];
}
