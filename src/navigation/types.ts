import { NavigatorScreenParams } from '@react-navigation/native';
import { CustomerRecord, SaleRecord } from '../types/billing';
import { VariantLabelInfo } from '../utils/whatsappBill';

export type MainTabParamList = {
  Home: undefined;
  Bills: { customerId?: string; customerName?: string } | undefined;
  Customers: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  Details: undefined;
  AddProduct: undefined;
  ProductDetails: { productId: string };
  EditProduct: { productId: string };
  StockMovements: {
    productId: string;
    productName?: string;
    variantId?: string;
  };
  CreateBill: undefined;
  BillDetails: {
    saleId: string;
    initialSale?: SaleRecord;
    customer?: CustomerRecord | null;
    variantLabels?: Record<string, VariantLabelInfo>;
  };
  CustomerBills: { customerId: string; customerName?: string };
  CustomerDetails: { customerId: string; customerName?: string };
};
