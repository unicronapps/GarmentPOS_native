import React from 'react';
import { NativeModules, Vibration } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthProvider } from '../src/context/AuthContext';
import { SearchByBarcodeScreen } from '../src/screens/SearchByBarcodeScreen';
import { BarcodeVariantDetailsScreen } from '../src/screens/BarcodeVariantDetailsScreen';
import { RootStackParamList } from '../src/navigation/types';
import { saveAuthSession } from '../src/storage/authStorage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF } from '../jest/testIds';
import {
  ApiVariantByBarcodeResponse,
  CreateProductApiResponse,
} from '../src/types/product';

type ScreenProps = NativeStackScreenProps<
  RootStackParamList,
  'SearchByBarcode'
>;

const PRODUCT_ID = '5e5ecac6-2841-43c6-ad5d-4186ab8dc2a0';
const VARIANT_ID = 'ad48c885-308f-4d1d-9585-5b46415f73bf';
const OTHER_VARIANT_ID = 'bd48c885-308f-4d1d-9585-5b46415f7399';

const variantFixture: ApiVariantByBarcodeResponse = {
  id: VARIANT_ID,
  product_id: PRODUCT_ID,
  store_id: TEST_STORE_ID,
  size: 'M',
  colour: 'Black',
  barcode: '8901234567890',
  mrp: '499.00',
  selling_price: '399.00',
  stock_qty: 18,
  low_stock_level: 3,
  is_active: true,
  product_name: "Men's Crew Neck T-Shirt",
  category: 'T-Shirts',
  brand: 'HouseBrand',
  gst_rate: '5.00',
};

const fullProductFixture: CreateProductApiResponse = {
  id: PRODUCT_ID,
  store_id: TEST_STORE_ID,
  name: "Men's Crew Neck T-Shirt",
  category: 'T-Shirts',
  brand: 'HouseBrand',
  hsn_code: '6109',
  gst_rate: '5.00',
  is_active: true,
  images: [
    {
      id: 'img-black',
      store_id: TEST_STORE_ID,
      product_id: PRODUCT_ID,
      colour: 'Black',
      url: 'https://example.com/black.jpg',
    },
    {
      id: 'img-white',
      store_id: TEST_STORE_ID,
      product_id: PRODUCT_ID,
      colour: 'White',
      url: 'https://example.com/white.jpg',
    },
  ],
  variants: [
    {
      id: VARIANT_ID,
      store_id: TEST_STORE_ID,
      product_id: PRODUCT_ID,
      size: 'M',
      colour: 'Black',
      barcode: '8901234567890',
      mrp: '499.00',
      selling_price: '399.00',
      stock_qty: 18,
      low_stock_level: 3,
      is_active: true,
    },
    {
      id: OTHER_VARIANT_ID,
      store_id: TEST_STORE_ID,
      product_id: PRODUCT_ID,
      size: 'XL',
      colour: 'White',
      barcode: '8901234567899',
      mrp: '499.00',
      selling_price: '399.00',
      stock_qty: 4,
      low_stock_level: 3,
      is_active: true,
    },
  ],
};

function createMockNavigation() {
  const navigateSpy = jest.fn();
  const listeners: Record<string, Array<() => void>> = {};
  return {
    navigateSpy,
    navigation: {
      navigate: navigateSpy,
      goBack: jest.fn(),
      addListener: jest.fn((event: string, cb: () => void) => {
        listeners[event] = listeners[event] ?? [];
        listeners[event].push(cb);
        return () => {
          listeners[event] = (listeners[event] ?? []).filter(fn => fn !== cb);
        };
      }),
    } as unknown as ScreenProps['navigation'],
    route: {
      key: 'SearchByBarcode-1',
      name: 'SearchByBarcode',
      params: undefined,
    } as ScreenProps['route'],
    emitFocus() {
      (listeners.focus ?? []).forEach(cb => cb());
    },
  };
}

describe('SearchByBarcodeScreen', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    await saveAuthSession({
      storeName: 'Urban Threads POS',
      storeId: TEST_STORE_ID,
      phoneNumber: '9876543210',
      accessToken: 'search-token',
      validPlan: 'PRO',
      validUpto: '2027-12-31',
      staff: TEST_STAFF,
    });

    (globalThis as { fetch?: unknown }).fetch = jest.fn(
      async (input: string | URL) => {
        const url = String(input);
        if (
          url ===
          `${API_BASE_URL}/products/variants/by-barcode?store_id=${encodeURIComponent(
            TEST_STORE_ID,
          )}&barcode=8901234567890`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => variantFixture,
          };
        }

        if (url === `${API_BASE_URL}/products/${PRODUCT_ID}`) {
          return {
            ok: true,
            status: 200,
            json: async () => fullProductFixture,
          };
        }

        if (
          url ===
          `${API_BASE_URL}/products/variants/${VARIANT_ID}/other-barcodes`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => [],
          };
        }

        return {
          ok: false,
          status: 404,
          text: async () => JSON.stringify({ detail: 'Variant not found' }),
        };
      },
    );
  });

  test('opens camera by default and navigates to BarcodeVariantDetails on camera scan', async () => {
    const playBeepSpy = jest.fn();
    NativeModules.ScanFeedback = { playBeep: playBeepSpy };
    const vibrateSpy = jest
      .spyOn(Vibration, 'vibrate')
      .mockImplementation(() => {});
    (Toast.show as jest.Mock).mockClear();

    const { navigation, route, navigateSpy } = createMockNavigation();
    const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <SearchByBarcodeScreen navigation={navigation} route={route} />
          </AuthProvider>,
        );
      });

      const camera = tree.root.findByProps({
        testID: 'search-camera-scanner',
      });
      expect(camera.props.scanBarcode).toBe(true);
      expect(
        tree.root.findByProps({ testID: 'barcode-search-input' }),
      ).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        await camera.props.onReadCode({
          nativeEvent: {
            codeStringValue: '8901234567890',
            codeFormat: 'code-128',
          },
        });
      });

      expect(fetchMock).toHaveBeenCalledWith(
        `${API_BASE_URL}/products/variants/by-barcode?store_id=${encodeURIComponent(
          TEST_STORE_ID,
        )}&barcode=8901234567890`,
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({
            Authorization: 'Bearer search-token',
          }),
        }),
      );
      expect(playBeepSpy).toHaveBeenCalledWith(false);
      expect(vibrateSpy).toHaveBeenCalledWith(70);
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'success',
          text1: 'Scanned',
        }),
      );
      expect(navigateSpy).toHaveBeenCalledWith('BarcodeVariantDetails', {
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        initialVariant: variantFixture,
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('supports manual barcode textbox search, validates empty/404 barcodes, and navigates on match', async () => {
    const playBeepSpy = jest.fn();
    NativeModules.ScanFeedback = { playBeep: playBeepSpy };
    const vibrateSpy = jest
      .spyOn(Vibration, 'vibrate')
      .mockImplementation(() => {});
    (Toast.show as jest.Mock).mockClear();

    const { navigation, route, navigateSpy } = createMockNavigation();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <SearchByBarcodeScreen navigation={navigation} route={route} />
          </AuthProvider>,
        );
      });

      // Empty submit validation
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'barcode-search-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'barcode-search-error' }),
      ).toBeTruthy();
      expect(navigateSpy).not.toHaveBeenCalled();

      // Unknown barcode -> 404 + error feedback
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'barcode-search-input' })
          .props.onChangeText('0000000000');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'barcode-search-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'barcode-search-error' }).props
          .children,
      ).toContain('No product found');
      expect(playBeepSpy).toHaveBeenCalledWith(true);
      expect(vibrateSpy).toHaveBeenCalledWith([0, 90, 60, 90]);
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          text1: 'Barcode Not Found',
        }),
      );
      expect(navigateSpy).not.toHaveBeenCalled();

      // Valid barcode -> opens BarcodeVariantDetails
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'barcode-search-input' })
          .props.onChangeText(' 8901234567890 ');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'barcode-search-button' })
          .props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('BarcodeVariantDetails', {
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        initialVariant: variantFixture,
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('BarcodeVariantDetailsScreen shows only the scanned variant & its colour photo, and navigates to ProductDetails on button press', async () => {
    const navigateSpy = jest.fn();
    const variantNav = {
      navigate: navigateSpy,
      goBack: jest.fn(),
      addListener: jest.fn(() => jest.fn()),
    } as unknown as React.ComponentProps<
      typeof BarcodeVariantDetailsScreen
    >['navigation'];
    const variantRoute = {
      key: 'BarcodeVariantDetails-1',
      name: 'BarcodeVariantDetails',
      params: {
        productId: PRODUCT_ID,
        variantId: VARIANT_ID,
        initialVariant: variantFixture,
      },
    } as unknown as React.ComponentProps<
      typeof BarcodeVariantDetailsScreen
    >['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <BarcodeVariantDetailsScreen
              navigation={variantNav}
              route={variantRoute}
            />
          </AuthProvider>,
        );
      });

      // Shows only the scanned colour photo (Black) and scanned variant details (M, 18 pcs)
      const heroPhoto = tree.root.findByProps({
        testID: 'scanned-variant-photo',
      });
      expect(heroPhoto.props.source).toEqual({
        uri: 'https://example.com/black.jpg',
      });
      expect(
        tree.root.findByProps({ testID: 'scanned-variant-colour' }).props
          .children,
      ).toBe('Black');
      expect(
        tree.root.findByProps({ testID: 'scanned-variant-size' }).props
          .children,
      ).toBe('M');
      expect(
        tree.root.findByProps({ testID: 'scanned-variant-stock' }).props
          .children,
      ).toEqual([18, ' pcs']);
      expect(
        tree.root.findByProps({ testID: 'scanned-variant-barcode' }).props
          .children,
      ).toBe('8901234567890');

      // Does not show the full stock matrix or other colours
      expect(
        tree.root.findAllByProps({ testID: 'detail-cell-White-XL' }),
      ).toHaveLength(0);

      // "See other sizes and colour stock" opens full ProductDetailsScreen
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'see-other-variants-button' })
          .props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('ProductDetails', {
        productId: PRODUCT_ID,
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});
