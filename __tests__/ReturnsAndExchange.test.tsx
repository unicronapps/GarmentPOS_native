import React from 'react';
import { Alert } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from '../src/context/AuthContext';
import { BillDetailsScreen } from '../src/screens/BillDetailsScreen';
import { CreateBillScreen } from '../src/screens/CreateBillScreen';
import { ReturnItemsScreen } from '../src/screens/ReturnItemsScreen';
import { ReturnsScreen } from '../src/screens/ReturnsScreen';
import { ReturnDetailsScreen } from '../src/screens/ReturnDetailsScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import {
  API_BASE_URL,
  STATIC_STAFF_ID,
  STATIC_STORE_ID,
} from '../src/config/api';
import {
  CreateReturnRequest,
  CreateSaleRequest,
  CustomerRecord,
  ReturnRecord,
  SaleRecord,
} from '../src/types/billing';
import { CreateProductApiResponse } from '../src/types/product';

const SALE_ID = '2159ad60-eff6-43f7-86c1-437d0c3a9d80';
const SALE_ITEM_ID = '5fbaf734-d7bf-44b2-8e5a-f3224f434a48';
const CUSTOMER_ID = '2b572fea-5c5d-4ebd-b3b2-531934be8c59';
const PRODUCT_ID = '46c98d1a-b75a-40fc-a49d-803c45e505ba';
const VARIANT_ID = 'ad48c885-308f-4d1d-9585-5b46415f73bf';

const saleFixture: SaleRecord = {
  id: SALE_ID,
  store_id: STATIC_STORE_ID,
  bill_no: 25,
  customer_id: CUSTOMER_ID,
  staff_id: STATIC_STAFF_ID,
  subtotal: '798.00',
  discount: '0.00',
  tax: '0.00',
  total: '798.00',
  created_at: '2026-12-15T06:00:00.000Z',
  items: [
    {
      id: SALE_ITEM_ID,
      store_id: STATIC_STORE_ID,
      sale_id: SALE_ID,
      variant_id: VARIANT_ID,
      qty: 2,
      unit_price: '399.00',
      unit_cost: '150.00',
      gst_rate: '5.00',
      line_total: '798.00',
    },
  ],
  payments: [],
};

const catalogProduct: CreateProductApiResponse = {
  id: PRODUCT_ID,
  store_id: STATIC_STORE_ID,
  name: "Men's Crew Neck T-Shirt",
  category: 'T-Shirts',
  brand: 'HouseBrand',
  hsn_code: '6109',
  gst_rate: '5.00',
  is_active: true,
  variants: [
    {
      id: VARIANT_ID,
      store_id: STATIC_STORE_ID,
      product_id: PRODUCT_ID,
      size: 'L',
      colour: 'Black',
      barcode: '8901234567891',
      mrp: '499.00',
      selling_price: '399.00',
      stock_qty: 10,
      low_stock_level: 3,
      is_active: true,
    },
  ],
  images: [],
};

describe('ReturnItemsScreen & Exchange Flow', () => {
  let customerRecord: CustomerRecord;
  let existingReturns: ReturnRecord[];

  beforeEach(async () => {
    await AsyncStorage.clear();
    customerRecord = {
      id: CUSTOMER_ID,
      store_id: STATIC_STORE_ID,
      phone: '9876543210',
      name: 'Ramesh Kumar',
      points_balance: 0,
      created_at: '2026-12-01T00:00:00.000Z',
    };
    existingReturns = [];

    await saveAuthSession({
      storeName: 'Urban Threads POS',
      storeId: STATIC_STORE_ID,
      phoneNumber: '9876543210',
      accessToken: 'dummy-token',
      validPlan: 'PRO',
      validUpto: '2027-12-15',
    });
    jest.restoreAllMocks();

    (globalThis as { fetch?: unknown }).fetch = jest.fn(
      async (url: string, init?: { method?: string; body?: string }) => {
        const method = init?.method ?? 'GET';

        if (method === 'GET' && url === `${API_BASE_URL}/sales/${SALE_ID}`) {
          return { ok: true, status: 200, json: async () => saleFixture };
        }
        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/sales?store_id=${STATIC_STORE_ID}`
        ) {
          return { ok: true, status: 200, json: async () => [saleFixture] };
        }
        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/returns?store_id=${STATIC_STORE_ID}`
        ) {
          return { ok: true, status: 200, json: async () => existingReturns };
        }
        if (
          method === 'GET' &&
          url.startsWith(`${API_BASE_URL}/returns/`)
        ) {
          const id = decodeURIComponent(url.split('/returns/')[1] ?? '');
          const match = existingReturns.find(r => r.id === id);
          if (!match) {
            return {
              ok: false,
              status: 404,
              text: async () => JSON.stringify({ detail: 'Not found' }),
            };
          }
          return { ok: true, status: 200, json: async () => match };
        }
        if (
          method === 'GET' &&
          url ===
            `${API_BASE_URL}/returns?store_id=${STATIC_STORE_ID}&sale_id=${SALE_ID}`
        ) {
          return { ok: true, status: 200, json: async () => existingReturns };
        }
        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/customers/${CUSTOMER_ID}`
        ) {
          return { ok: true, status: 200, json: async () => customerRecord };
        }
        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/products?store_id=${STATIC_STORE_ID}`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                id: catalogProduct.id,
                store_id: catalogProduct.store_id,
                name: catalogProduct.name,
                category: catalogProduct.category,
                brand: catalogProduct.brand,
                hsn_code: catalogProduct.hsn_code,
                gst_rate: catalogProduct.gst_rate,
                is_active: true,
              },
            ],
          };
        }
        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/products/${PRODUCT_ID}`
        ) {
          return { ok: true, status: 200, json: async () => catalogProduct };
        }
        if (method === 'POST' && url === `${API_BASE_URL}/returns`) {
          const body = JSON.parse(init?.body ?? '{}') as CreateReturnRequest;
          const totalRefund = body.items.reduce(
            (sum, i) => sum + i.refund_amount,
            0,
          );
          if (body.refund_method === 'points') {
            customerRecord = {
              ...customerRecord,
              points_balance: customerRecord.points_balance + totalRefund,
            };
          }
          const created: ReturnRecord = {
            id: 'ret-created-1',
            store_id: body.store_id,
            sale_id: body.sale_id,
            exchange_sale_id: null,
            staff_id: body.staff_id,
            reason: body.reason ?? null,
            created_at: '2026-12-15T06:48:38.673Z',
            refund_method: body.refund_method,
            refund_amount: totalRefund,
            items: body.items.map((item, idx) => ({
              id: `ret-item-${idx}`,
              store_id: body.store_id,
              return_id: 'ret-created-1',
              sale_item_id: item.sale_item_id,
              qty: item.qty,
              refund_amount: item.refund_amount,
            })),
          };
          existingReturns.push(created);
          return { ok: true, status: 201, json: async () => created };
        }
        if (method === 'POST' && url === `${API_BASE_URL}/sales`) {
          const body = JSON.parse(init?.body ?? '{}') as CreateSaleRequest;
          return {
            ok: true,
            status: 201,
            json: async () => ({
              id: 'sale-exchange-1',
              store_id: body.store_id,
              bill_no: 26,
              customer_id: body.customer_id ?? null,
              staff_id: body.staff_id,
              subtotal: '399.00',
              discount: '0.00',
              tax: '0.00',
              total: '0.00',
              created_at: '2026-12-15T06:55:00.000Z',
              items: [],
              payments: [],
            }),
          };
        }

        return { ok: true, status: 200, json: async () => [] };
      },
    );
  });

  test('BillDetailsScreen navigates to ReturnItems when Return / Exchange is tapped', async () => {
    const navigateSpy = jest.fn();
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: navigateSpy,
      replace: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof BillDetailsScreen
    >['navigation'];

    const mockRoute = {
      key: 'BillDetails-test',
      name: 'BillDetails',
      params: { saleId: SALE_ID },
    } as unknown as React.ComponentProps<typeof BillDetailsScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <BillDetailsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-return-button' })
          .props.onPress();
      });

      expect(navigateSpy).toHaveBeenCalledWith(
        'ReturnItems',
        expect.objectContaining({
          saleId: SALE_ID,
          initialSale: saleFixture,
        }),
      );
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('ReturnItemsScreen processes cash return and enforces remaining returnable quantity', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    existingReturns = [
      {
        id: 'ret-prev-1',
        store_id: STATIC_STORE_ID,
        sale_id: SALE_ID,
        exchange_sale_id: null,
        staff_id: STATIC_STAFF_ID,
        reason: 'earlier return',
        created_at: '2026-12-15T06:10:00.000Z',
        items: [
          {
            id: 'ri-prev-1',
            store_id: STATIC_STORE_ID,
            return_id: 'ret-prev-1',
            sale_item_id: SALE_ITEM_ID,
            qty: 1,
            refund_amount: 399,
          },
        ],
      },
    ];

    const goBackSpy = jest.fn();
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: goBackSpy,
      navigate: jest.fn(),
      replace: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof ReturnItemsScreen
    >['navigation'];

    const mockRoute = {
      key: 'ReturnItems-test',
      name: 'ReturnItems',
      params: { saleId: SALE_ID },
    } as unknown as React.ComponentProps<typeof ReturnItemsScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <ReturnItemsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      // Only 1 remaining returnable (2 sold - 1 already returned)
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: `return-inc-${SALE_ITEM_ID}` })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: `return-qty-${SALE_ITEM_ID}` }).props
          .children,
      ).toBe(1);
      expect(
        tree.root.findByProps({ testID: `return-inc-${SALE_ITEM_ID}` }).props
          .disabled,
      ).toBe(true);

      // Choose reason ("Size issue")
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'return-reason-option-size-issue' })
          .props.onPress();
      });

      // Clicking Process Return asks for refund type in modal
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'submit-return-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'return-refund-modal' }),
      ).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'return-method-cash' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'return-refund-confirm' })
          .props.onPress();
      });

      const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
      const postReturnCall = fetchMock.mock.calls.find(
        call =>
          call[0] === `${API_BASE_URL}/returns` &&
          call[1]?.method === 'POST',
      );
      expect(postReturnCall).toBeTruthy();
      expect(JSON.parse(postReturnCall?.[1].body)).toEqual({
        store_id: STATIC_STORE_ID,
        staff_id: STATIC_STAFF_ID,
        sale_id: SALE_ID,
        reason: 'Size issue',
        refund_method: 'cash',
        items: [{ sale_item_id: SALE_ITEM_ID, qty: 1, refund_amount: 399 }],
      });
      expect(goBackSpy).toHaveBeenCalledTimes(1);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('Return & Exchange credits loyalty points and pre-fills CreateBillScreen to redeem 399 pts with 0 cash', async () => {
    const replaceSpy = jest.fn();
    const returnNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: jest.fn(),
      replace: replaceSpy,
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof ReturnItemsScreen
    >['navigation'];

    const returnRoute = {
      key: 'ReturnItems-exchange',
      name: 'ReturnItems',
      params: { saleId: SALE_ID },
    } as unknown as React.ComponentProps<typeof ReturnItemsScreen>['route'];

    let returnTree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        returnTree = ReactTestRenderer.create(
          <AuthProvider>
            <ReturnItemsScreen navigation={returnNav} route={returnRoute} />
          </AuthProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        returnTree.root
          .findByProps({ testID: `return-inc-${SALE_ITEM_ID}` })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        returnTree.root
          .findByProps({ testID: 'return-reason-option-store-credit' })
          .props.onPress();
      });

      await ReactTestRenderer.act(async () => {
        returnTree.root
          .findByProps({ testID: 'submit-return-and-exchange-button' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        returnTree.root
          .findByProps({ testID: 'return-method-points' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        await returnTree.root
          .findByProps({ testID: 'return-refund-confirm' })
          .props.onPress();
      });

      expect(replaceSpy).toHaveBeenCalledWith('CreateBill', {
        initialCustomer: expect.objectContaining({
          id: CUSTOMER_ID,
          points_balance: 399,
        }),
        initialPointsToRedeem: 399,
        exchangeFromBillNo: 25,
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        returnTree?.unmount();
      });
    }

    // Now render CreateBillScreen with those exchange params and complete the ₹0 exchange sale
    const billReplaceSpy = jest.fn();
    const billNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: jest.fn(),
      replace: billReplaceSpy,
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof CreateBillScreen
    >['navigation'];

    const exchangeParams = replaceSpy.mock.calls[0][1];
    const billRoute = {
      key: 'CreateBill-exchange',
      name: 'CreateBill',
      params: exchangeParams,
    } as unknown as React.ComponentProps<typeof CreateBillScreen>['route'];

    let billTree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        billTree = ReactTestRenderer.create(
          <AuthProvider>
            <CreateBillScreen navigation={billNav} route={billRoute} />
          </AuthProvider>,
        );
      });

      expect(
        billTree.root.findByProps({ testID: 'bill-exchange-banner' }),
      ).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        billTree.root
          .findByProps({ testID: 'bill-barcode-input' })
          .props.onChangeText('8901234567891');
      });
      await ReactTestRenderer.act(async () => {
        await billTree.root
          .findByProps({ testID: 'bill-add-barcode-button' })
          .props.onPress();
      });

      expect(
        billTree.root.findByProps({ testID: 'bill-total' }).props.children,
      ).toBe('₹0');

      await ReactTestRenderer.act(async () => {
        await billTree.root.findByProps({ testID: 'bill-charge-button' }).props.onPress();
      });

      await ReactTestRenderer.act(async () => {
        await billTree.root
          .findByProps({ testID: 'bill-checkout-button' })
          .props.onPress();
      });

      const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
      const saleCall = fetchMock.mock.calls.find(
        call =>
          call[0] === `${API_BASE_URL}/sales` && call[1]?.method === 'POST',
      );
      expect(saleCall).toBeTruthy();
      expect(JSON.parse(saleCall?.[1].body)).toEqual({
        store_id: STATIC_STORE_ID,
        staff_id: STATIC_STAFF_ID,
        customer_id: CUSTOMER_ID,
        items: [{ variant_id: VARIANT_ID, qty: 1 }],
        discount: 0,
        points_to_redeem: 399,
        payments: [{ method: 'cash', amount: 0 }],
      });
      expect(billReplaceSpy).toHaveBeenCalledWith(
        'BillSuccess',
        expect.objectContaining({
          sale: expect.objectContaining({ id: 'sale-exchange-1' }),
        }),
      );
    } finally {
      await ReactTestRenderer.act(async () => {
        billTree?.unmount();
      });
    }
  });

  test('ReturnsScreen lists all returns, filters by search, and navigates to ReturnDetails', async () => {
    existingReturns = [
      {
        id: 'ret-list-1',
        store_id: STATIC_STORE_ID,
        sale_id: SALE_ID,
        exchange_sale_id: null,
        staff_id: STATIC_STAFF_ID,
        reason: 'size issue',
        created_at: '2026-12-15T06:48:38.673Z',
        refund_method: 'cash',
        refund_amount: 399,
        items: [
          {
            id: 'ri-1',
            store_id: STATIC_STORE_ID,
            return_id: 'ret-list-1',
            sale_item_id: SALE_ITEM_ID,
            qty: 1,
            refund_amount: '399.00',
          },
        ],
      },
      {
        id: 'ret-list-2',
        store_id: STATIC_STORE_ID,
        sale_id: SALE_ID,
        exchange_sale_id: null,
        staff_id: STATIC_STAFF_ID,
        reason: 'store credit',
        created_at: '2026-12-15T07:00:00.000Z',
        refund_method: 'points',
        refund_amount: 199,
        items: [
          {
            id: 'ri-2',
            store_id: STATIC_STORE_ID,
            return_id: 'ret-list-2',
            sale_item_id: SALE_ITEM_ID,
            qty: 1,
            refund_amount: '199.00',
          },
        ],
      },
    ];

    const navigateSpy = jest.fn();
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: navigateSpy,
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<typeof ReturnsScreen>['navigation'];

    const mockRoute = {
      key: 'Returns-test',
      name: 'Returns',
      params: undefined,
    } as unknown as React.ComponentProps<typeof ReturnsScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <ReturnsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'returns-total-cash' }).props.children,
      ).toBe('₹399');
      expect(
        tree.root.findByProps({ testID: 'returns-total-points' }).props
          .children,
      ).toBe('199 pts');
      expect(
        tree.root.findByProps({ testID: 'return-row-amount-ret-list-1' }).props
          .children,
      ).toBe('₹399');
      expect(
        tree.root.findByProps({ testID: 'return-row-amount-ret-list-2' }).props
          .children,
      ).toBe('+199 pts');

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'returns-search-input' })
          .props.onChangeText('size');
      });
      expect(
        tree.root.findAllByProps({ testID: 'return-row-ret-list-2' }),
      ).toHaveLength(0);

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'return-row-ret-list-1' })
          .props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('ReturnDetails', {
        returnId: 'ret-list-1',
        initialReturn: existingReturns[0],
        billNo: 25,
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('ReturnDetailsScreen renders return items and opens original bill', async () => {
    existingReturns = [
      {
        id: 'ret-detail-1',
        store_id: STATIC_STORE_ID,
        sale_id: SALE_ID,
        exchange_sale_id: null,
        staff_id: STATIC_STAFF_ID,
        reason: 'colour mismatch',
        created_at: '2026-12-15T06:48:38.673Z',
        refund_method: 'points',
        refund_amount: 399,
        items: [
          {
            id: 'ri-detail-1',
            store_id: STATIC_STORE_ID,
            return_id: 'ret-detail-1',
            sale_item_id: SALE_ITEM_ID,
            qty: 1,
            refund_amount: '399.00',
          },
        ],
      },
    ];

    const navigateSpy = jest.fn();
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: navigateSpy,
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof ReturnDetailsScreen
    >['navigation'];

    const mockRoute = {
      key: 'ReturnDetails-test',
      name: 'ReturnDetails',
      params: { returnId: 'ret-detail-1', billNo: 25 },
    } as unknown as React.ComponentProps<typeof ReturnDetailsScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <ReturnDetailsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'return-detail-title' }).props.children,
      ).toBe('Return for Bill #25');
      expect(
        tree.root.findByProps({ testID: 'return-detail-method' }).props
          .children,
      ).toBe('Loyalty Points');
      expect(
        tree.root.findByProps({ testID: 'return-detail-reason' }).props
          .children,
      ).toBe('colour mismatch');
      expect(
        tree.root
          .findByProps({ testID: 'return-detail-item-ri-detail-1' })
          .findAll(node => node.props.children === "Men's Crew Neck T-Shirt")
          .length,
      ).toBeGreaterThan(0);

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'return-detail-view-bill' })
          .props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('BillDetails', {
        saleId: SALE_ID,
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});
