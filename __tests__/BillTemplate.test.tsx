import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from '../src/context/AuthContext';
import { buildBill } from '../src/printing/escpos';
import { BillTemplateScreen } from '../src/screens/BillTemplateScreen';
import {
  BILL_TEMPLATE_STORAGE_KEY,
  BillTemplate,
  DEFAULT_BILL_TEMPLATE,
  loadBillTemplate,
} from '../src/storage/billTemplateStorage';
import { SaleRecord } from '../src/types/billing';
import { buildWhatsAppBillMessage } from '../src/utils/whatsappBill';

const act = ReactTestRenderer.act;

const sale: SaleRecord = {
  id: 'sale-1',
  store_id: 'store-1',
  bill_no: 7,
  customer_id: null,
  staff_id: 'staff-1',
  subtotal: '100.00',
  discount: '0.00',
  tax: '0.00',
  total: '100.00',
  created_at: '2026-12-19T06:00:00.000Z',
  items: [
    {
      id: 'i1',
      store_id: 'store-1',
      sale_id: 'sale-1',
      variant_id: null,
      is_custom: true,
      item_name: 'Belt',
      qty: 1,
      unit_price: '100.00',
      unit_cost: '0.00',
      gst_rate: '0.00',
      line_total: '100.00',
    },
  ],
  payments: [],
};

const template: BillTemplate = {
  headers: [
    { id: 'a', text: 'Exchange within 7 days', visible: true },
    { id: 'b', text: 'Secret header', visible: false },
  ],
  footers: [{ id: 'c', text: 'Visit again', visible: true }],
  showAddress: false,
  showPhone: true,
  showGstin: true,
};

const printed = (t?: BillTemplate) =>
  String.fromCharCode(
    ...buildBill(
      {
        store: { name: 'S', address: 'MG Road', phone: '98765' },
        sale,
        variantLabels: {},
        template: t,
      },
      58,
    ),
  );

describe('bill template on bills', () => {
  test('prints shown lines, and leaves out hidden ones', () => {
    const text = printed(template);
    expect(text).toContain('Exchange within 7 days');
    expect(text).toContain('Visit again');
    expect(text).toContain('Phone: 98765');
    expect(text).not.toContain('Secret header');
    expect(text).not.toContain('MG Road');
    expect(text).not.toContain('Thank you');
  });

  test('without a template, bills look as before', () => {
    expect(printed()).toContain('MG Road');
    expect(printed()).toContain('Thank you for shopping with us!');
    expect(buildWhatsAppBillMessage({ sale })).toContain('Thank you');
  });

  test('WhatsApp bills use the same lines', () => {
    const message = buildWhatsAppBillMessage({ sale, template });
    expect(message).toContain('Exchange within 7 days');
    expect(message).toContain('Visit again');
    expect(message).not.toContain('Secret header');
  });

  test('a broken saved template falls back to the default', async () => {
    await AsyncStorage.setItem(BILL_TEMPLATE_STORAGE_KEY, '{oops');
    expect(await loadBillTemplate()).toEqual(DEFAULT_BILL_TEMPLATE);
  });
});

describe('BillTemplateScreen', () => {
  let tree: ReactTestRenderer.ReactTestRenderer;
  const navigation = {
    addListener: jest.fn(() => () => {}),
    dispatch: jest.fn(),
  } as any;
  const find = (testID: string) => tree.root.findByProps({ testID });
  const press = (testID: string) =>
    act(async () => {
      await find(testID).props.onPress();
    });
  const type = (testID: string, text: string) =>
    act(async () => {
      find(testID).props.onChangeText(text);
    });

  beforeEach(async () => {
    await AsyncStorage.clear();
    await act(async () => {
      tree = ReactTestRenderer.create(
        <AuthProvider>
          <BillTemplateScreen
            navigation={navigation}
            route={{ key: 't', name: 'BillTemplate', params: undefined }}
          />
        </AuthProvider>,
      );
    });
  });

  afterEach(async () => {
    await act(async () => tree.unmount());
  });

  test('adds, hides and deletes lines, and saves them on the phone', async () => {
    expect(find('template-save').props.disabled).toBe(true);

    await press('template-header-add');
    await type('template-header-input-0', 'No returns on sale items');
    await press('template-footer-add');
    await type('template-footer-input-1', 'Follow us @shop');
    await press('template-footer-toggle-0');
    // A blank line is dropped on save
    await press('template-header-add');

    const preview = () =>
      find('template-preview')
        .findAll(node => typeof node.props.children === 'string')
        .map(node => node.props.children)
        .join('\n');
    expect(preview()).toContain('No returns on sale items');
    expect(preview()).not.toContain('Thank you');

    await press('template-save');
    const saved = await loadBillTemplate();
    expect(saved.headers.map(line => line.text)).toEqual([
      'No returns on sale items',
    ]);
    expect(saved.footers).toMatchObject([
      { text: 'Thank you for shopping with us!', visible: false },
      { text: 'Follow us @shop', visible: true },
    ]);

    await press('template-footer-delete-0');
    await press('template-save');
    expect((await loadBillTemplate()).footers).toHaveLength(1);
  });
});
