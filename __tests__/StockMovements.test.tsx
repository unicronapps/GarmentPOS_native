import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from '../src/context/AuthContext';
import { ProductDetailsScreen } from '../src/screens/ProductDetailsScreen';
import { StockMovementsScreen } from '../src/screens/StockMovementsScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF } from '../jest/testIds';
import {
  CreateProductApiResponse,
  StockMovementItem,
} from '../src/types/product';

const PRODUCT_ID = '46c98d1a-b75a-40fc-a49d-803c45e505ba';
const VARIANT_M_ID = 'ad48c885-308f-4d1d-9585-5b46415f73bf';
const VARIANT_L_ID = 'bd48c885-308f-4d1d-9585-5b46415f7300';

const productFixture: CreateProductApiResponse = {
  id: PRODUCT_ID,
  store_id: TEST_STORE_ID,
  name: "Men's Crew Neck T-Shirt",
  category: 'T-Shirts',
  brand: 'HouseBrand',
  hsn_code: '6109',
  gst_rate: '5.00',
  is_active: true,
  created_at: '2026-12-13T07:41:49.654Z',
  images: [],
  variants: [
    {
      id: VARIANT_M_ID,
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
      id: VARIANT_L_ID,
      store_id: TEST_STORE_ID,
      product_id: PRODUCT_ID,
      size: 'L',
      colour: 'Black',
      barcode: '8901234567891',
      mrp: '499.00',
      selling_price: '399.00',
      stock_qty: 15,
      low_stock_level: 3,
      is_active: true,
    },
  ],
};

const productMovementsFixture: StockMovementItem[] = [
  {
    id: 'mov-1',
    store_id: TEST_STORE_ID,
    variant_id: VARIANT_M_ID,
    qty: -2,
    reason: 'sale',
    sale_id: 'sale-101',
    return_id: null,
    staff_id: 'staff-1',
    created_at: '2026-12-13T08:00:00.000Z',
  },
  {
    id: 'mov-2',
    store_id: TEST_STORE_ID,
    variant_id: VARIANT_L_ID,
    qty: 15,
    reason: 'purchase',
    sale_id: null,
    return_id: null,
    staff_id: 'staff-1',
    created_at: '2026-12-13T07:30:00.000Z',
  },
  {
    id: 'mov-3',
    store_id: TEST_STORE_ID,
    variant_id: VARIANT_M_ID,
    qty: 20,
    reason: 'purchase',
    sale_id: null,
    return_id: null,
    staff_id: 'staff-1',
    created_at: '2026-12-13T07:00:00.000Z',
  },
];

describe('StockMovementsScreen & ProductDetails navigation', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await saveAuthSession({
      storeName: 'Urban Threads POS',
      storeId: TEST_STORE_ID,
      phoneNumber: '9876543210',
      accessToken: 'dummy-token',
      validPlan: 'PRO',
      validUpto: '2027-12-13',
      staff: TEST_STAFF,
    });
    jest.restoreAllMocks();

    (globalThis as { fetch?: unknown }).fetch = jest.fn(async (url: string) => {
      if (url === `${API_BASE_URL}/products/${PRODUCT_ID}`) {
        return {
          ok: true,
          status: 200,
          json: async () => productFixture,
        };
      }
      if (
        url ===
        `${API_BASE_URL}/stock-movements?store_id=${TEST_STORE_ID}&product_id=${PRODUCT_ID}`
      ) {
        return {
          ok: true,
          status: 200,
          json: async () => productMovementsFixture,
        };
      }
      if (
        url ===
        `${API_BASE_URL}/stock-movements?store_id=${TEST_STORE_ID}&variant_id=${VARIANT_M_ID}`
      ) {
        return {
          ok: true,
          status: 200,
          json: async () =>
            productMovementsFixture.filter(m => m.variant_id === VARIANT_M_ID),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => [],
      };
    });
  });

  test('ProductDetailsScreen navigates to StockMovements per product and per variant', async () => {
    const navigateSpy = jest.fn();
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: navigateSpy,
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof ProductDetailsScreen
    >['navigation'];

    const mockRoute = {
      key: 'ProductDetails-test',
      name: 'ProductDetails',
      params: { productId: PRODUCT_ID },
    } as unknown as React.ComponentProps<typeof ProductDetailsScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <ProductDetailsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      // Navigate per product
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'view-stock-movements-button' })
          .props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('StockMovements', {
        productId: PRODUCT_ID,
        productName: "Men's Crew Neck T-Shirt",
      });

      // Tap cell -> Navigate per variant
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'detail-cell-Black-M' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'modal-variant-movements-button' })
          .props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('StockMovements', {
        productId: PRODUCT_ID,
        productName: "Men's Crew Neck T-Shirt",
        variantId: VARIANT_M_ID,
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('StockMovementsScreen displays per-product history and filters per variant cleanly', async () => {
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof StockMovementsScreen
    >['navigation'];

    const mockRoute = {
      key: 'StockMovements-test',
      name: 'StockMovements',
      params: {
        productId: PRODUCT_ID,
        productName: "Men's Crew Neck T-Shirt",
      },
    } as unknown as React.ComponentProps<typeof StockMovementsScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <StockMovementsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      // Initial per-product load shows all 3 movements (+35 in, -2 out)
      expect(
        tree.root.findByProps({ testID: 'movements-count' }).props.children,
      ).toBe(3);
      expect(
        tree.root.findByProps({ testID: 'movements-total-in' }).props.children,
      ).toEqual(['+', 35]);
      expect(
        tree.root.findByProps({ testID: 'movements-total-out' }).props.children,
      ).toEqual(['-', 2]);
      expect(
        tree.root.findByProps({ testID: 'movement-qty-mov-1' }).props.children,
      ).toBe('-2');
      expect(
        tree.root.findByProps({ testID: 'movement-qty-mov-3' }).props.children,
      ).toBe('+20');

      // Tap variant filter chip for Black / M -> queries variant_id endpoint
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: `movements-filter-${VARIANT_M_ID}` })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'movements-count' }).props.children,
      ).toBe(2);
      expect(
        tree.root.findByProps({ testID: 'movements-total-in' }).props.children,
      ).toEqual(['+', 20]);

      // Tap All Variants -> queries product_id endpoint again
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'movements-filter-all' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'movements-count' }).props.children,
      ).toBe(3);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);
});
