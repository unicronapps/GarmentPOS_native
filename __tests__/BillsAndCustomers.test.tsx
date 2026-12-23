import React from 'react';
import { Linking } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from '../src/context/AuthContext';
import { BillsScreen } from '../src/screens/BillsScreen';
import { BillDetailsScreen } from '../src/screens/BillDetailsScreen';
import { CustomersScreen } from '../src/screens/CustomersScreen';
import { CustomerDetailsScreen } from '../src/screens/CustomerDetailsScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF } from '../jest/testIds';
import {
  CustomerRecord,
  LoyaltyEntryRecord,
  SaleRecord,
} from '../src/types/billing';

const customersFixture: CustomerRecord[] = [
  {
    id: 'cust-1',
    store_id: TEST_STORE_ID,
    phone: '9876543210',
    name: 'Ramesh Kumar',
    points_balance: 24,
    created_at: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'cust-2',
    store_id: TEST_STORE_ID,
    phone: '9111222333',
    name: 'Anita Sharma',
    points_balance: 6,
    created_at: '2026-12-10T10:00:00.000Z',
  },
];

const salesFixture: SaleRecord[] = [
  {
    id: 'sale-1',
    store_id: TEST_STORE_ID,
    bill_no: 102,
    customer_id: 'cust-1',
    staff_id: 'staff-1',
    subtotal: '500.00',
    discount: '0.00',
    tax: '25.00',
    total: '500.00',
    created_at: '2026-12-13T12:00:00.000Z',
  },
  {
    id: 'sale-2',
    store_id: TEST_STORE_ID,
    bill_no: 101,
    customer_id: null,
    staff_id: 'staff-1',
    subtotal: '300.00',
    discount: '20.00',
    tax: '14.00',
    total: '280.00',
    created_at: '2026-12-13T11:00:00.000Z',
  },
];

const saleDetailFixture: SaleRecord = {
  ...salesFixture[0],
  items: [
    {
      id: 'item-1',
      store_id: TEST_STORE_ID,
      sale_id: 'sale-1',
      variant_id: 'var-12345678',
      qty: 2,
      unit_price: '250.00',
      unit_cost: '150.00',
      gst_rate: '5.00',
      line_total: '500.00',
    },
  ],
  payments: [
    {
      id: 'pay-1',
      store_id: TEST_STORE_ID,
      sale_id: 'sale-1',
      return_id: null,
      staff_id: 'staff-1',
      method: 'upi',
      amount: '500.00',
      reference: 'UPI-123',
      created_at: '2026-12-13T12:00:00.000Z',
    },
  ],
  points_redeemed: 6,
  points_earned: 17,
};

const loyaltyEntriesFixture: LoyaltyEntryRecord[] = [
  {
    id: 'loy-1',
    store_id: TEST_STORE_ID,
    customer_id: 'cust-1',
    sale_id: 'sale-1',
    return_id: null,
    points: -6,
    created_at: '2026-12-13T16:48:26.822Z',
    bill_no: '3',
  },
  {
    id: 'loy-2',
    store_id: TEST_STORE_ID,
    customer_id: 'cust-1',
    sale_id: 'sale-1',
    return_id: null,
    points: 198,
    created_at: '2026-12-13T16:48:26.822Z',
    bill_no: '3',
  },
  {
    id: 'loy-3',
    store_id: TEST_STORE_ID,
    customer_id: 'cust-1',
    sale_id: 'sale-2',
    return_id: null,
    points: 7,
    created_at: '2026-12-13T16:23:45.909Z',
    bill_no: '1',
  },
];

describe('BillsScreen and CustomersScreen', () => {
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
      if (url === `${API_BASE_URL}/sales?store_id=${TEST_STORE_ID}`) {
        return {
          ok: true,
          status: 200,
          json: async () => salesFixture,
        };
      }
      if (url === `${API_BASE_URL}/sales/sale-1`) {
        return {
          ok: true,
          status: 200,
          json: async () => saleDetailFixture,
        };
      }
      if (url === `${API_BASE_URL}/customers?store_id=${TEST_STORE_ID}`) {
        return {
          ok: true,
          status: 200,
          json: async () => customersFixture,
        };
      }
      if (url === `${API_BASE_URL}/customers/cust-1`) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ...customersFixture[0], points_balance: 199 }),
        };
      }
      if (url === `${API_BASE_URL}/customers/cust-1/loyalty-entries`) {
        return {
          ok: true,
          status: 200,
          json: async () => loyaltyEntriesFixture,
        };
      }
      if (
        url ===
        `${API_BASE_URL}/sales?store_id=${TEST_STORE_ID}&customer_id=cust-1`
      ) {
        return {
          ok: true,
          status: 200,
          json: async () => [salesFixture[0]],
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => [],
      };
    });
  });

  test('BillsScreen lists all bills, filters by search, and navigates to BillDetails on tap', async () => {
    const navigateSpy = jest.fn();
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      navigate: navigateSpy,
    };

    const mockRoute = {
      params: undefined,
    };

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <BillsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'bills-total-amount' }).props.children,
      ).toBe('₹780');
      expect(tree.root.findByProps({ testID: 'bill-row-sale-1' })).toBeTruthy();
      expect(tree.root.findByProps({ testID: 'bill-row-sale-2' })).toBeTruthy();

      // Search by customer name
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'bills-search-input' })
          .props.onChangeText('Ramesh');
      });
      expect(
        tree.root.findAllByProps({ testID: 'bill-row-sale-2' }),
      ).toHaveLength(0);
      expect(
        tree.root.findByProps({ testID: 'bills-total-amount' }).props.children,
      ).toBe('₹500');

      // Tap bill -> navigate to BillDetails
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'bill-row-sale-1' }).props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('BillDetails', {
        saleId: 'sale-1',
        initialSale: salesFixture[0],
        customer: customersFixture[0],
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('CustomersScreen lists customers with loyalty points, filters by search, and opens CustomerBills', async () => {
    const navigateSpy = jest.fn();
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: navigateSpy,
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<typeof CustomersScreen>['navigation'];

    const mockRoute = {
      key: 'Customers-test',
      name: 'Customers',
      params: undefined,
    } as unknown as React.ComponentProps<typeof CustomersScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <CustomersScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'customers-total-count' }).props
          .children,
      ).toBe(2);
      expect(
        tree.root.findByProps({ testID: 'customers-total-points' }).props
          .children,
      ).toEqual([30, ' pts']);
      expect(
        tree.root.findByProps({ testID: 'customer-points-cust-1' }).props
          .children,
      ).toEqual([24, ' pts']);
      expect(
        tree.root.findByProps({ testID: 'customer-points-cust-2' }).props
          .children,
      ).toEqual([6, ' pts']);

      // Search by phone
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'customers-search-input' })
          .props.onChangeText('9111');
      });
      expect(
        tree.root.findByProps({ testID: 'customers-total-count' }).props
          .children,
      ).toBe(1);

      // Tap customer row -> navigate to CustomerDetails
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'customer-row-cust-2' })
          .props.onPress();
      });
      expect(navigateSpy).toHaveBeenCalledWith('CustomerDetails', {
        customerId: 'cust-2',
        customerName: 'Anita Sharma',
      });
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('CustomerDetailsScreen shows stored loyalty balance and each earn/redemption transaction', async () => {
    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof CustomerDetailsScreen
    >['navigation'];

    const mockRoute = {
      key: 'CustomerDetails-test',
      name: 'CustomerDetails',
      params: { customerId: 'cust-1', customerName: 'Ramesh Kumar' },
    } as unknown as React.ComponentProps<typeof CustomerDetailsScreen>['route'];

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <CustomerDetailsScreen navigation={mockNav} route={mockRoute} />
          </AuthProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'customer-detail-points-balance' })
          .props.children,
      ).toEqual([199, ' pts']);
      expect(
        tree.root.findByProps({ testID: 'customer-detail-total-earned' }).props
          .children,
      ).toEqual(['+', 205]);
      expect(
        tree.root.findByProps({ testID: 'customer-detail-total-redeemed' })
          .props.children,
      ).toEqual(['-', 6]);

      expect(
        tree.root.findByProps({ testID: 'loyalty-entry-points-loy-1' }).props
          .children,
      ).toEqual(['-6', ' pts']);
      expect(
        tree.root.findByProps({ testID: 'loyalty-entry-points-loy-2' }).props
          .children,
      ).toEqual(['+198', ' pts']);
      expect(
        tree.root.findByProps({ testID: 'loyalty-entry-points-loy-3' }).props
          .children,
      ).toEqual(['+7', ' pts']);

      // Switch to Bills tab -> shows customer's sales
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'customer-tab-bills' }).props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'customer-sale-row-sale-1' }),
      ).toBeTruthy();
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('BillDetailsScreen renders full bill details and sends bill via WhatsApp button with icon', async () => {
    const openUrlSpy = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValue(true as never);

    const mockNav = {
      addListener: jest.fn(() => () => {}),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      navigate: jest.fn(),
      replace: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      typeof BillDetailsScreen
    >['navigation'];

    const mockRoute = {
      key: 'BillDetails-test',
      name: 'BillDetails',
      params: { saleId: 'sale-1' },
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

      expect(
        tree.root.findByProps({ testID: 'bill-detail-number' }).props.children,
      ).toEqual(['Bill #', 102]);
      expect(
        tree.root.findByProps({ testID: 'bill-detail-customer' }).props
          .children,
      ).toBe('Ramesh Kumar (9876543210)');
      expect(
        tree.root.findByProps({ testID: 'bill-detail-total' }).props.children,
      ).toBe('₹500');
      expect(
        tree.root.findByProps({ testID: 'bill-detail-points-redeemed' }).props
          .children,
      ).toBe('-6 pts');
      expect(
        tree.root.findByProps({ testID: 'bill-points-earned-card' }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'bill-detail-points-earned' }).props
          .children,
      ).toBe('+17 pts');
      expect(tree.root.findByProps({ testID: 'whatsapp-icon' })).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'send-whatsapp-button' })
          .props.onPress();
      });

      expect(openUrlSpy).toHaveBeenCalledTimes(1);
      const url = openUrlSpy.mock.calls[0][0];
      expect(url).toContain('whatsapp://send?phone=919876543210&text=');
      const decoded = decodeURIComponent(url.split('text=')[1]);
      expect(decoded).toContain('Bill #102');
      expect(decoded).toContain('Ramesh Kumar (9876543210)');
      expect(decoded).toContain('₹500');
      expect(decoded).toContain('Points Redeemed: -6 pts');
      expect(decoded).toContain('Points Earned: +17 pts');
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);
});
