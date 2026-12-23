import { NavigatorScreenParams } from '@react-navigation/native';
import { CustomerRecord, ReturnRecord, SaleRecord } from '../types/billing';
import { VariantLabelInfo } from '../utils/whatsappBill';
import { ApiVariantByBarcodeResponse } from '../types/product';

export type MainTabParamList = {
  Home: undefined;
  Bills: undefined;
  NewBill: undefined;
  Products: { lowStock?: boolean } | undefined;
  Customers: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  Settings: undefined;
  Printers: undefined;
  BillTemplate: undefined;
  Details: undefined;
  AddProduct: undefined;
  ProductDetails: { productId: string };
  EditProduct: { productId: string };
  StockMovements: {
    productId: string;
    productName?: string;
    variantId?: string;
  };
  CreateBill:
    | {
        initialCustomer?: CustomerRecord | null;
        initialPointsToRedeem?: number;
        exchangeFromBillNo?: number | string;
      }
    | undefined;
  QuickBill: undefined;
  BillSuccess: {
    sale: SaleRecord;
    customer: CustomerRecord | null;
    variantLabels: Record<string, VariantLabelInfo>;
    changeDue?: number;
  };
  BillDetails: {
    saleId: string;
    initialSale?: SaleRecord;
    customer?: CustomerRecord | null;
    variantLabels?: Record<string, VariantLabelInfo>;
  };
  ReturnItems: {
    saleId: string;
    initialSale?: SaleRecord;
    customer?: CustomerRecord | null;
    variantLabels?: Record<string, VariantLabelInfo>;
  };
  ReturnDetails: {
    returnId: string;
    initialReturn?: ReturnRecord;
    billNo?: number;
  };
  CustomerBills: { customerId: string; customerName?: string };
  CustomerDetails: { customerId: string; customerName?: string };
  BrandsAndCategories: { initialTab?: 'categories' | 'brands' } | undefined;
  SearchByBarcode: undefined;
  BarcodeVariantDetails: {
    productId: string;
    variantId: string;
    initialVariant?: ApiVariantByBarcodeResponse;
  };
};
