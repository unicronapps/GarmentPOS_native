export interface TenantAuthData {
  storeName: string;
  storeId: string;
  phoneNumber: string;
  accessToken: string;
  validPlan: string | boolean;
  validUpto: string;
}

export interface LoginCredentials {
  phoneNumber: string;
  password: string;
  storeName?: string;
}
