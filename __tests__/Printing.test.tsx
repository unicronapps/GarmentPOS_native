import React from 'react';
import {
  Alert,
  DeviceEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { AuthProvider } from '../src/context/AuthContext';
import { encodeCode128 } from '../src/printing/code128';
import { buildBill, buildReceiptLabels } from '../src/printing/escpos';
import { parseProperties } from '../src/printing/properties';
import { spread, toPrintable, wrapText } from '../src/printing/text';
import { buildStickerLabels } from '../src/printing/tspl';
import { BillDetailsScreen } from '../src/screens/BillDetailsScreen';
import { BillSuccessScreen } from '../src/screens/BillSuccessScreen';
import { PrintersScreen } from '../src/screens/PrintersScreen';
import { printLabels } from '../src/services/labelPrinterService';
import { saveAuthSession } from '../src/storage/authStorage';
import {
  assignPrinter,
  EMPTY_PRINTER_SETTINGS,
  loadPrinterSettings,
  printerFor,
  removePrinter,
  savePrinterSettings,
  upsertPrinter,
} from '../src/storage/printerStorage';
import { SaleRecord } from '../src/types/billing';
import { SavedPrinter } from '../src/types/printer';
import { TEST_STAFF } from '../jest/testIds';

const RECEIPT: SavedPrinter = {
  address: '00:11:22:33:44:55',
  name: 'Counter',
  language: 'escpos',
  paperWidth: 58,
  labelSize: { widthMm: 50, heightMm: 25, gapMm: 2 },
};
const STICKER: SavedPrinter = {
  ...RECEIPT,
  address: 'AA:BB:CC:DD:EE:FF',
  name: 'Stickers',
  language: 'tspl',
};

const sale: SaleRecord = {
  id: 'sale-1',
  store_id: 'store-1',
  bill_no: 25,
  customer_id: null,
  staff_id: 'staff-1',
  subtotal: '798.00',
  discount: '0.00',
  tax: '0.00',
  total: '798.00',
  created_at: '2026-12-15T06:00:00.000Z',
  items: [
    {
      id: 'item-1',
      store_id: 'store-1',
      sale_id: 'sale-1',
      variant_id: 'variant-1',
      qty: 2,
      unit_price: '399.00',
      unit_cost: '150.00',
      gst_rate: '5.00',
      line_total: '798.00',
    },
  ],
  payments: [],
};
const variantLabels = {
  'variant-1': { productName: 'Crew Tee', colour: 'Black', size: 'L' },
};
const label = {
  variantId: 'variant-1',
  productName: 'Crew Tee',
  colour: 'Black',
  size: 'L',
  barcode: '8901234567891',
  sellingPrice: 399,
  quantity: 3,
};

const asText = (bytes: number[]) => String.fromCharCode(...bytes);
const count = (text: string, part: string) => text.split(part).length - 1;

describe('print data', () => {
  test('text is reduced to what printers can print', () => {
    expect(toPrintable('₹1,200 · Café – “L”')).toBe('Rs.1,200 - Cafe - "L"');
    expect(wrapText('Blue cotton shirt', 11)).toEqual(['Blue cotton', 'shirt']);
    expect(wrapText('ABCDEFGH', 3)).toEqual(['ABC', 'DEF', 'GH']);
    expect(spread('Total', '99', 10)).toEqual(['Total   99']);
    expect(spread('Long name', '99', 10)).toEqual(['Long name', '        99']);
  });

  test('barcodes pack digit pairs and keep an odd last digit', () => {
    expect(encodeCode128('12345').data).toEqual([
      0x7b, 0x43, 12, 34, 0x7b, 0x42, 0x35,
    ]);
    expect(asText(encodeCode128('AB-1').data)).toBe('{BAB-1');
    expect(() => encodeCode128('₹')).toThrow('cannot print');
  });

  test('a bill has the store, items and total, within the paper width', () => {
    const bytes = buildBill(
      {
        store: { name: 'Urban Threads', gstin: 'GST123' },
        sale,
        variantLabels,
      },
      58,
    );
    const text = asText(bytes);
    expect(text).toContain('Urban Threads');
    expect(text).toContain('GSTIN: GST123');
    expect(text).toContain('Bill No: 25');
    expect(text).toContain('Crew Tee');
    expect(text).toMatch(/2 x 399\S* +798/);
    expect(text).toMatch(/TOTAL +Rs\.798/);
    expect(bytes.every(byte => byte >= 0 && byte <= 255)).toBe(true);
    const printable = text
      // eslint-disable-next-line no-control-regex
      .replace(/\x1b@|\x1b[aEd][\s\S]|\x1d!./g, '')
      .split('\n');
    expect(Math.max(...printable.map(line => line.length))).toBe(32);
  });

  test('GST is called included only when it is not added on top', () => {
    const bill = (change: Partial<SaleRecord>) =>
      asText(
        buildBill(
          { store: { name: 'S' }, sale: { ...sale, ...change }, variantLabels },
          80,
        ),
      );
    expect(bill({ tax: '38', total: '798' })).toContain('GST (included)');
    expect(bill({ tax: '38', total: '836' })).not.toContain('(included)');
    // Points lower the total but do not change how GST was charged
    expect(
      bill({ tax: '38', points_redeemed: 50, total: '786' }),
    ).not.toContain('(included)');
  });

  test('labels repeat per copy on a roll and use the copy count on stickers', () => {
    const roll = asText(buildReceiptLabels([{ label, copies: 3 }], 58));
    expect(count(roll, 'Crew Tee')).toBe(3);

    const sticker = asText(
      buildStickerLabels([{ label, copies: 3 }], STICKER.labelSize),
    );
    expect(sticker).toContain('SIZE 50 mm,25 mm\r\n');
    expect(sticker).toContain('"8901234567891"');
    expect(sticker).toContain('PRINT 1,3\r\n');
    expect(() =>
      buildStickerLabels(
        [{ label: { ...label, barcode: 'A'.repeat(60) }, copies: 1 }],
        STICKER.labelSize,
      ),
    ).toThrow('too long');
  });

  test('printer replies become readable details', () => {
    const name = Array.from('_EPSON\0', c => c.charCodeAt(0));
    expect(
      parseProperties('escpos', [[0x12], [0x12], name, [], [], []]),
    ).toMatchObject({
      status: 'Ready',
      statusOk: true,
      paper: 'Loaded',
      maker: 'EPSON',
      model: null,
    });
    expect(
      parseProperties('escpos', [[0x32], [0x72], [], [], [], []]),
    ).toMatchObject({ statusOk: false, paper: 'Out of paper' });
    expect(parseProperties('escpos', [[], [], [], [], [], []]).status).toBe(
      null,
    );
    expect(parseProperties('tspl', [[0x04], []])).toMatchObject({
      status: 'Out of labels',
      statusOk: false,
    });
  });
});

describe('printer choices', () => {
  test('each job has its own printer and stickers never get bills', () => {
    let settings = upsertPrinter(EMPTY_PRINTER_SETTINGS, RECEIPT);
    settings = upsertPrinter(settings, STICKER);
    expect(printerFor(settings, 'bill')?.name).toBe('Counter');
    expect(printerFor(settings, 'label')?.name).toBe('Stickers');

    expect(
      printerFor(assignPrinter(settings, 'bill', STICKER.address), 'bill'),
    ).toBeNull();
    expect(
      printerFor(
        upsertPrinter(settings, { ...RECEIPT, language: 'tspl' }),
        'bill',
      ),
    ).toBeNull();

    const removed = removePrinter(settings, STICKER.address);
    expect(printerFor(removed, 'label')).toBeNull();
    expect(printerFor(removed, 'bill')?.name).toBe('Counter');
  });
});

describe('printing from the app', () => {
  const native = {
    getState: jest.fn(),
    requestEnable: jest.fn(),
    getPairedDevices: jest.fn(),
    startScan: jest.fn(),
    stopScan: jest.fn(),
    pair: jest.fn(),
    print: jest.fn(),
    query: jest.fn(),
  };
  const originalOS = Platform.OS;
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  const act = ReactTestRenderer.act;
  const find = (testID: string) => tree!.root.findByProps({ testID });
  const press = (testID: string) =>
    act(async () => {
      await find(testID).props.onPress();
    });
  const render = (element: React.ReactElement) =>
    act(async () => {
      tree = ReactTestRenderer.create(<AuthProvider>{element}</AuthProvider>);
    });
  // Toasts are shown a moment later, see feedback.ts
  const waitForToast = () =>
    act(async () => {
      await new Promise<void>(resolve => setTimeout(resolve, 150));
    });
  const printedText = (call = 0) => asText(native.print.mock.calls[call][1]);

  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    Platform.OS = 'android';
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    jest
      .spyOn(PermissionsAndroid, 'requestMultiple')
      .mockImplementation(
        async permissions =>
          Object.fromEntries(permissions.map(p => [p, 'granted'])) as never,
      );
    (globalThis.fetch as jest.Mock).mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.includes('/sales/') ? sale : []),
    }));
    Object.values(native).forEach(fn => fn.mockReset().mockResolvedValue(null));
    native.getState.mockResolvedValue('on');
    native.getPairedDevices.mockResolvedValue([]);
    NativeModules.BluetoothPrinter = native;
    (Toast.show as jest.Mock).mockClear();
    await saveAuthSession({
      storeName: 'Urban Threads',
      storeId: 'store-1',
      phoneNumber: '9876543210',
      accessToken: 'dummy-token',
      validPlan: 'PRO',
      validUpto: '2027-12-15',
      staff: TEST_STAFF,
    });
  });

  afterEach(async () => {
    await waitForToast();
    await act(async () => tree?.unmount());
    tree = undefined;
    Platform.OS = originalOS;
    delete NativeModules.BluetoothPrinter;
  });

  const navigation = () =>
    ({
      addListener: jest.fn(() => () => {}),
      navigate: jest.fn(),
      replace: jest.fn(),
      popToTop: jest.fn(),
    } as any);

  test('a found printer is paired, set up, saved and tested', async () => {
    native.query.mockResolvedValue([[0x12], [0x12], [], [], [], []]);
    await render(<PrintersScreen />);
    expect(find('printers-empty')).toBeTruthy();

    await press('printers-add');
    await press('add-printer-scan');
    await act(async () => {
      DeviceEventEmitter.emit('BluetoothPrinterFound', {
        address: RECEIPT.address,
        name: 'MPT-80',
        paired: false,
        deviceClass: 0x0680,
        lowEnergyOnly: false,
      });
    });
    await press(`printer-device-${RECEIPT.address}`);
    expect(native.pair).toHaveBeenCalledWith(RECEIPT.address);
    await press('printer-save');

    expect(find('printers-bill-name').props.children).toBe('MPT-80');
    expect(find('printers-label-name').props.children).toBe('Not chosen');
    await press(`printer-use-label-${RECEIPT.address}`);
    const saved = await loadPrinterSettings();
    expect(printerFor(saved, 'label')?.address).toBe(RECEIPT.address);
    expect(saved.printers[0].paperWidth).toBe(80);

    await press(`printer-test-${RECEIPT.address}`);
    expect(printedText()).toContain('Printer is ready');

    await press(`printer-info-${RECEIPT.address}`);
    expect(find('printer-info-status').props.children).toBe('Ready');
    expect(find('printer-info-model').props.children).toBe('Not reported');
  });

  test('Bluetooth being off is explained with a way to turn it on', async () => {
    native.getState.mockResolvedValue('off');
    await render(<PrintersScreen />);
    await press('printers-add');
    expect(find('add-printer-error').props.children).toContain(
      'Bluetooth is off',
    );
    await press('add-printer-turn-on');
    expect(native.requestEnable).toHaveBeenCalledTimes(1);
  });

  test('a printer can be removed', async () => {
    await savePrinterSettings(upsertPrinter(EMPTY_PRINTER_SETTINGS, RECEIPT));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<PrintersScreen />);
    await press(`printer-edit-${RECEIPT.address}`);
    await press('printer-remove');
    await act(async () => {
      alert.mock.calls[0][2]?.find(b => b.text === 'Remove')?.onPress?.();
    });
    expect(find('printers-empty')).toBeTruthy();
    expect((await loadPrinterSettings()).printers).toEqual([]);
  });

  test('bills and labels go to their own printers', async () => {
    await savePrinterSettings(
      upsertPrinter(upsertPrinter(EMPTY_PRINTER_SETTINGS, RECEIPT), STICKER),
    );
    await render(
      <BillSuccessScreen
        navigation={navigation()}
        route={{ params: { sale, customer: null, variantLabels } } as any}
      />,
    );
    await press('bill-success-print');
    expect(native.print.mock.calls[0][0]).toBe(RECEIPT.address);
    expect(printedText()).toContain('Crew Tee');

    const result = await printLabels([label], { 'variant-1': 2 });
    expect(result.totalLabels).toBe(2);
    expect(native.print.mock.calls[1][0]).toBe(STICKER.address);
    expect(printedText(1)).toContain('PRINT 1,2');
  });

  test('the bill page prints, and a printer problem is shown', async () => {
    await savePrinterSettings(upsertPrinter(EMPTY_PRINTER_SETTINGS, RECEIPT));
    await render(
      <BillDetailsScreen
        navigation={navigation()}
        route={
          {
            params: { saleId: sale.id, initialSale: sale, variantLabels },
          } as any
        }
      />,
    );
    native.print.mockRejectedValueOnce({ code: 'CONNECT_FAILED' });
    await press('print-bill-button');
    await waitForToast();
    expect(Toast.show).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text2: expect.stringContaining('Could not reach the printer'),
      }),
    );
    await press('print-bill-button');
    expect(native.print).toHaveBeenCalledTimes(2);
    expect(printedText(1)).toContain('Bill No: 25');
  });

  test('with no printer the bill page offers to add one', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const nav = navigation();
    await render(
      <BillDetailsScreen
        navigation={nav}
        route={
          {
            params: { saleId: sale.id, initialSale: sale, variantLabels },
          } as any
        }
      />,
    );
    await press('print-bill-button');
    expect(native.print).not.toHaveBeenCalled();
    alert.mock.calls[0][2]?.find(b => b.text === 'Add printer')?.onPress?.();
    expect(nav.navigate).toHaveBeenCalledWith('Printers');
  });
});
