import React from 'react';
import { Alert } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { launchImageLibrary } from 'react-native-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider } from '../src/context/AuthContext';
import { ProductDetailsScreen } from '../src/screens/ProductDetailsScreen';
import { EditProductScreen } from '../src/screens/EditProductScreen';
import { saveAuthSession } from '../src/storage/authStorage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF_ID, TEST_STAFF } from '../jest/testIds';
import * as productService from '../src/services/productService';
import * as labelPrinterService from '../src/services/labelPrinterService';
import { computeProductUpdateDiff } from '../src/utils/productDiff';
import { getVariantCellKey } from '../src/utils/variantGrid';
import {
  CreateProductApiResponse,
  UpdateProductApiRequest,
  VariantCellState,
} from '../src/types/product';

const TEST_PRODUCT_ID = 'bda29074-035c-4e60-8197-313f94aaae4a';

function buildServerProductFixture(): CreateProductApiResponse {
  return {
    id: TEST_PRODUCT_ID,
    store_id: TEST_STORE_ID,
    name: 'Classic Linen Mandarin Shirt',
    category: 'Shirts',
    brand: 'LinenCraft',
    category_id: 'cat-shirts',
    brand_id: 'brand-linen',
    hsn_code: '6205',
    gst_rate: '5.00',
    is_active: true,
    created_at: '2026-12-13T07:41:49.654Z',
    images: [
      {
        id: 'img-navy',
        store_id: TEST_STORE_ID,
        product_id: TEST_PRODUCT_ID,
        colour: 'Navy',
        url: 'https://example.com/navy.jpg',
      },
      {
        id: 'img-white',
        store_id: TEST_STORE_ID,
        product_id: TEST_PRODUCT_ID,
        colour: 'White',
        url: 'https://example.com/white.jpg',
      },
    ],
    variants: [
      {
        id: 'var-navy-s',
        store_id: TEST_STORE_ID,
        product_id: TEST_PRODUCT_ID,
        colour: 'Navy',
        size: 'S',
        barcode: '232100001001',
        mrp: '1499.00',
        selling_price: '1299.00',
        stock_qty: 2,
        low_stock_level: 3,
        is_active: true,
      },
      {
        id: 'var-navy-m',
        store_id: TEST_STORE_ID,
        product_id: TEST_PRODUCT_ID,
        colour: 'Navy',
        size: 'M',
        barcode: '232100001002',
        mrp: '1499.00',
        selling_price: '1299.00',
        stock_qty: 10,
        low_stock_level: 3,
        is_active: true,
      },
      {
        id: 'var-white-s',
        store_id: TEST_STORE_ID,
        product_id: TEST_PRODUCT_ID,
        colour: 'White',
        size: 'S',
        barcode: '232100001005',
        mrp: '1499.00',
        selling_price: '1299.00',
        stock_qty: 0,
        low_stock_level: 3,
        is_active: true,
      },
      {
        id: 'var-white-xl',
        store_id: TEST_STORE_ID,
        product_id: TEST_PRODUCT_ID,
        colour: 'White',
        size: 'XL',
        barcode: '232100001008',
        mrp: '1499.00',
        selling_price: '1299.00',
        stock_qty: 4,
        low_stock_level: 3,
        is_active: false,
      },
      {
        id: 'var-olive-s',
        store_id: TEST_STORE_ID,
        product_id: TEST_PRODUCT_ID,
        colour: 'Olive',
        size: 'S',
        barcode: '232100001009',
        mrp: '1499.00',
        selling_price: '1299.00',
        stock_qty: 6,
        low_stock_level: 3,
        is_active: true,
      },
      // Olive / XL intentionally omitted so non-existent cell shows "–"
    ],
  };
}

function createMockNavigation<T extends 'ProductDetails' | 'EditProduct'>(
  routeName: T,
  productId: string,
) {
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
      navigate: jest.fn(),
      dispatch: jest.fn(),
    } as unknown as React.ComponentProps<
      T extends 'ProductDetails'
        ? typeof ProductDetailsScreen
        : typeof EditProductScreen
    >['navigation'],
    route: {
      key: `${routeName}-test`,
      name: routeName,
      params: { productId },
    } as unknown as React.ComponentProps<
      T extends 'ProductDetails'
        ? typeof ProductDetailsScreen
        : typeof EditProductScreen
    >['route'],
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

describe('ProductDetailsScreen, EditProductScreen, and change detection (real API)', () => {
  let serverProduct: CreateProductApiResponse;

  beforeEach(async () => {
    await AsyncStorage.clear();
    productService.clearProductRequestCache();
    serverProduct = buildServerProductFixture();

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
              { id: 'cat-shirts', store_id: TEST_STORE_ID, name: 'Shirts' },
              { id: 'cat-kurtas', store_id: TEST_STORE_ID, name: 'Kurtas' },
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
                id: 'brand-linen',
                store_id: TEST_STORE_ID,
                name: 'LinenCraft',
              },
              {
                id: 'brand-house',
                store_id: TEST_STORE_ID,
                name: 'HouseBrand',
              },
            ],
          };
        }
        if (
          method === 'GET' &&
          url === `${API_BASE_URL}/products/${TEST_PRODUCT_ID}`
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => serverProduct,
          };
        }
        if (method === 'GET' && url.startsWith(`${API_BASE_URL}/products/`)) {
          return {
            ok: false,
            status: 404,
            text: async () => JSON.stringify({ detail: 'Not found' }),
          };
        }
        if (
          method === 'PUT' &&
          url === `${API_BASE_URL}/products/${TEST_PRODUCT_ID}`
        ) {
          const body = JSON.parse(
            init?.body ?? '{}',
          ) as UpdateProductApiRequest;
          serverProduct = {
            ...serverProduct,
            name: body.name,
            category: body.category,
            brand: body.brand,
            category_id: body.category_id ?? null,
            brand_id: body.brand_id ?? null,
            hsn_code: body.hsn_code,
            gst_rate: body.gst_rate,
            variants: body.variants.map((v, idx) => ({
              id: v.id ?? `new-var-${idx}`,
              store_id: body.store_id,
              product_id: TEST_PRODUCT_ID,
              size: v.size,
              colour: v.colour,
              barcode: v.barcode,
              mrp: v.mrp ?? null,
              selling_price: v.selling_price,
              low_stock_level: v.low_stock_level,
              stock_qty: 0,
              is_active: v.is_active ?? true,
            })),
            images: body.images.map((img, idx) => ({
              id: img.id ?? `new-img-${idx}`,
              store_id: body.store_id,
              product_id: TEST_PRODUCT_ID,
              colour: img.colour,
              url: img.url,
            })),
          };
          return {
            ok: true,
            status: 200,
            json: async () => serverProduct,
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

  test('computeProductUpdateDiff detects unchanged state, field diffs, adding, deactivating, and reactivating variants', () => {
    const detail = productService.mapApiProductToDetail(serverProduct);

    const baseCells: Record<string, VariantCellState> = {};
    for (const v of detail.variants) {
      baseCells[getVariantCellKey(v.colour, v.size)] = {
        variantId: v.id,
        stockMovementId: 'mov-unused',
        barcode: v.barcode,
        quantityText: String(v.stock_qty),
        disabled: !v.is_active,
        mrpOverride:
          v.mrp !== detail.product.mrp && v.mrp !== null ? String(v.mrp) : '',
        sellingPriceOverride:
          v.selling_price !== detail.product.selling_price
            ? String(v.selling_price)
            : '',
        isExisting: true,
        existingStockQty: v.stock_qty,
      };
    }

    const basePhotos: Record<string, string> = {};
    for (const img of detail.product_images) {
      basePhotos[img.colour.toLowerCase()] = img.image_uri;
    }

    const baseInput = {
      name: detail.product.name,
      category: detail.product.category ?? '',
      brand: detail.product.brand ?? '',
      hsnCode: detail.product.hsn_code ?? '',
      gstRate: String(detail.product.gst_rate ?? ''),
      mrp: String(detail.product.mrp ?? ''),
      sellingPrice: String(detail.product.selling_price),
      lowStockLevel: String(detail.product.low_stock_level),
      effectiveColours: ['Navy', 'White', 'Olive'],
      effectiveSizes: ['S', 'M', 'XL'],
      photosByColour: basePhotos,
      cells: baseCells,
      getOrCreateImageId: (c: string) => `img-${c}`,
      staffId: TEST_STAFF_ID,
    };

    const unchanged = computeProductUpdateDiff(detail, baseInput);
    expect(unchanged.hasChanges).toBe(false);
    expect(unchanged.payload.product_changes).toBeUndefined();
    expect(unchanged.payload.variant_updates).toBeUndefined();
    expect(unchanged.payload.new_variants).toBeUndefined();

    const modifiedCells: Record<string, VariantCellState> = {
      ...baseCells,
      [getVariantCellKey('Navy', 'S')]: {
        ...baseCells[getVariantCellKey('Navy', 'S')],
        disabled: true,
      },
      [getVariantCellKey('White', 'XL')]: {
        ...baseCells[getVariantCellKey('White', 'XL')],
        disabled: false,
      },
      [getVariantCellKey('Navy', 'XXL')]: {
        variantId: 'var-new-navy-xxl',
        stockMovementId: 'mov-new-navy-xxl',
        barcode: '232100009999',
        quantityText: '4',
        disabled: false,
        mrpOverride: '',
        sellingPriceOverride: '',
        isExisting: false,
      },
    };

    const modified = computeProductUpdateDiff(detail, {
      ...baseInput,
      name: 'Classic Linen Shirt V2',
      effectiveColours: ['Navy', 'White', 'Olive'],
      effectiveSizes: ['S', 'M', 'XL', 'XXL'],
      cells: modifiedCells,
    });

    expect(modified.hasChanges).toBe(true);
    expect(modified.payload.product_changes).toEqual({
      name: 'Classic Linen Shirt V2',
    });
    expect(modified.payload.variant_updates).toEqual([
      { id: 'var-navy-s', is_active: false },
      { id: 'var-white-xl', is_active: true },
    ]);
    expect(modified.payload.new_variants).toHaveLength(1);
    expect(modified.payload.stock_movements).toHaveLength(1);
    expect(modified.apiPayload.name).toBe('Classic Linen Shirt V2');
    expect(modified.apiPayload.variants.some(v => v.id === 'var-navy-s')).toBe(
      true,
    );
    expect(
      modified.apiPayload.variants.find(
        v => v.size === 'XXL' && v.colour === 'Navy',
      )?.id,
    ).toBeUndefined();
  });

  test('ProductDetailsScreen handles error + Retry, MRP display, stock badges, missing cell, and printLabel', async () => {
    const printSpy = jest.spyOn(labelPrinterService, 'printLabels');
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
    fetchMock.mockImplementationOnce(async () => ({
      ok: false,
      status: 500,
      text: async () => JSON.stringify({ detail: 'Server error' }),
    }));

    const mockNav = createMockNavigation('ProductDetails', TEST_PRODUCT_ID);
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <ProductDetailsScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });

      expect(tree.root.findByProps({ testID: 'product-error' })).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'product-retry-button' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'detail-product-name' }).props.children,
      ).toBe('Classic Linen Mandarin Shirt');

      expect(
        tree.root.findByProps({ testID: 'detail-mrp' }).props.children,
      ).toBe('₹1,499');

      expect(
        tree.root.findByProps({ testID: 'detail-cell-missing-Olive-XL' }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'detail-cell-status-Navy-S' }).props
          .children,
      ).toBe('⚠ Low');
      expect(
        tree.root.findByProps({ testID: 'detail-cell-status-White-S' }).props
          .children,
      ).toBe('✕ Out');
      expect(
        tree.root.findByProps({ testID: 'detail-cell-status-White-XL' }).props
          .children,
      ).toBe('Inactive');

      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'detail-cell-Navy-M' }).props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'modal-variant-barcode' }).props
          .children,
      ).toBe('232100001002');
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'print-variant-label-button' })
          .props.onPress();
      });
      expect(printSpy).toHaveBeenCalledTimes(1);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('ProductDetailsScreen renders not-found state on 404', async () => {
    const notFoundNav = createMockNavigation(
      'ProductDetails',
      'does-not-exist',
    );
    let notFoundTree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        notFoundTree = ReactTestRenderer.create(
          <AuthProvider>
            <ProductDetailsScreen
              navigation={notFoundNav.navigation}
              route={notFoundNav.route}
            />
          </AuthProvider>,
        );
      });
      expect(
        notFoundTree.root.findByProps({ testID: 'product-not-found' }),
      ).toBeTruthy();
    } finally {
      await ReactTestRenderer.act(async () => {
        notFoundTree?.unmount();
      });
    }
  }, 15000);

  test('ProductDetailsScreen ignores stale fetch responses after productId changes', async () => {
    let resolveFirst!: (val: {
      ok: boolean;
      status: number;
      json: () => Promise<CreateProductApiResponse>;
    }) => void;
    let resolveSecond!: (val: {
      ok: boolean;
      status: number;
      json: () => Promise<CreateProductApiResponse>;
    }) => void;

    const firstData = buildServerProductFixture();
    const secondData = {
      ...firstData,
      id: 'prod-second',
      name: 'Second Product',
    };

    (globalThis as { fetch?: unknown }).fetch = jest
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            resolveSecond = resolve;
          }),
      );

    const nav1 = createMockNavigation('ProductDetails', 'prod-first');
    const nav2 = createMockNavigation('ProductDetails', 'prod-second');

    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <ProductDetailsScreen
              navigation={nav1.navigation}
              route={nav1.route}
            />
          </AuthProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        tree.update(
          <AuthProvider>
            <ProductDetailsScreen
              navigation={nav2.navigation}
              route={nav2.route}
            />
          </AuthProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        resolveSecond({
          ok: true,
          status: 200,
          json: async () => secondData,
        });
      });
      await ReactTestRenderer.act(async () => {
        resolveFirst({
          ok: true,
          status: 200,
          json: async () => firstData,
        });
      });

      expect(
        tree.root.findByProps({ testID: 'detail-product-name' }).props.children,
      ).toBe('Second Product');
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('EditProductScreen disables Save when unchanged, allows deactivating/reactivating/adding variants, warns on unsaved changes, and sends PUT /products/:id', async () => {
    const updateSpy = jest.spyOn(productService, 'updateProduct');
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    const mockNav = createMockNavigation('EditProduct', TEST_PRODUCT_ID);
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <EditProductScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'edit-save-button' }).props.disabled,
      ).toBe(true);

      expect(
        tree.root.findByProps({ testID: 'readonly-stock-Navy-S' }),
      ).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'more-Navy-S' }).props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'cell-disable-switch' })
          .props.onValueChange(true);
      });
      expect(
        tree.root.findByProps({ testID: 'cell-deactivate-stock-warning' }),
      ).toBeTruthy();
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'cell-modal-save' }).props.onPress();
      });

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'reactivate-White-XL' })
          .props.onPress();
      });

      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'sizes-chip-XXL' }).props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'qty-Navy-XXL' })
          .props.onChangeText('3');
      });

      // Change linked category and brand via catalog pickers
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-category-selector' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-picker-item-cat-kurtas' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'product-brand-selector' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-picker-item-brand-house' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'edit-save-button' }).props.disabled,
      ).toBe(false);
      const beforeRemoveEvent = mockNav.emitBeforeRemove();
      expect(beforeRemoveEvent.preventDefault).toHaveBeenCalled();

      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'edit-save-button' })
          .props.onPress();
      });

      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(mockNav.navigation.goBack).toHaveBeenCalledTimes(1);

      const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
      const putCall = fetchMock.mock.calls.find(
        call => call[1]?.method === 'PUT',
      );
      expect(putCall).toBeTruthy();
      expect(putCall?.[0]).toBe(`${API_BASE_URL}/products/${TEST_PRODUCT_ID}`);
      const putBody = JSON.parse(putCall?.[1].body) as UpdateProductApiRequest;
      expect(putBody.store_id).toBe(TEST_STORE_ID);
      expect(putBody.staff_id).toBe(TEST_STAFF_ID);
      expect(putBody.category).toBe('Kurtas');
      expect(putBody.category_id).toBe('cat-kurtas');
      expect(putBody.brand).toBe('HouseBrand');
      expect(putBody.brand_id).toBe('brand-house');
      const existingPutVariant = putBody.variants.find(
        v => v.id === 'var-navy-s',
      );
      expect(existingPutVariant?.is_active).toBe(false);
      expect(existingPutVariant?.opening_qty).toBeUndefined();
      expect(
        putBody.variants.find(v => v.id === 'var-white-xl')?.is_active,
      ).toBe(true);
      expect(
        putBody.variants.some(
          v =>
            v.colour === 'Navy' &&
            v.size === 'XXL' &&
            v.opening_qty === 3 &&
            !v.id,
        ),
      ).toBe(true);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  }, 15000);

  test('EditProductScreen uploads only the changed photo and keeps the others', async () => {
    const newUrl = 'https://images.example.com/navy-new.webp';
    const workingFetch = globalThis.fetch as unknown as jest.Mock;
    const fetchMock = jest.fn(async (url: string, init?: { method?: string }) =>
      url === `${API_BASE_URL}/products/images`
        ? { ok: true, status: 201, json: async () => ({ url: newUrl }) }
        : workingFetch(url, init),
    );
    (globalThis as { fetch?: unknown }).fetch = fetchMock;
    jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_title, _message, buttons) => {
        buttons?.find(button => button.text === 'Gallery')?.onPress?.();
      });
    jest
      .mocked(launchImageLibrary)
      .mockResolvedValue({ assets: [{ uri: 'file:///cache/navy.jpg' }] });

    const mockNav = createMockNavigation('EditProduct', TEST_PRODUCT_ID);
    let tree!: ReactTestRenderer.ReactTestRenderer;
    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <EditProductScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });
      for (const testID of ['pick-photo-Navy', 'edit-save-button']) {
        await ReactTestRenderer.act(async () => {
          await tree.root.findByProps({ testID }).props.onPress();
        });
      }

      const calls = fetchMock.mock.calls as Array<
        [string, { method?: string; body?: string }?]
      >;
      expect(calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(
        1,
      );
      const putCall = calls.find(([, init]) => init?.method === 'PUT');
      const body = JSON.parse(
        putCall?.[1]?.body ?? '{}',
      ) as UpdateProductApiRequest;
      expect(body.images).toEqual([
        { id: 'img-navy', colour: 'Navy', url: newUrl },
        {
          id: 'img-white',
          colour: 'White',
          url: 'https://example.com/white.jpg',
        },
      ]);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});
