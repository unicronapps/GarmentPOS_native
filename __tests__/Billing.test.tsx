import React from 'react';
import { Alert, NativeModules, Vibration } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { AuthProvider } from '../src/context/AuthContext';
import { BillSuccessScreen } from '../src/screens/BillSuccessScreen';
import { CreateBillScreen } from '../src/screens/CreateBillScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF_ID, TEST_STAFF } from '../jest/testIds';
import { CreateProductApiResponse } from '../src/types/product';
import {
  CreateCustomerRequest,
  CreateSaleRequest,
  CustomerRecord,
} from '../src/types/billing';

const PRODUCT_ID = '46c98d1a-b75a-40fc-a49d-803c45e505ba';
const VARIANT_ID = 'ad48c885-308f-4d1d-9585-5b46415f73bf';

const catalogProduct: CreateProductApiResponse = {
  id: PRODUCT_ID,
  store_id: TEST_STORE_ID,
  name: "Men's Crew Neck T-Shirt",
  category: 'T-Shirts',
  brand: 'HouseBrand',
  hsn_code: '6109',
  gst_rate: '5.00',
  is_active: true,
  variants: [
    {
      id: VARIANT_ID,
      store_id: TEST_STORE_ID,
      product_id: PRODUCT_ID,
      size: 'M',
      colour: 'Black',
      barcode: '8901234567890',
      mrp: '299.00',
      selling_price: '200.00',
      stock_qty: 10,
      low_stock_level: 3,
      is_active: true,
    },
  ],
  images: [],
};

const existingCustomer: CustomerRecord = {
  id: 'cust-existing-1',
  store_id: TEST_STORE_ID,
  phone: '9876543210',
  name: 'Ramesh Kumar',
  points_balance: 10,
  created_at: '2026-12-01T00:00:00.000Z',
};

function createMockNav() {
  return {
    navigation: {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: jest.fn(),
      replace: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<typeof CreateBillScreen>['navigation'],
    route: {
      key: 'CreateBill-test',
      name: 'CreateBill',
      params: undefined,
    } as unknown as React.ComponentProps<typeof CreateBillScreen>['route'],
  };
}

describe('CreateBillScreen (barcode, customer lookup/create, POST /sales)', () => {
  let customersDb: CustomerRecord[];

  beforeEach(async () => {
    await AsyncStorage.clear();
    customersDb = [{ ...existingCustomer }];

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

    (globalThis as { fetch?: unknown }).fetch = jest.fn(
      async (url: string, init?: { method?: string; body?: string }) => {
        const method = init?.method ?? 'GET';

        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/products?store_id=${TEST_STORE_ID}`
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
          return {
            ok: true,
            status: 200,
            json: async () => catalogProduct,
          };
        }

        if (
          method === 'GET' &&
          url ===
            `${API_BASE_URL}/products/variants/by-barcode?store_id=${encodeURIComponent(
              TEST_STORE_ID,
            )}&barcode=1234567890123`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ...catalogProduct.variants[0],
              product_name: catalogProduct.name,
              category: catalogProduct.category,
              brand: catalogProduct.brand,
              gst_rate: catalogProduct.gst_rate,
            }),
          };
        }

        if (
          method === 'GET' &&
          url.startsWith(
            `${API_BASE_URL}/customers?store_id=${TEST_STORE_ID}&phone=`,
          )
        ) {
          const phoneQuery = decodeURIComponent(url.split('&phone=')[1] ?? '');
          const matches = customersDb.filter(c => c.phone.includes(phoneQuery));
          return {
            ok: true,
            status: 200,
            json: async () => matches,
          };
        }

        if (method === 'POST' && url === `${API_BASE_URL}/customers`) {
          const body = JSON.parse(init?.body ?? '{}') as CreateCustomerRequest;
          const created: CustomerRecord = {
            id: 'cust-new-99',
            store_id: body.store_id,
            phone: body.phone,
            name: body.name,
            points_balance: 0,
            created_at: '2026-12-13T10:00:00.000Z',
          };
          customersDb.push(created);
          return {
            ok: true,
            status: 201,
            json: async () => created,
          };
        }

        if (method === 'POST' && url === `${API_BASE_URL}/sales`) {
          const body = JSON.parse(init?.body ?? '{}') as CreateSaleRequest;
          const totalPaid = body.payments.reduce((s, p) => s + p.amount, 0);
          return {
            ok: true,
            status: 201,
            json: async () => ({
              id: 'sale-created-1',
              store_id: body.store_id,
              bill_no: 101,
              customer_id: body.customer_id ?? null,
              staff_id: body.staff_id,
              subtotal:
                totalPaid + (body.discount ?? 0) + (body.points_to_redeem ?? 0),
              discount: body.discount ?? 0,
              tax: 0,
              total: totalPaid,
              created_at: '2026-12-13T10:01:00.000Z',
              items: body.items.map((item, idx) => ({
                id: `sale-item-${idx}`,
                store_id: body.store_id,
                sale_id: 'sale-created-1',
                variant_id: 'variant_id' in item ? item.variant_id : null,
                qty: item.qty,
                unit_price: 200,
                unit_cost: 150,
                gst_rate: 5,
                line_total: item.qty * 200,
              })),
              payments: [],
            }),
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

  test('adds items by barcode, finds existing customer by phone, redeems points, and creates sale', async () => {
    const { navigation, route } = createMockNav();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <CreateBillScreen navigation={navigation} route={route} />
          </AuthProvider>,
        );
      });

      // Unknown barcode shows error
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-barcode-input' })
          .props.onChangeText('000000000000');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'bill-add-barcode-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'bill-barcode-error' }),
      ).toBeTruthy();

      // Add known barcode twice -> qty becomes 2 (2 * 200 = 400)
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-barcode-input' })
          .props.onChangeText('8901234567890');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'bill-add-barcode-button' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-barcode-input' })
          .props.onChangeText('8901234567890');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'bill-add-barcode-button' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: `cart-qty-${VARIANT_ID}` }).props
          .children,
      ).toBe(2);

      // Lookup existing customer -> shows Ramesh Kumar
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-customer-phone-input' })
          .props.onChangeText('9876543210');
      });
      expect(
        tree.root.findByProps({ testID: 'bill-existing-customer-name' }).props
          .children,
      ).toBe('Ramesh Kumar');

      // Redeem 4 points -> total 396
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-points-input' })
          .props.onChangeText('4');
      });

      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'bill-checkout-button' })
          .props.onPress();
      });

      expect(navigation.replace).toHaveBeenCalledWith(
        'BillSuccess',
        expect.objectContaining({
          sale: expect.objectContaining({ id: 'sale-created-1' }),
          changeDue: 0,
          customer: existingCustomer,
          variantLabels: {
            [VARIANT_ID]: {
              productName: "Men's Crew Neck T-Shirt",
              colour: 'Black',
              size: 'M',
            },
          },
        }),
      );

      const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
      const saleCall = fetchMock.mock.calls.find(
        call =>
          call[0] === `${API_BASE_URL}/sales` && call[1]?.method === 'POST',
      );
      expect(saleCall).toBeTruthy();
      const saleBody = JSON.parse(saleCall?.[1].body) as CreateSaleRequest;
      expect(saleBody).toMatchObject({
        store_id: TEST_STORE_ID,
        staff_id: TEST_STAFF_ID,
        customer_id: existingCustomer.id,
        items: [{ variant_id: VARIANT_ID, qty: 2 }],
        discount: 0,
        points_to_redeem: 4,
        payments: [{ method: 'cash', amount: 396 }],
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('creates a new customer when phone is not found and uses new customer_id in POST /sales', async () => {
    const { navigation, route } = createMockNav();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <CreateBillScreen navigation={navigation} route={route} />
          </AuthProvider>,
        );
      });

      // Add item by barcode
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-barcode-input' })
          .props.onChangeText('8901234567890');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'bill-add-barcode-button' })
          .props.onPress();
      });

      // Lookup unknown phone -> prompts for new customer name
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-customer-phone-input' })
          .props.onChangeText('9111222333');
      });
      expect(
        tree.root.findByProps({ testID: 'bill-customer-name-input' }),
      ).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-customer-name-input' })
          .props.onChangeText('Anita Sharma');
      });
      // Switch payment to UPI and checkout
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'payment-method-upi' }).props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'bill-checkout-button' })
          .props.onPress();
      });

      const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
      const createCustCall = fetchMock.mock.calls.find(
        call =>
          call[0] === `${API_BASE_URL}/customers` && call[1]?.method === 'POST',
      );
      expect(createCustCall).toBeTruthy();
      expect(JSON.parse(createCustCall?.[1].body)).toEqual({
        store_id: TEST_STORE_ID,
        phone: '9111222333',
        name: 'Anita Sharma',
      });

      const saleCall = fetchMock.mock.calls.find(
        call =>
          call[0] === `${API_BASE_URL}/sales` && call[1]?.method === 'POST',
      );
      const saleBody = JSON.parse(saleCall?.[1].body) as CreateSaleRequest;
      expect(saleBody).toMatchObject({
        store_id: TEST_STORE_ID,
        staff_id: TEST_STAFF_ID,
        customer_id: 'cust-new-99',
        items: [{ variant_id: VARIANT_ID, qty: 1 }],
        payments: [{ method: 'upi', amount: 200 }],
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('starts with the camera open, scans barcode, triggers beep/vibrate/toast, and handles unknown barcode', async () => {
    const playBeepSpy = jest.fn();
    NativeModules.ScanFeedback = { playBeep: playBeepSpy };
    const vibrateSpy = jest
      .spyOn(Vibration, 'vibrate')
      .mockImplementation(() => {});
    (Toast.show as jest.Mock).mockClear();

    const { navigation, route } = createMockNav();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <CreateBillScreen navigation={navigation} route={route} />
          </AuthProvider>,
        );
      });

      const container = tree.root.findByProps({
        testID: 'bill-camera-scanner-container',
      });
      expect(container).toBeTruthy();
      expect(container.props.style).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ height: expect.any(Number) }),
        ]),
      );

      // The camera waits for the screen animation to finish
      expect(
        tree.root.findAllByProps({ testID: 'bill-camera-scanner' }),
      ).toHaveLength(0);
      await ReactTestRenderer.act(async () => {
        (navigation.addListener as jest.Mock).mock.calls.find(
          ([event]) => event === 'transitionEnd',
        )[1]();
      });
      const camera = tree.root.findByProps({ testID: 'bill-camera-scanner' });
      expect(camera.props.scanBarcode).toBe(true);

      // Simulate reading barcode via camera
      await ReactTestRenderer.act(async () => {
        await camera.props.onReadCode({
          nativeEvent: {
            codeStringValue: '8901234567890',
            codeFormat: 'code-128',
          },
        });
      });

      expect(
        tree.root.findByProps({ testID: `cart-item-${VARIANT_ID}` }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: `cart-qty-${VARIANT_ID}` }).props
          .children,
      ).toBe(1);
      expect(
        tree.root.findByProps({ testID: 'bill-total' }).props.children,
      ).toBe('₹200');
      expect(playBeepSpy).toHaveBeenCalledWith(false);
      expect(vibrateSpy).toHaveBeenCalledWith(70);
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'success',
          text1: 'Scanned',
        }),
      );

      // Duplicate immediate read within cooldown does not double-add
      await ReactTestRenderer.act(async () => {
        await camera.props.onReadCode({
          nativeEvent: {
            codeStringValue: '8901234567890',
            codeFormat: 'code-128',
          },
        });
      });
      expect(
        tree.root.findByProps({ testID: `cart-qty-${VARIANT_ID}` }).props
          .children,
      ).toBe(1);

      // Scanning an unknown barcode triggers error beep, vibrate, and error toast
      await ReactTestRenderer.act(async () => {
        await camera.props.onReadCode({
          nativeEvent: {
            codeStringValue: '9999999999999',
            codeFormat: 'code-128',
          },
        });
      });
      expect(playBeepSpy).toHaveBeenCalledWith(true);
      expect(vibrateSpy).toHaveBeenCalledWith([0, 90, 60, 90]);
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          text1: 'Barcode Not Found',
        }),
      );

      // Scanning a manufacturer "other barcode" resolves via /products/variants/by-barcode and increments cart qty
      await ReactTestRenderer.act(async () => {
        await camera.props.onReadCode({
          nativeEvent: {
            codeStringValue: '1234567890123',
            codeFormat: 'ean-13',
          },
        });
      });
      expect(
        tree.root.findByProps({ testID: `cart-qty-${VARIANT_ID}` }).props
          .children,
      ).toBe(2);
      expect(
        tree.root.findByProps({ testID: 'bill-total' }).props.children,
      ).toBe('₹400');

      // Close camera
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bill-close-camera-button' })
          .props.onPress();
      });
      expect(
        tree.root.findAllByProps({ testID: 'bill-camera-scanner-container' }),
      ).toHaveLength(0);

      // Reopen it from the search bar
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'bill-scan-camera-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'bill-camera-scanner-container' }),
      ).toBeTruthy();
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  async function renderWithSearchedItem(
    nav: ReturnType<typeof createMockNav>,
  ): Promise<ReactTestRenderer.ReactTestRenderer> {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <CreateBillScreen navigation={nav.navigation} route={nav.route} />
        </AuthProvider>,
      );
    });
    await ReactTestRenderer.act(async () => {
      tree.root
        .findByProps({ testID: 'bill-barcode-input' })
        .props.onChangeText('crew black');
    });
    await ReactTestRenderer.act(async () => {
      tree.root
        .findByProps({ testID: `bill-search-result-${VARIANT_ID}` })
        .props.onPress();
    });
    return tree;
  }

  function findSaleBody(): CreateSaleRequest {
    const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
    const call = fetchMock.mock.calls.find(
      ([url, init]) =>
        url === `${API_BASE_URL}/sales` && init?.method === 'POST',
    );
    return JSON.parse(call?.[1].body) as CreateSaleRequest;
  }

  test('adds an item by name search and works out cash change', async () => {
    const playBeep = jest.fn();
    const playSaleComplete = jest.fn();
    NativeModules.ScanFeedback = { playBeep, playSaleComplete };
    const nav = createMockNav();
    const tree = await renderWithSearchedItem(nav);
    const find = (testID: string) => tree.root.findByProps({ testID });

    try {
      expect(find(`cart-qty-${VARIANT_ID}`).props.children).toBe(1);
      expect(find('bill-barcode-input').props.value).toBe('');
      expect(playBeep).toHaveBeenCalledWith(false);
      expect(playSaleComplete).not.toHaveBeenCalled();

      // Less than the total cannot be confirmed
      await ReactTestRenderer.act(async () => {
        find('cash-received-input').props.onChangeText('150');
      });
      expect(find('cash-short').props.children).toBe('₹50 short');
      expect(find('bill-checkout-button').props.disabled).toBe(true);

      await ReactTestRenderer.act(async () => {
        find('cash-quick-500').props.onPress();
      });
      expect(find('cash-change').props.children).toBe('Give ₹300 change');

      await ReactTestRenderer.act(async () => {
        await find('bill-checkout-button').props.onPress();
      });
      expect(findSaleBody().payments).toEqual([
        { method: 'cash', amount: 200 },
      ]);
      expect(nav.navigation.replace).toHaveBeenCalledWith(
        'BillSuccess',
        expect.objectContaining({ changeDue: 300 }),
      );
      expect(playSaleComplete).toHaveBeenCalledTimes(1);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree.unmount();
      });
    }
  }, 15000);

  test('shows a UPI QR for the exact amount and drops a stale reference', async () => {
    await saveAuthSession({
      storeName: 'Urban Threads POS',
      storeId: TEST_STORE_ID,
      phoneNumber: '9876543210',
      accessToken: 'dummy-token',
      validPlan: 'PRO',
      validUpto: '2027-12-13',
      store: {
        id: TEST_STORE_ID,
        name: 'Urban Threads',
        subdomain: null,
        phone: '9876543210',
        address: null,
        gstin: null,
        upi_id: 'urban@upi',
        points_per_100: 1,
        rupees_per_point: 1,
        next_bill_no: 1,
        created_at: '2026-12-01T00:00:00.000Z',
      },
      staff: TEST_STAFF,
    });
    const tree = await renderWithSearchedItem(createMockNav());
    const find = (testID: string) => tree.root.findByProps({ testID });

    try {
      await ReactTestRenderer.act(async () => {
        find('payment-method-upi').props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        find('bill-discount-input').props.onChangeText('20.5');
      });
      expect(find('qr-code').props.value).toBe(
        'upi://pay?pa=urban@upi&pn=Urban%20Threads&am=179.50&cu=INR',
      );

      await ReactTestRenderer.act(async () => {
        find('payment-reference-input').props.onChangeText('UPI-REF');
      });
      await ReactTestRenderer.act(async () => {
        find('payment-method-cash').props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        await find('bill-checkout-button').props.onPress();
      });
      expect(findSaleBody().payments).toEqual([
        { method: 'cash', amount: 179.5 },
      ]);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree.unmount();
      });
    }
  }, 15000);

  test('cash given is forgotten when the bill changes', async () => {
    const tree = await renderWithSearchedItem(createMockNav());
    const find = (testID: string) => tree.root.findByProps({ testID });
    try {
      await ReactTestRenderer.act(async () => {
        find('cash-quick-500').props.onPress();
      });
      expect(find('cash-change').props.children).toBe('Give ₹300 change');
      await ReactTestRenderer.act(async () => {
        find(`cart-inc-${VARIANT_ID}`).props.onPress();
      });
      expect(find('bill-total').props.children).toBe('₹400');
      expect(find('cash-received-input').props.value).toBe('');
      expect(tree.root.findAllByProps({ testID: 'cash-change' })).toHaveLength(
        0,
      );
    } finally {
      await ReactTestRenderer.act(async () => {
        tree.unmount();
      });
    }
  }, 15000);

  test('half a phone number stops the bill and saves no customer', async () => {
    const playSaleComplete = jest.fn();
    NativeModules.ScanFeedback = { playSaleComplete };
    const tree = await renderWithSearchedItem(createMockNav());
    const find = (testID: string) => tree.root.findByProps({ testID });
    try {
      await ReactTestRenderer.act(async () => {
        find('bill-customer-phone-input').props.onChangeText('98765');
      });
      await ReactTestRenderer.act(async () => {
        await find('bill-checkout-button').props.onPress();
      });
      expect(find('bill-submit-error')).toBeTruthy();
      expect(playSaleComplete).not.toHaveBeenCalled();
      const posts = (globalThis.fetch as jest.Mock).mock.calls.filter(
        ([, init]) => init?.method === 'POST',
      );
      expect(posts).toHaveLength(0);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree.unmount();
      });
    }
  }, 15000);

  test('the bill after a sale opens without downloading products again', async () => {
    const first = await renderWithSearchedItem(createMockNav());
    await ReactTestRenderer.act(async () => {
      await first.root
        .findByProps({ testID: 'bill-checkout-button' })
        .props.onPress();
    });
    await ReactTestRenderer.act(async () => {
      first.unmount();
    });
    const productCalls = () =>
      (globalThis.fetch as jest.Mock).mock.calls.filter(([url]) =>
        url.includes('/products'),
      ).length;
    const before = productCalls();

    const second = await renderWithSearchedItem(createMockNav());
    expect(productCalls()).toBe(before);
    await ReactTestRenderer.act(async () => {
      second.unmount();
    });
  }, 15000);

  test('typing and quantity taps do not redraw the camera', async () => {
    const tree = await renderWithSearchedItem(createMockNav());
    const camera = () =>
      tree.root.findByProps({ testID: 'bill-camera-scanner-container' }).props;
    const before = camera();
    await ReactTestRenderer.act(async () => {
      tree.root
        .findByProps({ testID: `cart-inc-${VARIANT_ID}` })
        .props.onPress();
    });
    await ReactTestRenderer.act(async () => {
      tree.root
        .findByProps({ testID: 'bill-discount-input' })
        .props.onChangeText('5');
    });
    expect(camera()).toBe(before);
    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  }, 15000);

  test('asks before discarding a bill that has items', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const nav = createMockNav();
    const tree = await renderWithSearchedItem(nav);

    try {
      const listeners = (nav.navigation.addListener as jest.Mock).mock.calls;
      const beforeRemove = listeners[listeners.length - 1][1];
      const event = { preventDefault: jest.fn(), data: { action: 'GO_BACK' } };
      beforeRemove(event);
      expect(event.preventDefault).toHaveBeenCalled();

      const buttons = alertSpy.mock.calls[0][2] ?? [];
      buttons[1].onPress?.();
      expect(nav.navigation.dispatch).toHaveBeenCalledWith('GO_BACK');
    } finally {
      await ReactTestRenderer.act(async () => {
        tree.unmount();
      });
    }
  }, 15000);

  test('success screen shows the total and change, then starts the next bill', async () => {
    const replace = jest.fn();
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <BillSuccessScreen
            navigation={
              {
                replace,
                popToTop: jest.fn(),
              } as unknown as React.ComponentProps<
                typeof BillSuccessScreen
              >['navigation']
            }
            route={
              {
                key: 'BillSuccess-test',
                name: 'BillSuccess',
                params: {
                  sale: { id: 'sale-1', bill_no: 7, total: '125000.00' },
                  customer: null,
                  variantLabels: {},
                  changeDue: 40,
                },
              } as unknown as React.ComponentProps<
                typeof BillSuccessScreen
              >['route']
            }
          />
        </AuthProvider>,
      );
    });
    const find = (testID: string) => tree.root.findByProps({ testID });

    expect(find('bill-success-total').props.children).toBe('₹1,25,000');
    expect(find('bill-success-change').props.children).toBe('Give ₹40 change');
    find('bill-success-next').props.onPress();
    expect(replace).toHaveBeenCalledWith('CreateBill');
    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });
});
