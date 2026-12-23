import React from 'react';
import { Alert, NativeModules, Vibration } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { AuthProvider } from '../src/context/AuthContext';
import { EditProductScreen } from '../src/screens/EditProductScreen';
import { ProductDetailsScreen } from '../src/screens/ProductDetailsScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF } from '../jest/testIds';
import {
  CreateProductApiResponse,
  VariantOtherBarcodeRecord,
} from '../src/types/product';

const PRODUCT_ID = '5e5ecac6-2841-43c6-ad5d-4186ab8dc2a0';
const VARIANT_ID = '651eb611-b7fe-4845-bd46-579c69826255';

const productFixture: CreateProductApiResponse = {
  id: PRODUCT_ID,
  store_id: TEST_STORE_ID,
  name: "Men's Crew Neck T-Shirt",
  category: 'T-Shirts',
  brand: 'HouseBrand',
  hsn_code: '6109',
  gst_rate: '5.00',
  is_active: true,
  images: [],
  variants: [
    {
      id: VARIANT_ID,
      store_id: TEST_STORE_ID,
      product_id: PRODUCT_ID,
      colour: 'Navy',
      size: 'S',
      barcode: '8901234567890',
      mrp: '499.00',
      selling_price: '399.00',
      stock_qty: 8,
      low_stock_level: 3,
      is_active: true,
    },
  ],
};

function createNav<T extends 'EditProduct' | 'ProductDetails'>(routeName: T) {
  return {
    navigation: {
      navigate: jest.fn(),
      goBack: jest.fn(),
      canGoBack: jest.fn(() => true),
      dispatch: jest.fn(),
      addListener: jest.fn(() => jest.fn()),
    } as unknown as React.ComponentProps<
      typeof EditProductScreen
    >['navigation'] &
      React.ComponentProps<typeof ProductDetailsScreen>['navigation'],
    route: {
      key: `${routeName}-1`,
      name: routeName,
      params: { productId: PRODUCT_ID },
    } as unknown as React.ComponentProps<typeof EditProductScreen>['route'] &
      React.ComponentProps<typeof ProductDetailsScreen>['route'],
  };
}

describe('Variant Other Barcodes management', () => {
  let otherBarcodesStore: VariantOtherBarcodeRecord[];

  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    await saveAuthSession({
      storeName: 'Demo 1 Garment Store',
      storeId: TEST_STORE_ID,
      phoneNumber: '9876543210',
      accessToken: 'jwt-barcode-token',
      validPlan: 'ACTIVE',
      validUpto: '2027-12-31',
      staff: TEST_STAFF,
    });

    otherBarcodesStore = [
      {
        id: 'ob-1',
        store_id: TEST_STORE_ID,
        variant_id: VARIANT_ID,
        barcode: '1234567890123',
        created_at: '2026-12-18T13:05:15.243Z',
      },
    ];

    (globalThis as { fetch?: unknown }).fetch = jest.fn(
      async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/products/${PRODUCT_ID}`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => productFixture,
          };
        }

        if (
          method === 'GET' &&
          url ===
            `${API_BASE_URL}/products/variants/${VARIANT_ID}/other-barcodes`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => [...otherBarcodesStore],
          };
        }

        if (
          method === 'POST' &&
          url ===
            `${API_BASE_URL}/products/variants/${VARIANT_ID}/other-barcodes`
        ) {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            barcode: string;
          };
          if (
            body.barcode === '8901234567890' ||
            otherBarcodesStore.some(item => item.barcode === body.barcode)
          ) {
            return {
              ok: false,
              status: 409,
              text: async () =>
                JSON.stringify({
                  error:
                    'This barcode is already used by Test product 1 (size S, colour Black) as another other-barcode',
                  variant_id: VARIANT_ID,
                }),
            };
          }
          const created: VariantOtherBarcodeRecord = {
            id: `ob-${otherBarcodesStore.length + 1}`,
            store_id: TEST_STORE_ID,
            variant_id: VARIANT_ID,
            barcode: body.barcode,
            created_at: new Date().toISOString(),
          };
          otherBarcodesStore.push(created);
          return {
            ok: true,
            status: 201,
            json: async () => created,
          };
        }

        if (
          method === 'PUT' &&
          url.startsWith(`${API_BASE_URL}/products/other-barcodes/`)
        ) {
          const id = decodeURIComponent(url.split('/').pop() ?? '');
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            barcode: string;
          };
          if (body.barcode === '8901234567890') {
            return {
              ok: false,
              status: 409,
              text: async () =>
                JSON.stringify({
                  error:
                    'This barcode is already used by Test product 1 (size S, colour Black) as another other-barcode',
                  variant_id: VARIANT_ID,
                }),
            };
          }
          const idx = otherBarcodesStore.findIndex(item => item.id === id);
          if (idx >= 0) {
            otherBarcodesStore[idx] = {
              ...otherBarcodesStore[idx],
              barcode: body.barcode,
            };
            return {
              ok: true,
              status: 200,
              json: async () => otherBarcodesStore[idx],
            };
          }
        }

        if (
          method === 'DELETE' &&
          url.startsWith(`${API_BASE_URL}/products/other-barcodes/`)
        ) {
          const id = decodeURIComponent(url.split('/').pop() ?? '');
          otherBarcodesStore = otherBarcodesStore.filter(
            item => item.id !== id,
          );
          return {
            ok: true,
            status: 204,
            text: async () => '',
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

  test('EditProductScreen variant modal supports listing, adding, editing in-place, deleting, and surfacing 409 conflict toast', async () => {
    const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
    (Toast.show as jest.Mock).mockClear();
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const destructive = buttons?.find(btn => btn.style === 'destructive');
      destructive?.onPress?.();
    });

    const { navigation, route } = createNav('EditProduct');
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <EditProductScreen navigation={navigation} route={route} />
          </AuthProvider>,
        );
      });

      // Open existing variant modal ("More")
      await ReactTestRenderer.act(async () => {
        await tree.root.findByProps({ testID: 'more-Navy-S' }).props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'other-barcode-value-ob-1' }).props
          .children,
      ).toBe('1234567890123');

      // Open "+ Add barcode" and trigger 409 duplicate conflict
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'other-barcode-add-toggle' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'other-barcode-add-input' })
          .props.onChangeText('8901234567890');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'other-barcode-add-save' })
          .props.onPress();
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          text2:
            'This barcode is already used by Test product 1 (size S, colour Black) as another other-barcode',
        }),
      );
      expect(
        tree.root.findByProps({ testID: 'other-barcode-error' }).props.children,
      ).toBe(
        'This barcode is already used by Test product 1 (size S, colour Black) as another other-barcode',
      );
      expect(
        tree.root.findByProps({ testID: 'other-barcode-conflict-variant-id' })
          .props.children,
      ).toEqual(['Existing Variant ID: ', VARIANT_ID]);

      // Add a valid manufacturer barcode via Scan camera button
      const playBeepSpy = jest.fn();
      NativeModules.ScanFeedback = { playBeep: playBeepSpy };
      const vibrateSpy = jest
        .spyOn(Vibration, 'vibrate')
        .mockImplementation(() => {});

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'other-barcode-scan-toggle' })
          .props.onPress();
      });

      const scanner = tree.root.findByProps({
        testID: 'other-barcode-camera-scanner',
      });
      await ReactTestRenderer.act(async () => {
        await scanner.props.onReadCode({
          nativeEvent: {
            codeStringValue: '5551234567899',
            codeFormat: 'ean-13',
          },
        });
      });

      expect(playBeepSpy).toHaveBeenCalledWith(false);
      expect(vibrateSpy).toHaveBeenCalledWith(70);
      expect(
        tree.root.findByProps({ testID: 'other-barcode-value-ob-2' }).props
          .children,
      ).toBe('5551234567899');

      // Edit ob-1 in place
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'other-barcode-edit-ob-1' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'other-barcode-edit-input-ob-1' })
          .props.onChangeText('1234567890124');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'other-barcode-edit-save-ob-1' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'other-barcode-value-ob-1' }).props
          .children,
      ).toBe('1234567890124');

      const putCall = fetchMock.mock.calls.find(
        call =>
          String(call[0]) === `${API_BASE_URL}/products/other-barcodes/ob-1` &&
          (call[1] as RequestInit | undefined)?.method === 'PUT',
      );
      expect(putCall).toBeTruthy();
      expect(JSON.parse(String((putCall![1] as RequestInit).body))).toEqual({
        barcode: '1234567890124',
      });
      expect(
        (putCall![1] as { headers?: Record<string, string> }).headers
          ?.Authorization,
      ).toBe('Bearer jwt-barcode-token');

      // Delete ob-2 with confirmation Alert
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'other-barcode-delete-ob-2' })
          .props.onPress();
      });
      expect(Alert.alert).toHaveBeenCalled();
      expect(
        tree.root.findAllByProps({ testID: 'other-barcode-row-ob-2' }),
      ).toHaveLength(0);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('ProductDetailsScreen variant modal renders Other Barcodes for tapped variant', async () => {
    const { navigation, route } = createNav('ProductDetails');
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <ProductDetailsScreen navigation={navigation} route={route} />
          </AuthProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'detail-cell-Navy-S' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'other-barcodes-section' }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'other-barcode-value-ob-1' }).props
          .children,
      ).toBe('1234567890123');
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});
