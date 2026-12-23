import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AuthProvider } from '../src/context/AuthContext';
import { BrandsAndCategoriesScreen } from '../src/screens/BrandsAndCategoriesScreen';
import { RootStackParamList } from '../src/navigation/types';
import { saveAuthSession } from '../src/storage/authStorage';
import { API_BASE_URL } from '../src/config/api';
import { TEST_STORE_ID, TEST_STAFF } from '../jest/testIds';
import { CatalogItem } from '../src/types/catalog';

type ScreenProps = NativeStackScreenProps<
  RootStackParamList,
  'BrandsAndCategories'
>;

function createMockNavigation(initialTab?: 'categories' | 'brands'): {
  navigation: ScreenProps['navigation'];
  route: ScreenProps['route'];
} {
  return {
    navigation: {
      navigate: jest.fn(),
      goBack: jest.fn(),
      setOptions: jest.fn(),
      addListener: jest.fn(() => jest.fn()),
    } as unknown as ScreenProps['navigation'],
    route: {
      key: 'BrandsAndCategories-1',
      name: 'BrandsAndCategories',
      params: initialTab ? { initialTab } : undefined,
    } as ScreenProps['route'],
  };
}

describe('BrandsAndCategoriesScreen', () => {
  let categoriesStore: CatalogItem[];
  let brandsStore: CatalogItem[];

  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    await saveAuthSession({
      storeName: 'Urban Threads POS',
      storeId: TEST_STORE_ID,
      phoneNumber: '9876543210',
      accessToken: 'test-token',
      validPlan: 'PRO',
      validUpto: '2027-12-31',
      staff: TEST_STAFF,
    });

    categoriesStore = [
      { id: 'cat-1', store_id: TEST_STORE_ID, name: 'T-Shirts' },
      { id: 'cat-2', store_id: TEST_STORE_ID, name: 'Jeans' },
    ];
    brandsStore = [
      { id: 'brand-1', store_id: TEST_STORE_ID, name: 'HouseBrand' },
    ];

    (globalThis as unknown as { fetch: jest.Mock }).fetch = jest.fn(
      async (input: string | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';

        if (
          url ===
            `${API_BASE_URL}/categories?store_id=${encodeURIComponent(
              TEST_STORE_ID,
            )}` &&
          method === 'GET'
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => [...categoriesStore],
          };
        }

        if (
          url ===
            `${API_BASE_URL}/brands?store_id=${encodeURIComponent(
              TEST_STORE_ID,
            )}` &&
          method === 'GET'
        ) {
          return {
            ok: true,
            status: 200,
            json: async () => [...brandsStore],
          };
        }

        if (url === `${API_BASE_URL}/categories` && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as {
            store_id: string;
            name: string;
          };
          const created: CatalogItem = {
            id: `cat-${categoriesStore.length + 1}`,
            store_id: body.store_id,
            name: body.name,
          };
          categoriesStore.push(created);
          return {
            ok: true,
            status: 201,
            json: async () => created,
          };
        }

        if (url === `${API_BASE_URL}/brands` && method === 'POST') {
          const body = JSON.parse(String(init?.body)) as {
            store_id: string;
            name: string;
          };
          const created: CatalogItem = {
            id: `brand-${brandsStore.length + 1}`,
            store_id: body.store_id,
            name: body.name,
          };
          brandsStore.push(created);
          return {
            ok: true,
            status: 201,
            json: async () => created,
          };
        }

        if (url.startsWith(`${API_BASE_URL}/categories/`) && method === 'PUT') {
          const id = decodeURIComponent(url.split('/').pop() ?? '');
          const body = JSON.parse(String(init?.body)) as { name: string };
          const idx = categoriesStore.findIndex(item => item.id === id);
          if (idx >= 0) {
            categoriesStore[idx] = { ...categoriesStore[idx], name: body.name };
            return {
              ok: true,
              status: 200,
              json: async () => categoriesStore[idx],
            };
          }
        }

        if (url.startsWith(`${API_BASE_URL}/brands/`) && method === 'PUT') {
          const id = decodeURIComponent(url.split('/').pop() ?? '');
          const body = JSON.parse(String(init?.body)) as { name: string };
          const idx = brandsStore.findIndex(item => item.id === id);
          if (idx >= 0) {
            brandsStore[idx] = { ...brandsStore[idx], name: body.name };
            return {
              ok: true,
              status: 200,
              json: async () => brandsStore[idx],
            };
          }
        }

        if (
          url.startsWith(`${API_BASE_URL}/categories/`) &&
          method === 'DELETE'
        ) {
          const id = decodeURIComponent(url.split('/').pop() ?? '');
          categoriesStore = categoriesStore.filter(item => item.id !== id);
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true }),
          };
        }

        if (url.startsWith(`${API_BASE_URL}/brands/`) && method === 'DELETE') {
          const id = decodeURIComponent(url.split('/').pop() ?? '');
          if (id === 'brand-1') {
            return {
              ok: false,
              status: 409,
              text: async () =>
                JSON.stringify({
                  detail:
                    'Cannot delete brand while products still reference it.',
                }),
            };
          }
          brandsStore = brandsStore.filter(item => item.id !== id);
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true }),
          };
        }

        return {
          ok: false,
          status: 404,
          text: async () => JSON.stringify({ detail: 'Not found' }),
        };
      },
    );
  });

  test('loads lists with Retry recovery and supports add, validate, search, edit, and delete for categories', async () => {
    const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
    fetchMock.mockImplementationOnce(async () => ({
      ok: false,
      status: 500,
      text: async () => JSON.stringify({ detail: 'Database unavailable' }),
    }));

    jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const destructive = buttons?.find(btn => btn.style === 'destructive');
      destructive?.onPress?.();
    });

    const mockNav = createMockNavigation();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <BrandsAndCategoriesScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });

      expect(tree.root.findByProps({ testID: 'catalog-error' })).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'catalog-retry-button' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'catalog-item-name-cat-1' }).props
          .children,
      ).toBe('T-Shirts');

      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'catalog-open-add' }).props.onPress();
      });

      // Reject empty name
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'catalog-add-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'catalog-form-error' }),
      ).toBeTruthy();

      // Reject case-insensitive duplicate
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-add-input' })
          .props.onChangeText('t-shirts');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'catalog-add-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'catalog-form-error' }).props.children,
      ).toContain('already exists');

      // Existing names are not suggested; a tap fills in the others
      expect(
        tree.root.findAllByProps({ testID: 'catalog-suggestion-T-Shirts' }),
      ).toHaveLength(0);
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-suggestion-Sarees' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'catalog-add-input' }).props.value,
      ).toBe('Sarees');

      // Create trimmed category
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-add-input' })
          .props.onChangeText('  Kurtas  ');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'catalog-add-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'catalog-item-name-cat-3' }).props
          .children,
      ).toBe('Kurtas');

      const postCall = fetchMock.mock.calls.find(
        call =>
          String(call[0]) === `${API_BASE_URL}/categories` &&
          (call[1] as RequestInit | undefined)?.method === 'POST',
      );
      expect(postCall).toBeTruthy();
      expect(JSON.parse(String((postCall![1] as RequestInit).body))).toEqual({
        store_id: TEST_STORE_ID,
        name: 'Kurtas',
      });

      // Search filters items
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-search-input' })
          .props.onChangeText('kurt');
      });
      expect(
        tree.root.findAllByProps({ testID: 'catalog-item-cat-1' }),
      ).toHaveLength(0);
      expect(
        tree.root.findByProps({ testID: 'catalog-item-cat-3' }),
      ).toBeTruthy();

      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-search-input' })
          .props.onChangeText('');
      });

      // Edit cat-1
      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'catalog-edit-cat-1' }).props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-edit-input' })
          .props.onChangeText('T-Shirts Renamed');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'catalog-edit-save-button' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'catalog-item-name-cat-1' }).props
          .children,
      ).toBe('T-Shirts Renamed');

      const putCall = fetchMock.mock.calls.find(
        call =>
          String(call[0]) === `${API_BASE_URL}/categories/cat-1` &&
          (call[1] as RequestInit | undefined)?.method === 'PUT',
      );
      expect(putCall).toBeTruthy();
      expect(JSON.parse(String((putCall![1] as RequestInit).body))).toEqual({
        name: 'T-Shirts Renamed',
      });

      // Delete cat-2
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-delete-cat-2' })
          .props.onPress();
      });
      expect(
        tree.root.findAllByProps({ testID: 'catalog-item-cat-2' }),
      ).toHaveLength(0);
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });

  test('switches to Brands tab, creates/edits brand, and surfaces 409 Conflict delete errors', async () => {
    const fetchMock = (globalThis as unknown as { fetch: jest.Mock }).fetch;
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const destructive = buttons?.find(btn => btn.style === 'destructive');
      destructive?.onPress?.();
    });

    const mockNav = createMockNavigation();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    try {
      await ReactTestRenderer.act(async () => {
        tree = ReactTestRenderer.create(
          <AuthProvider>
            <BrandsAndCategoriesScreen
              navigation={mockNav.navigation}
              route={mockNav.route}
            />
          </AuthProvider>,
        );
      });

      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'catalog-tab-brands' }).props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'catalog-item-name-brand-1' }).props
          .children,
      ).toBe('HouseBrand');

      await ReactTestRenderer.act(async () => {
        tree.root.findByProps({ testID: 'catalog-open-add' }).props.onPress();
      });

      // Add brand
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-add-input' })
          .props.onChangeText('LinenClub');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'catalog-add-button' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'catalog-item-name-brand-2' }).props
          .children,
      ).toBe('LinenClub');

      const postBrandCall = fetchMock.mock.calls.find(
        call =>
          String(call[0]) === `${API_BASE_URL}/brands` &&
          (call[1] as RequestInit | undefined)?.method === 'POST',
      );
      expect(postBrandCall).toBeTruthy();
      expect(
        JSON.parse(String((postBrandCall![1] as RequestInit).body)),
      ).toEqual({
        store_id: TEST_STORE_ID,
        name: 'LinenClub',
      });

      // Edit brand-1
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-edit-brand-1' })
          .props.onPress();
      });
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-edit-input' })
          .props.onChangeText('HouseBrand Renamed');
      });
      await ReactTestRenderer.act(async () => {
        await tree.root
          .findByProps({ testID: 'catalog-edit-save-button' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'catalog-item-name-brand-1' }).props
          .children,
      ).toBe('HouseBrand Renamed');

      // Attempt to delete referenced brand-1 -> 409 Conflict keeps item and shows error
      await ReactTestRenderer.act(async () => {
        tree.root
          .findByProps({ testID: 'catalog-delete-brand-1' })
          .props.onPress();
      });

      expect(
        tree.root.findByProps({ testID: 'catalog-action-error' }),
      ).toBeTruthy();
      expect(
        tree.root.findByProps({ testID: 'catalog-item-brand-1' }),
      ).toBeTruthy();
    } finally {
      await ReactTestRenderer.act(async () => {
        tree?.unmount();
      });
    }
  });
});
