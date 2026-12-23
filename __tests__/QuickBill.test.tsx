import React from 'react';
import { NativeModules } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../src/config/api';
import { AuthProvider } from '../src/context/AuthContext';
import { buildBill } from '../src/printing/escpos';
import { BillDetailsScreen } from '../src/screens/BillDetailsScreen';
import { QuickBillScreen } from '../src/screens/QuickBillScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import { SaleRecord } from '../src/types/billing';
import {
  parseQuickBill,
  pressQuickBillKey,
  QuickBillKey,
  removeQuickBillTerm,
} from '../src/utils/quickBill';
import { buildWhatsAppBillMessage } from '../src/utils/whatsappBill';
import { TEST_STAFF } from '../jest/testIds';

const act = ReactTestRenderer.act;
const type = (keys: string) =>
  Array.from(keys).reduce(
    (text, key) => pressQuickBillKey(text, key as QuickBillKey),
    '',
  );

const quickSale: SaleRecord = {
  id: 'sale-9',
  store_id: 'store-1',
  bill_no: 9,
  customer_id: null,
  staff_id: 'staff-1',
  subtotal: '774.00',
  discount: '0.00',
  tax: '0.00',
  total: '774.00',
  created_at: '2026-12-19T06:00:00.000Z',
  items: [
    {
      id: 'i1',
      store_id: 'store-1',
      sale_id: 'sale-9',
      variant_id: null,
      is_custom: true,
      item_name: 'Alteration',
      qty: 2,
      unit_price: '312.00',
      unit_cost: '0.00',
      gst_rate: '0.00',
      line_total: '624.00',
    },
    {
      id: 'i2',
      store_id: 'store-1',
      sale_id: 'sale-9',
      variant_id: null,
      is_custom: true,
      item_name: null,
      qty: 1,
      unit_price: '150.00',
      unit_cost: '0.00',
      gst_rate: '0.00',
      line_total: '150.00',
    },
  ],
  payments: [],
};

describe('calculator', () => {
  const lines = (text: string) =>
    parseQuickBill(text).terms.map(term => [
      term.kind,
      term.unitPrice,
      term.qty,
    ]);

  test('reads price times quantity, and plus as the next item', () => {
    expect(lines('312*2+150')).toEqual([
      ['item', 312, 2],
      ['item', 150, 1],
    ]);
    expect(parseQuickBill('312*2+150').total).toBe(774);
    // Cheap items sold in bulk keep the same order
    expect(lines('10*12')).toEqual([['item', 10, 12]]);
    // Only a whole number can be the quantity
    expect(lines('2*312.50')).toEqual([['item', 312.5, 2]]);
    expect(lines('312.5*2.5')).toEqual([['item', 781.25, 1]]);
    // Still being typed
    expect(parseQuickBill('312*').total).toBe(312);
    expect(parseQuickBill('312*2+').total).toBe(624);
    expect(parseQuickBill('').terms).toEqual([]);
  });

  test('adds paise exactly', () => {
    expect(parseQuickBill('0.10+0.20').total).toBe(0.3);
    expect(parseQuickBill('19.99*3').total).toBe(59.97);
  });

  test('minus takes a discount, as an amount or a percentage', () => {
    expect(parseQuickBill('500-50')).toMatchObject({
      subtotal: 500,
      discount: 50,
      total: 450,
    });
    // Of the amount so far, after earlier discounts
    expect(parseQuickBill('500-100-10%+60')).toMatchObject({
      subtotal: 560,
      discount: 140,
      total: 420,
    });
    expect(parseQuickBill('100-150').error).toContain('more than the bill');
    expect(parseQuickBill('9999999*9999999').error).toContain('too large');
  });

  test('keys can never build an invalid calculation', () => {
    expect(type('+*-312')).toBe('312');
    expect(type('312+*2')).toBe('312*2');
    expect(type('1.2.345')).toBe('1.23');
    expect(type('005')).toBe('5');
    expect(type('.5')).toBe('0.5');
    expect(type('12345678')).toBe('1234567');
    expect(type('50%')).toBe('50');
    expect(type('500-10%%*5+2')).toBe('500-10%+2');
    expect(pressQuickBillKey('31', 'back')).toBe('3');
    expect(pressQuickBillKey('31', 'clear')).toBe('');
  });

  test('removing a line leaves the others alone', () => {
    const text = '312*2+150-20';
    const { terms } = parseQuickBill(text);
    expect(removeQuickBillTerm(text, terms[0])).toBe('150-20');
    expect(removeQuickBillTerm(text, terms[1])).toBe('312*2-20');
    expect(removeQuickBillTerm(text, terms[2])).toBe('312*2+150');
  });
});

describe('lines without a product', () => {
  test('print and share with the typed name or an item number', () => {
    const printed = String.fromCharCode(
      ...buildBill(
        { store: { name: 'S' }, sale: quickSale, variantLabels: {} },
        58,
      ),
    );
    const shared = buildWhatsAppBillMessage({ sale: quickSale });
    for (const text of [printed, shared]) {
      expect(text).toContain('Alteration');
      expect(text).toContain('Item 2');
    }
  });
});

describe('QuickBillScreen', () => {
  let tree: ReactTestRenderer.ReactTestRenderer;
  let fetchMock: jest.Mock;
  let saleFails = false;
  const playSaleComplete = jest.fn();
  const navigation = {
    addListener: jest.fn(() => () => {}),
    navigate: jest.fn(),
    replace: jest.fn(),
    dispatch: jest.fn(),
  } as any;

  const find = (testID: string) => tree.root.findByProps({ testID });
  const press = (testID: string) =>
    act(async () => {
      await find(testID).props.onPress();
    });
  const typeOnKeypad = async (keys: string) => {
    for (const key of keys) {
      await press(`quick-key-${key}`);
    }
  };
  const saleBodies = () =>
    fetchMock.mock.calls
      .filter(
        ([url, init]) =>
          url === `${API_BASE_URL}/sales` && init?.method === 'POST',
      )
      .map(([, init]) => JSON.parse(init.body));

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    saleFails = false;
    NativeModules.ScanFeedback = { playSaleComplete };
    await saveAuthSession({
      storeName: 'Urban Threads',
      storeId: 'store-1',
      phoneNumber: '9876543210',
      accessToken: 'dummy-token',
      validPlan: 'PRO',
      validUpto: '2027-12-15',
      staff: TEST_STAFF,
    });
    fetchMock = jest.fn(async (url: string, init?: { method?: string }) => {
      const isSale = init?.method === 'POST' && url.endsWith('/sales');
      const ok = !(isSale && saleFails);
      const body = isSale ? (ok ? quickSale : { error: 'Server busy' }) : [];
      return {
        ok,
        status: ok ? 200 : 500,
        json: async () => body,
        text: async () => JSON.stringify(body),
      };
    });
    (globalThis as { fetch?: unknown }).fetch = fetchMock;
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <QuickBillScreen
            navigation={navigation}
            route={{ key: 'q', name: 'QuickBill', params: undefined }}
          />
        </AuthProvider>,
      );
    });
  });

  afterEach(async () => {
    await act(async () => tree.unmount());
  });

  test('sends a typed bill as custom items, once', async () => {
    expect(find('quick-bill-create').props.disabled).toBe(true);
    await typeOnKeypad('312*2+150-24');
    expect(find('quick-bill-text').props.children).toBe('312 × 2 + 150 − 24');
    expect(find('quick-bill-total').props.children).toBe('₹750');

    await press('quick-line-0');
    await act(async () => {
      find('quick-name-input').props.onChangeText('Alteration');
    });
    await press('quick-name-save');

    await press('payment-method-card');
    await act(async () => {
      const { onPress } = find('quick-bill-create').props;
      await Promise.all([onPress(), onPress()]);
    });

    expect(saleBodies()).toHaveLength(1);
    expect(saleBodies()[0]).toMatchObject({
      items: [
        { is_custom: true, item_name: 'Alteration', qty: 2, unit_price: 312 },
        { is_custom: true, qty: 1, unit_price: 150 },
      ],
      discount: 24,
      payments: [{ method: 'card', amount: 750 }],
    });
    expect(saleBodies()[0].items[1]).not.toHaveProperty('item_name');
    expect(playSaleComplete).toHaveBeenCalledTimes(1);
    expect(navigation.replace).toHaveBeenCalledWith('BillSuccess', {
      sale: quickSale,
      customer: null,
      variantLabels: {},
    });
  });

  test('a name belongs to its line only', async () => {
    await typeOnKeypad('100+200');
    await press('quick-line-1');
    await act(async () => {
      find('quick-name-input').props.onChangeText('Belt');
    });
    await press('quick-name-save');

    // Moves up with its line
    await press('quick-line-remove-0');
    await press('quick-bill-create');
    expect(saleBodies()[0].items).toEqual([
      { is_custom: true, item_name: 'Belt', qty: 1, unit_price: 200 },
    ]);

    // Goes away with its line
    await press('quick-key-clear');
    await typeOnKeypad('50');
    await press('quick-bill-create');
    expect(saleBodies()[1].items).toEqual([
      { is_custom: true, qty: 1, unit_price: 50 },
    ]);
  });

  test('UPI without a saved ID warns, and is sent as the method', async () => {
    await typeOnKeypad('250');
    await press('payment-method-upi');
    // This store has no UPI ID saved
    expect(find('upi-missing')).toBeTruthy();
    await press('quick-bill-create');
    expect(saleBodies()[0].payments).toEqual([{ method: 'upi', amount: 250 }]);
  });

  test('a failed save keeps the bill and plays no sale sound', async () => {
    saleFails = true;
    await typeOnKeypad('99');
    await press('quick-bill-create');
    expect(find('quick-bill-error')).toBeTruthy();
    expect(find('quick-bill-total').props.children).toBe('₹99');
    expect(playSaleComplete).not.toHaveBeenCalled();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  test('a bill that comes to zero or less cannot be created', async () => {
    await typeOnKeypad('100-100');
    expect(find('quick-bill-create').props.disabled).toBe(true);
    await typeOnKeypad('0');
    expect(find('quick-bill-error').props.children).toContain('discount');
    expect(find('quick-bill-create').props.disabled).toBe(true);
  });
});

test('bill details show calculator lines', async () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  (globalThis as { fetch?: unknown }).fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => (url.includes('/sales/') ? quickSale : []),
  }));
  await act(async () => {
    tree = ReactTestRenderer.create(
      <AuthProvider>
        <BillDetailsScreen
          navigation={
            { addListener: jest.fn(() => () => {}), navigate: jest.fn() } as any
          }
          route={
            {
              params: {
                saleId: 'sale-9',
                initialSale: quickSale,
                variantLabels: {},
              },
            } as any
          }
        />
      </AuthProvider>,
    );
  });
  const text = JSON.stringify(tree.toJSON());
  expect(text).toContain('Alteration');
  expect(text).toContain('Item 2');
  await act(async () => tree.unmount());
});
