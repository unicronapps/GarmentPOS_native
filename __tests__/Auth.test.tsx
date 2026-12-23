import React from 'react';
import { Alert } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../App';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import {
  AUTH_STORAGE_KEY,
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from '../src/storage/authStorage';
import {
  API_BASE_URL,
  MissingSessionError,
  requireStaffId,
  requireStoreId,
} from '../src/config/api';
import { verifyOtp } from '../src/services/authService';
import { fetchSales } from '../src/services/salesService';
import { TEST_STORE_ID } from '../jest/testIds';
import { StaffProfile, StoreProfile, TenantAuthData } from '../src/types/auth';

const staffFixture: StaffProfile = {
  id: 'd819d902-4edf-4615-83d8-a4c3107be02a',
  store_id: '034b00a6-5595-4647-865b-cb83a482efbc',
  name: 'Ramesh Kumar',
  phone: '9876543210',
  role: 'seller',
};

const storeFixture: StoreProfile = {
  id: '034b00a6-5595-4647-865b-cb83a482efbc',
  name: 'Demo 1 Garment Store',
  subdomain: 'demo-garmentss',
  phone: '8888888888',
  address: '123 Market Street',
  gstin: '22AAAAA0000A1Z5',
  upi_id: 'demo@upi',
  points_per_100: '1.00',
  rupees_per_point: '0.50',
  next_bill_no: '1',
  created_at: '2026-12-17T05:00:25.663Z',
};

const JWT_TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdGFmZl9pZCI6ImQ4MTlkOTAyLTRlZGYtNDYxNS04M2Q4LWE0YzMxMDdiZTAyYSIsInN0b3JlX2lkIjoiMDM0YjAwYTYtNTU5NS00NjQ3LTg2NWItY2I4M2E0ODJlZmJjIiwicm9sZSI6InNlbGxlciIsInN0b3JlX25hbWUiOiJEZW1vIDEgR2FybWVudCBTdG9yZSIsImlhdCI6MTc5NzQ4NTA2MywiZXhwIjoxNzk3NTI4MjYzfQ.i9RWdjTntYt0b9_jLjNafsBl24TUgOlbLeG4Z8rixAo';

const sampleSession: TenantAuthData = {
  storeName: 'Silk & Stitch Boutique',
  storeId: TEST_STORE_ID,
  phoneNumber: '9876544321',
  accessToken: 'dummy-token-4321-abc',
  validPlan: 'PRO',
  validUpto: '2027-12-13',
};

const fullOtpSession: TenantAuthData = {
  storeName: storeFixture.name,
  storeId: storeFixture.id,
  phoneNumber: staffFixture.phone,
  accessToken: JWT_TOKEN,
  validPlan: 'ACTIVE',
  validUpto: '2026-12-18T05:00:00.000Z',
  staff: staffFixture,
  store: storeFixture,
};

describe('Auth OTP flow, global staff/store state, and Bearer token', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    // Before the test token expires, so stored sessions stay valid
    jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-12-17T06:00:00.000Z'));
    await AsyncStorage.clear();

    (globalThis as { fetch?: unknown }).fetch = jest.fn(
      async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (url === `${API_BASE_URL}/auth/send-otp` && method === 'POST') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            phone?: string;
          };
          if (body.phone === '9876543210') {
            return {
              ok: true,
              status: 200,
              json: async () => ({ message: 'OTP sent' }),
            };
          }
          return {
            ok: false,
            status: 404,
            text: async () =>
              JSON.stringify({
                error: 'No staff found with this phone number',
              }),
          };
        }

        if (url === `${API_BASE_URL}/auth/verify-otp` && method === 'POST') {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            phone?: string;
            otp?: string;
          };
          if (body.phone === '9876543210' && body.otp === '1234') {
            return {
              ok: true,
              status: 200,
              json: async () => ({
                token: JWT_TOKEN,
                staff: staffFixture,
                store: storeFixture,
              }),
            };
          }
          return {
            ok: false,
            status: 401,
            text: async () => JSON.stringify({ error: 'Invalid OTP' }),
          };
        }

        if (url.startsWith(`${API_BASE_URL}/products?`) && method === 'GET') {
          return {
            ok: true,
            status: 200,
            json: async () => [],
          };
        }

        return {
          ok: true,
          status: 200,
          json: async () => [],
        };
      },
    );
  });

  test('saves, loads, and clears tenant auth with staff and store details in AsyncStorage', async () => {
    await saveAuthSession(sampleSession);
    const rawSample = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    expect(JSON.parse(rawSample as string)).toEqual(sampleSession);
    expect(await loadAuthSession()).toEqual(sampleSession);

    await saveAuthSession(fullOtpSession);
    const loadedFull = await loadAuthSession();
    expect(loadedFull).toEqual(fullOtpSession);
    expect(loadedFull?.staff).toEqual(staffFixture);
    expect(loadedFull?.store).toEqual(storeFixture);

    await clearAuthSession();
    expect(await loadAuthSession()).toBeNull();
  });

  test('runs send-otp and verify-otp flow, persists token/staff/store, and sends Bearer token on API calls', async () => {
    const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(<App />);
      });

      // Invalid short phone fails locally before network call
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'phone-number-input' })
          .props.onChangeText('123');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'send-otp-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'auth-error-banner' }),
      ).toBeTruthy();

      // Unknown phone hits /auth/send-otp and shows 404 server message
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'phone-number-input' })
          .props.onChangeText('0000000000');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'send-otp-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'auth-error-banner' }).props.children
          .props.children,
      ).toBe('No staff found with this phone number');

      // Existing staff phone sends OTP and advances to step 2
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'phone-number-input' })
          .props.onChangeText('9876543210');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'send-otp-button' })
          .props.onPress();
      });
      expect(tree.root.findByProps({ testID: 'otp-input' })).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'auth-info-banner' }),
      ).toBeTruthy();

      // Wrong OTP shows 401 error and does not persist session
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'otp-input' })
          .props.onChangeText('0000');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'verify-otp-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'auth-error-banner' }),
      ).toBeTruthy();
      expect(await loadAuthSession()).toBeNull();

      // Correct OTP signs in, persists JWT/staff/store, and navigates to Home
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'otp-input' })
          .props.onChangeText('1234');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'verify-otp-button' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'home-store-banner' }),
      ).toBeTruthy();

      const persisted = await loadAuthSession();
      expect(persisted?.accessToken).toBe(JWT_TOKEN);
      expect(persisted?.staff).toEqual(staffFixture);
      expect(persisted?.store).toEqual(storeFixture);
      expect(persisted?.storeId).toBe(storeFixture.id);
      expect(persisted?.storeName).toBe(storeFixture.name);

      // Verify subsequent HomeScreen GET /products uses store.id and Bearer token
      const productsCall = fetchMock.mock.calls.find(
        call =>
          String(call[0]) ===
          `${API_BASE_URL}/products?store_id=${encodeURIComponent(
            storeFixture.id,
          )}`,
      );
      expect(productsCall).toBeTruthy();
      expect(
        (productsCall![1] as { headers?: Record<string, string> }).headers
          ?.Authorization,
      ).toBe(`Bearer ${JWT_TOKEN}`);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('restores existing session with staff and store on app launch without login', async () => {
    await saveAuthSession(fullOtpSession);

    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(<App />);
      });

      expect(
        tree.root.findByProps({ testID: 'home-store-banner' }),
      ).toBeTruthy();
      expect(
        tree.root.findAllByProps({ testID: 'send-otp-button' }),
      ).toHaveLength(0);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('exposes staff and store in global AuthContext and clears them on Sign Out', async () => {
    await saveAuthSession(fullOtpSession);

    let authSnapshot: ReturnType<typeof useAuth> | undefined;
    function AuthProbe() {
      authSnapshot = useAuth();
      return null;
    }

    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <AuthProbe />
            <SettingsScreen />
          </AuthProvider>,
        );
      });

      expect(authSnapshot?.isAuthenticated).toBe(true);
      expect(authSnapshot?.staff).toEqual(staffFixture);
      expect(authSnapshot?.store).toEqual(storeFixture);
      expect(authSnapshot?.accessToken).toBe(JWT_TOKEN);
      expect(
        tree.root.findByProps({ testID: 'settings-staff-card' }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'settings-tenant-card' }),
      ).toBeTruthy();

      jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
        buttons?.find(button => button.style === 'destructive')?.onPress?.();
      });
      const signOutButton = tree.root.findByProps({
        testID: 'sign-out-button',
      });
      await ReactTestRenderer.act(async () => {
        await signOutButton.props.onPress();
      });

      expect(authSnapshot?.isAuthenticated).toBe(false);
      expect(authSnapshot?.tenant).toBeNull();
      expect(authSnapshot?.staff).toBeNull();
      expect(authSnapshot?.store).toBeNull();
      expect(authSnapshot?.accessToken).toBeNull();
      expect(await loadAuthSession()).toBeNull();
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});

describe('a session belongs to one store only', () => {
  const NOW = Date.parse('2026-12-17T06:00:00.000Z');

  beforeEach(async () => {
    jest.restoreAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    await AsyncStorage.clear();
  });

  test('requests never fall back to a fixed store or staff', () => {
    expect(() => requireStoreId(undefined)).toThrow(MissingSessionError);
    expect(() => requireStoreId('  ')).toThrow(MissingSessionError);
    expect(() => requireStaffId(null)).toThrow(MissingSessionError);
    expect(requireStoreId(storeFixture.id)).toBe(storeFixture.id);
  });

  test('an expired session is not restored', async () => {
    await saveAuthSession({
      ...fullOtpSession,
      validUpto: new Date(NOW - 1000).toISOString(),
    });
    expect(await loadAuthSession()).toBeNull();
    expect(await AsyncStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  test('sign-in is refused when the staff is from another store', async () => {
    (globalThis as { fetch?: unknown }).fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        token: JWT_TOKEN,
        staff: { ...staffFixture, store_id: 'some-other-store' },
        store: storeFixture,
      }),
    }));
    await expect(verifyOtp('9876543210', '1234')).rejects.toThrow(
      'Invalid authentication response',
    );
  });

  test('a token the server rejects signs the app out', async () => {
    await saveAuthSession(fullOtpSession);
    let auth: ReturnType<typeof useAuth> | undefined;
    function AuthProbe() {
      auth = useAuth();
      return null;
    }
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>,
      );
    });
    expect(auth?.isAuthenticated).toBe(true);

    (globalThis as { fetch?: unknown }).fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      text: async () => '{"error":"jwt expired"}',
    }));
    await ReactTestRenderer.act(async () => {
      await expect(
        fetchSales(storeFixture.id, undefined, JWT_TOKEN),
      ).rejects.toThrow('Please sign in again');
    });

    expect(auth?.isAuthenticated).toBe(false);
    expect(await loadAuthSession()).toBeNull();
    await ReactTestRenderer.act(async () => tree.unmount());
  });
});
