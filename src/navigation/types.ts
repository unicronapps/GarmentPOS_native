import { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Home: undefined;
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
};
