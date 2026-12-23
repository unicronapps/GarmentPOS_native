import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF } from '../jest/testIds';
import { AuthProvider } from '../src/context/AuthContext';
import { BillsTabScreen } from '../src/screens/BillsTabScreen';
import { HomeScreen } from '../src/screens/HomeScreen';
import { ProductsScreen } from '../src/screens/ProductsScreen';
import { clearStoreDetailsCache } from '../src/services/productService';
import { saveAuthSession } from '../src/storage/authStorage';

function noonDaysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(12, 0, 0, 0);
  return date.toISOString();
}

const sales = [
  { id: 'old', bill_no: 1, total: '1000.00', created_at: noonDaysAgo(20) },
  { id: 'yesterday', bill_no: 2, total: '700.00', created_at: noonDaysAgo(1) },
  { id: 'today-1', bill_no: 3, total: '1500.00', created_at: noonDaysAgo(0) },
  { id: 'today-2', bill_no: 4, total: '500.00', created_at: noonDaysAgo(0) },
].map(sale => ({
  ...sale,
  store_id: TEST_STORE_ID,
  customer_id: null,
  staff_id: 'staff-1',
  subtotal: sale.total,
  discount: '0.00',
  tax: '0.00',
}));

function product(id: string, name: string, category: string, stock: number[]) {
  return {
    id,
    store_id: TEST_STORE_ID,
    name,
    category,
    brand: null,
    hsn_code: null,
    gst_rate: '5.00',
    is_active: true,
    images: [],
    variants: stock.map((qty, index) => ({
      id: `${id}-v${index}`,
      size: 'M',
      colour: 'Black',
      barcode: `${id}-${index}`,
      selling_price: String(400 + index * 100),
      stock_qty: qty,
      low_stock_level: 3,
      is_active: true,
    })),
  };
}

const products = [
  product('shirt', 'Linen Shirt', 'Shirts', [20, 2]),
  product('jeans', 'Slim Jeans', 'Jeans', [12]),
];

describe('Home, Products and the Bills tab', () => {
  let fetchMock: jest.Mock;
  let tree: ReactTestRenderer.ReactTestRenderer;
  const navigation = {
    addListener: jest.fn(() => () => {}),
    navigate: jest.fn(),
    setParams: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    clearStoreDetailsCache();
    await AsyncStorage.clear();
    await saveAuthSession({
      storeName: 'Urban Threads',
      storeId: TEST_STORE_ID,
      phoneNumber: '9876543210',
      accessToken: 'dummy-token',
      validPlan: 'PRO',
      validUpto: '2027-12-13',
      staff: TEST_STAFF,
    });
    fetchMock = jest.fn(async (url: string) => {
      const detail = products.find(
        p => url === `${API_BASE_URL}/products/${p.id}`,
      );
      const body =
        detail ??
        (url.startsWith(`${API_BASE_URL}/products?`)
          ? products
          : url.startsWith(`${API_BASE_URL}/sales?`)
          ? sales
          : []);
      return { ok: true, status: 200, json: async () => body };
    });
    (globalThis as { fetch?: unknown }).fetch = fetchMock;
  });

  afterEach(async () => {
    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });

  async function render(
    Screen: React.ComponentType<any>,
    params?: object,
  ): Promise<void> {
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <Screen
            navigation={navigation}
            route={{ key: 'test', name: 'Bills', params }}
          />
        </AuthProvider>,
      );
    });
  }

  const find = (testID: string) => tree.root.findByProps({ testID });
  const count = (testID: string) => tree.root.findAllByProps({ testID }).length;
  const press = (testID: string) =>
    ReactTestRenderer.act(async () => {
      find(testID).props.onPress();
    });

  test('Home totals only today and lists low stock', async () => {
    await render(HomeScreen);

    expect(find('home-today-total').props.children).toBe('₹2,000');
    expect(count('home-low-shirt-v1')).toBeGreaterThan(0);
    expect(count('home-low-shirt-v0')).toBe(0);

    await press('home-low-stock-all');
    expect(navigation.navigate).toHaveBeenCalledWith('Products', {
      lowStock: true,
    });
  });

  test('Products filters by search, category and low stock', async () => {
    await render(ProductsScreen);

    expect(find('product-price-shirt').props.children).toBe('From ₹400');
    expect(find('product-price-jeans').props.children).toBe('₹400');

    await press('products-category-Jeans');
    expect(count('product-row-shirt')).toBe(0);
    await press('products-filter-all');

    await ReactTestRenderer.act(async () => {
      find('products-search-input').props.onChangeText('linen');
    });
    expect(count('product-row-jeans')).toBe(0);
  });

  test('Products opens with the low stock filter from Home', async () => {
    await render(ProductsScreen, { lowStock: true });

    expect(count('product-row-shirt')).toBeGreaterThan(0);
    expect(count('product-row-jeans')).toBe(0);
    expect(navigation.setParams).toHaveBeenCalledWith({ lowStock: undefined });
  });

  test('product details are downloaded once and shared between screens', async () => {
    await render(HomeScreen);
    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
    await render(ProductsScreen);

    const detailCalls = fetchMock.mock.calls.filter(
      ([url]) => url === `${API_BASE_URL}/products/shirt`,
    );
    expect(detailCalls).toHaveLength(1);
  });

  test('Bills tab filters by date and switches to returns', async () => {
    await render(BillsTabScreen);
    expect(find('bills-total-amount').props.children).toBe('₹3,700');

    await press('bills-range-today');
    expect(find('bills-total-amount').props.children).toBe('₹2,000');
    await press('bills-range-yesterday');
    expect(find('bills-total-amount').props.children).toBe('₹700');
    await press('bills-range-week');
    expect(find('bills-total-amount').props.children).toBe('₹2,700');

    await press('bills-segment-returns');
    expect(count('bills-total-amount')).toBe(0);
    expect(find('returns-total-cash').props.children).toBe('₹0');
  });
});
