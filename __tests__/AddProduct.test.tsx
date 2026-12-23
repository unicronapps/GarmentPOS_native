import React from 'react';
import { Alert } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { launchImageLibrary } from 'react-native-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from '../src/context/AuthContext';
import { AddProductScreen } from '../src/screens/AddProductScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import * as productService from '../src/services/productService';
import * as labelPrinterService from '../src/services/labelPrinterService';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF_ID, TEST_STAFF } from '../jest/testIds';
import { CreateProductApiRequest } from '../src/types/product';
import {
  generateStoreBarcode,
  generateUuid,
  isCompactCode128Barcode,
} from '../src/utils/idAndBarcode';

function createMockNavigation() {
  const listeners: Record<string, Array<(event: unknown) => void>> = {};
  return {
    navigation: {
      addListener: jest.fn((event: string, cb: (e: unknown) => void) => {
        listeners[event] = listeners[event] ?? [];
        listeners[event].push(cb);
        return () => {
          listeners[event] = (listeners[event] ?? []).filter(fn => fn !== cb);
        };
      }),
      canGoBack: jest.fn(() => true),
      goBack: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<typeof AddProductScreen>['navigation'],
    route: {
      key: 'AddProduct-test',
      name: 'AddProduct',
      params: undefined,
    } as unknown as React.ComponentProps<typeof AddProductScreen>['route'],
    emitBeforeRemove() {
      const preventDefault = jest.fn();
      const event = {
        data: { action: { type: 'GO_BACK' } },
        preventDefault,
      };
      (listeners.beforeRemove ?? []).forEach(cb => cb(event));
      return event;
    },
  };
}

const UPLOADED_URL = 'https://images.example.com/black.webp';

/** Answers the "where from" question with Gallery and returns this photo. */
function choosePhotoFromGallery(uri: string) {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(button => button.text === 'Gallery')?.onPress?.();
  });
  jest.mocked(launchImageLibrary).mockResolvedValue({ assets: [{ uri }] });
}

function postedUrls(): string[] {
  const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
  return fetchMock.mock.calls
    .filter(call => call[1]?.method === 'POST')
    .map(call => call[0]);
}

describe('AddProductScreen & product utilities', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    productService.clearProductRequestCache();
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
          url ===
            `${API_BASE_URL}/categories?store_id=${encodeURIComponent(
              TEST_STORE_ID,
            )}`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                id: 'cat-tshirts',
                store_id: TEST_STORE_ID,
                name: 'T-Shirts',
              },
            ],
          };
        }
        if (
          method === 'GET' &&
          url ===
            `${API_BASE_URL}/brands?store_id=${encodeURIComponent(
              TEST_STORE_ID,
            )}`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                id: 'brand-house',
                store_id: TEST_STORE_ID,
                name: 'HouseBrand',
              },
            ],
          };
        }

        if (url === `${API_BASE_URL}/products/images`) {
          return {
            ok: true,
            status: 201,
            json: async () => ({ url: UPLOADED_URL }),
          };
        }

        const body = JSON.parse(init?.body ?? '{}') as CreateProductApiRequest;
        return {
          ok: true,
          status: 201,
          json: async () => ({
            id: 'bda29074-035c-4e60-8197-313f94aaae4a',
            store_id: body.store_id,
            name: body.name,
            category: body.category,
            brand: body.brand,
            category_id: body.category_id ?? null,
            brand_id: body.brand_id ?? null,
            hsn_code: body.hsn_code,
            gst_rate: body.gst_rate,
            created_at: new Date().toISOString(),
            variants: body.variants.map((v, idx) => ({
              id: `server-var-${idx}`,
              ...v,
            })),
            images: body.images.map((img, idx) => ({
              id: `server-img-${idx}`,
              ...img,
            })),
          }),
        };
      },
    );
  });

  test('generates valid UUIDs and unique compact Code 128 store barcodes', () => {
    const id1 = generateUuid();
    const id2 = generateUuid();
    expect(id1).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(id1).not.toBe(id2);

    const existing = new Set<string>();
    const b1 = generateStoreBarcode(TEST_STORE_ID, id1, existing);
    const b2 = generateStoreBarcode(TEST_STORE_ID, id2, existing);
    expect(b1).not.toBe(b2);
    expect(isCompactCode128Barcode(b1)).toBe(true);
    expect(isCompactCode128Barcode(b2)).toBe(true);
  });

  test('defaults to Free size and Default colour, blocks duplicate chips ignoring case, and preserves quantities on remove/re-add', async () => {
    const mockNav = createMockNavigation();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <AddProductScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'fallback-size-hint' }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'fallback-colour-hint' }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'qty-Default-Free size' }),
      ).toBeTruthy();

      // Block duplicate colour ignoring case ("blue" vs preset "Blue")
      const colourInput = tree.root.findByProps({
        testID: 'colours-custom-input',
      });
      const addColourBtn = tree.root.findByProps({
        testID: 'colours-add-button',
      });
      await ReactTestRenderer.act(async () => {
        colourInput.props.onChangeText('  blue  ');
      });
      await ReactTestRenderer.act(async () => {
        addColourBtn.props.onPress();
      });
      expect(tree.root.findByProps({ testID: 'colours-error' })).toBeTruthy();

      // Select Blue + M and type quantity 7
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'colours-chip-Blue' }).props.onPress();
        tree.root.findByProps({ testID: 'sizes-chip-M' }).props.onPress();
      });

      const qtyBlueM = tree.root.findByProps({ testID: 'qty-Blue-M' });
      await ReactTestRenderer.act(async () => {
        qtyBlueM.props.onChangeText('7');
      });
      expect(
        tree.root.findByProps({ testID: 'total-pieces-count' }).props.children,
      ).toBe(7);

      // Remove M and re-add M -> quantity 7 must survive
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'sizes-chip-M' }).props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'sizes-chip-M' }).props.onPress();
      });

      expect(tree.root.findByProps({ testID: 'qty-Blue-M' }).props.value).toBe(
        '7',
      );
      expect(
        tree.root.findByProps({ testID: 'total-pieces-count' }).props.children,
      ).toBe(7);

      // Fill all sets every active cell to 3
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'fill-all-input' })
          .props.onChangeText('3');
      });
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'fill-all-button' }).props.onPress();
      });
      expect(tree.root.findByProps({ testID: 'qty-Blue-M' }).props.value).toBe(
        '3',
      );
      expect(
        tree.root.findByProps({ testID: 'total-pieces-count' }).props.children,
      ).toBe(3);

      // Fill row for Blue sets Blue row to 9
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'fill-row-Blue' }).props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'row-fill-input' })
          .props.onChangeText('9');
      });
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'row-fill-apply' }).props.onPress();
      });
      expect(tree.root.findByProps({ testID: 'qty-Blue-M' }).props.value).toBe(
        '9',
      );
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('validates required fields and saves variants + stock_movements + prints labels properly', async () => {
    const saveSpy = jest.spyOn(productService, 'saveProduct');
    const printSpy = jest.spyOn(labelPrinterService, 'printLabels');
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    const mockNav = createMockNavigation();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <AddProductScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });

      // Trigger validation errors on empty form
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'save-product-button' })
          .props.onPress();
      });
      expect(tree.root.findByProps({ testID: 'error-name' })).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'error-selling-price' }),
      ).toBeTruthy();
      expect(saveSpy).not.toHaveBeenCalled();

      // Fill product details
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-name-input' })
          .props.onChangeText('  Linen Kurta  ');
        tree.root
          .findByProps({ testID: 'product-mrp-input' })
          .props.onChangeText('1299');
        tree.root
          .findByProps({ testID: 'product-selling-input' })
          .props.onChangeText('999');
        tree.root.findByProps({ testID: 'colours-chip-Black' }).props.onPress();
        tree.root.findByProps({ testID: 'sizes-chip-S' }).props.onPress();
        tree.root.findByProps({ testID: 'sizes-chip-M' }).props.onPress();
        tree.root.findByProps({ testID: 'sizes-chip-L' }).props.onPress();
      });

      // Select category & brand from fetched catalog pickers, plus verify "Continue without" clears selection
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-category-selector' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-picker-item-cat-tshirts' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-category-selector' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'catalog-picker-continue-without' }),
      ).toBeTruthy();
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-picker-continue-without' })
          .props.onPress();
      });
      expect(
        tree.root.findAllByProps({ testID: 'product-category-clear' }),
      ).toHaveLength(0);
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-category-selector' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-picker-item-cat-tshirts' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-brand-selector' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'catalog-picker-continue-without' }),
      ).toBeTruthy();
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-picker-item-brand-house' })
          .props.onPress();
      });

      // Attach optional photo for Black
      choosePhotoFromGallery('file:///cache/black.jpg');
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'pick-photo-Black' })
          .props.onPress();
      });

      // Set Black/S = 5, Black/M = 0 (creates variant without stock_movement), disable Black/L
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'qty-Black-S' })
          .props.onChangeText('5');
      });

      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'more-Black-L' }).props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'cell-disable-switch' })
          .props.onValueChange(true);
      });
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'cell-modal-save' }).props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'total-variants-count' }).props
          .children,
      ).toBe(2);
      expect(
        tree.root.findByProps({ testID: 'total-pieces-count' }).props.children,
      ).toBe(5);

      // Unsaved warning fires on beforeRemove
      const beforeRemoveEvent = mockNav.emitBeforeRemove();
      expect(beforeRemoveEvent.preventDefault).toHaveBeenCalled();

      // Save and print labels
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'save-and-print-button' })
          .props.onPress();
      });

      expect(saveSpy).toHaveBeenCalledTimes(1);
      const savedRequest = saveSpy.mock.calls[0][0];
      expect(savedRequest.product.name).toBe('Linen Kurta');
      expect(savedRequest.product.store_id).toBe(TEST_STORE_ID);
      expect(savedRequest.product_images).toHaveLength(1);
      expect(savedRequest.product_images[0].colour).toBe('Black');
      expect(savedRequest.variants).toHaveLength(2);
      expect(
        savedRequest.variants.every(
          v => !('stock_qty' in (v as unknown as Record<string, unknown>)),
        ),
      ).toBe(true);
      expect(savedRequest.stock_movements).toHaveLength(1);
      expect(savedRequest.stock_movements[0].qty_delta).toBe(5);
      expect(savedRequest.stock_movements[0].reason).toBe('purchase');

      // Verify POST /products request matches .http/products.http shape
      const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
      const postCalls = fetchMock.mock.calls.filter(
        call => (call[1] as { method?: string } | undefined)?.method === 'POST',
      );
      // The photo goes up first, then the product
      expect(postCalls).toHaveLength(2);
      expect(postCalls[0][0]).toBe(`${API_BASE_URL}/products/images`);
      const [calledUrl, calledInit] = postCalls[1];
      expect(calledUrl).toBe(`${API_BASE_URL}/products`);
      expect(calledInit.method).toBe('POST');
      const sentPayload = JSON.parse(
        calledInit.body,
      ) as CreateProductApiRequest;
      expect(sentPayload.store_id).toBe(TEST_STORE_ID);
      expect(sentPayload.staff_id).toBe(TEST_STAFF_ID);
      expect(sentPayload.name).toBe('Linen Kurta');
      expect(sentPayload.category).toBe('T-Shirts');
      expect(sentPayload.brand).toBe('HouseBrand');
      expect(sentPayload.category_id).toBe('cat-tshirts');
      expect(sentPayload.brand_id).toBe('brand-house');
      expect(sentPayload.gst_rate).toBe(0);
      expect(sentPayload.variants).toHaveLength(2);
      expect(sentPayload.variants[0]).toMatchObject({
        colour: 'Black',
        size: 'S',
        mrp: 1299,
        selling_price: 999,
        low_stock_level: 3,
        opening_qty: 5,
      });
      expect(sentPayload.variants[1]).toMatchObject({
        colour: 'Black',
        size: 'M',
        mrp: 1299,
        selling_price: 999,
        low_stock_level: 3,
        opening_qty: 0,
      });
      expect(sentPayload.images).toHaveLength(1);
      expect(sentPayload.images[0]).toMatchObject({
        colour: 'Black',
        url: UPLOADED_URL,
      });

      // Idempotent retry test with same product ID does not call POST again
      const retryResult = await productService.saveProduct(savedRequest);
      expect(retryResult.deduplicated).toBe(true);
      const postCallsAfterRetry = fetchMock.mock.calls.filter(
        call => (call[1] as { method?: string } | undefined)?.method === 'POST',
      );
      expect(postCallsAfterRetry).toHaveLength(2);

      // printLabels called with copies = quantity by default (using server-returned variant IDs)
      const saveResult = await saveSpy.mock.results[0].value;
      expect(printSpy).toHaveBeenCalledTimes(1);
      const [printVariants, printCopies] = printSpy.mock.calls[0];
      expect(printVariants).toHaveLength(2);
      const sVariant = saveResult.variants.find(
        (v: { size: string }) => v.size === 'S',
      )!;
      const mVariant = saveResult.variants.find(
        (v: { size: string }) => v.size === 'M',
      )!;
      expect(printCopies?.[sVariant.id]).toBe(5);
      expect(printCopies?.[mVariant.id]).toBe(0);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test.each([
    { failing: 'product', failingUrl: `${API_BASE_URL}/products` },
    { failing: 'photo', failingUrl: `${API_BASE_URL}/products/images` },
  ])(
    'uploads a photo only on Save, and recovers when the $failing request fails once',
    async ({ failing, failingUrl }) => {
      const mockNav = createMockNavigation();
      const workingFetch = globalThis.fetch as unknown as jest.Mock;
      let shouldFail = true;
      (globalThis as { fetch?: unknown }).fetch = jest.fn(
        async (url: string, init?: { method?: string }) => {
          if (shouldFail && init?.method === 'POST' && url === failingUrl) {
            shouldFail = false;
            return {
              ok: false,
              status: 502,
              text: async () => JSON.stringify({ error: 'Server problem' }),
            };
          }
          return workingFetch(url, init);
        },
      );
      choosePhotoFromGallery('file:///cache/black.jpg');
      let tree!: ReactTestRenderer.ReactTestRenderer;
      const press = (testID: string) =>
        ReactTestRenderer.act(async () => {
          await tree.root.findByProps({ testID }).props.onPress();
        });

      try {
        await ReactTestRenderer.act(async () => {
          tree = ReactTestRenderer.create(
            <AuthProvider>
              <AddProductScreen
                navigation={mockNav.navigation}
                route={mockNav.route}
              />
            </AuthProvider>,
          );
        });
        await ReactTestRenderer.act(async () => {
          tree.root
            .findByProps({ testID: 'product-name-input' })
            .props.onChangeText('Test Shirt');
          tree.root
            .findByProps({ testID: 'product-selling-input' })
            .props.onChangeText('499');
        });
        await press('colours-chip-Black');
        await press('pick-photo-Black');

        expect(
          tree.root.findByProps({ testID: 'photo-preview-Black' }).props.source,
        ).toEqual({ uri: 'file:///cache/black.jpg' });
        expect(postedUrls()).toEqual([]);

        await press('save-product-button');
        expect(
          tree.root.findByProps({ testID: 'submit-error-banner' }),
        ).toBeTruthy();
        expect(mockNav.navigation.goBack).not.toHaveBeenCalled();

        await press('save-product-button');
        expect(mockNav.navigation.goBack).toHaveBeenCalledTimes(1);

        const image = `${API_BASE_URL}/products/images`;
        const product = `${API_BASE_URL}/products`;
        expect(postedUrls()).toEqual(
          failing === 'product'
            ? [image, product, product]
            : [image, image, product],
        );
      } finally {
        await ReactTestRenderer.act(async () => {
          tree?.unmount();
        });
      }
    },
  );

  test('displays server error banner when POST /products fails', async () => {
    (globalThis as { fetch?: unknown }).fetch = jest.fn(async () => ({
      ok: false,
      status: 422,
      text: async () => JSON.stringify({ detail: 'Barcode already exists' }),
    }));

    const mockNav = createMockNavigation();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <AddProductScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-name-input' })
          .props.onChangeText('Test Shirt');
        tree.root
          .findByProps({ testID: 'product-selling-input' })
          .props.onChangeText('499');
      });

      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'save-product-button' })
          .props.onPress();
      });

      const banner = tree.root.findByProps({ testID: 'submit-error-banner' });
      expect(banner).toBeTruthy();
      expect(mockNav.navigation.goBack).not.toHaveBeenCalled();
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});
