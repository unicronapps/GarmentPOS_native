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

export interface SaleItemRequest {
  variant_id: string;
  qty: number;
}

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
  variant_id: string;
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
