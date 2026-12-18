export interface StaffProfile {
  id: string;
  store_id: string;
  name: string;
  phone: string;
  role: string;
}

export interface StoreProfile {
  id: string;
  name: string;
  subdomain: string | null;
  phone: string;
  address: string | null;
  gstin: string | null;
  upi_id: string | null;
  points_per_100: string | number;
  rupees_per_point: string | number;
  next_bill_no: string | number;
  created_at: string;
}

export interface SendOtpResponse {
  message?: string;
}

export interface VerifyOtpResponse {
  token: string;
  staff: StaffProfile;
  store: StoreProfile;
}

export interface TenantAuthData {
  storeName: string;
  storeId: string;
  phoneNumber: string;
  accessToken: string;
  validPlan: string | boolean;
  validUpto: string;
  staff?: StaffProfile | null;
  store?: StoreProfile | null;
}
