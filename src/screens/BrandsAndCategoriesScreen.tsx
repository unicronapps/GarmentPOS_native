import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppModal,
  FormField,
  Notice,
  RowCard,
  SearchField,
  SegmentedControl,
  SelectChip,
  StateView,
  useHeaderOffset,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import {
  createCatalogItem,
  deleteCatalogItem,
  fetchCatalogItems,
  updateCatalogItem,
} from '../services/catalogService';
import { colors, radius, spacing } from '../theme';
import { layout } from '../theme/layout';
import { CatalogItem, CatalogKind } from '../types/catalog';
import { haptics, notifyError, notifySuccess } from '../utils/feedback';

type Props = NativeStackScreenProps<RootStackParamList, 'BrandsAndCategories'>;

function getKindLabels(kind: CatalogKind): {
  singular: string;
  plural: string;
  placeholder: string;
} {
  if (kind === 'categories') {
    return {
      singular: 'Category',
      plural: 'Categories',
      placeholder: 'e.g. T-Shirts',
    };
  }
  return {
    singular: 'Brand',
    plural: 'Brands',
    placeholder: 'e.g. HouseBrand',
  };
}

/** Common garment names, so most categories need no typing. */
const SUGGESTED_CATEGORIES = [
  'Shirts',
  'T-Shirts',
  'Jeans',
  'Trousers',
  'Kurtas',
  'Sarees',
  'Dresses',
  'Leggings',
  'Jackets',
  'Innerwear',
  'Kids Wear',
];

function hasDuplicateName(
  items: CatalogItem[],
  candidateName: string,
  excludeId?: string,
): boolean {
  const normalized = candidateName.trim().toLowerCase();
  return items.some(
    item =>
      item.id !== excludeId && item.name.trim().toLowerCase() === normalized,
  );
}

export function BrandsAndCategoriesScreen({ route }: Props) {
  const headerOffset = useHeaderOffset();
  const { tenant, accessToken, isRestoring } = useAuth();
  const initialTab = route.params?.initialTab ?? 'categories';

  const [activeTab, setActiveTab] = useState<CatalogKind>(initialTab);
  const [categories, setCategories] = useState<CatalogItem[]>([]);
  const [brands, setBrands] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [searchText, setSearchText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadCatalog = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const [categoryList, brandList] = await Promise.all([
          fetchCatalogItems('categories', tenant?.storeId, accessToken),
          fetchCatalogItems('brands', tenant?.storeId, accessToken),
        ]);
        if (!mountedRef.current) {
          return;
        }
        setCategories(categoryList);
        setBrands(brandList);
      } catch (err) {
        if (!mountedRef.current) {
          return;
        }
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load brands and categories.',
        );
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [tenant?.storeId, accessToken],
  );

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadCatalog(false);
  }, [isRestoring, loadCatalog]);

  const activeItems = activeTab === 'categories' ? categories : brands;
  const setActiveItems = activeTab === 'categories' ? setCategories : setBrands;
  const labels = getKindLabels(activeTab);

  const filteredItems = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) {
      return activeItems;
    }
    return activeItems.filter(item => item.name.toLowerCase().includes(query));
  }, [activeItems, searchText]);

  const suggestions =
    activeTab === 'categories'
      ? SUGGESTED_CATEGORIES.filter(name => !hasDuplicateName(categories, name))
      : [];

  const switchTab = (nextTab: CatalogKind) => {
    if (nextTab === activeTab) {
      return;
    }
    setActiveTab(nextTab);
    setFormError(null);
    setActionError(null);
    setNewName('');
    setSearchText('');
  };

  const handleAdd = async () => {
    if (isAdding) {
      return;
    }
    const trimmed = newName.trim();
    if (!trimmed) {
      haptics.error();
      setFormError(`${labels.singular} name is required.`);
      return;
    }
    if (hasDuplicateName(activeItems, trimmed)) {
      haptics.error();
      setFormError(`${labels.singular} "${trimmed}" already exists.`);
      return;
    }

    setIsAdding(true);
    setFormError(null);
    setActionError(null);
    try {
      const created = await createCatalogItem(
        activeTab,
        trimmed,
        tenant?.storeId,
        accessToken,
      );
      if (!mountedRef.current) {
        return;
      }
      notifySuccess(`${labels.singular} added`, created.name);
      setActiveItems(prev => [...prev, created]);
      // A search left on could hide the item that was just added
      setSearchText('');
      setNewName('');
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      haptics.error();
      setFormError(
        err instanceof Error
          ? err.message
          : `Failed to create ${labels.singular.toLowerCase()}.`,
      );
    } finally {
      if (mountedRef.current) {
        setIsAdding(false);
      }
    }
  };

  const openAddSheet = () => {
    // Searching for something missing is usually the start of adding it
    setNewName(filteredItems.length === 0 ? searchText.trim() : '');
    setFormError(null);
    setIsAddOpen(true);
  };

  const openEditModal = (item: CatalogItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditError(null);
    setActionError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingItem || isSavingEdit) {
      return;
    }
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError(`${labels.singular} name is required.`);
      return;
    }
    if (hasDuplicateName(activeItems, trimmed, editingItem.id)) {
      setEditError(`${labels.singular} "${trimmed}" already exists.`);
      return;
    }

    setIsSavingEdit(true);
    setEditError(null);
    try {
      const updated = await updateCatalogItem(
        activeTab,
        editingItem.id,
        trimmed,
        accessToken,
      );
      if (!mountedRef.current) {
        return;
      }
      setActiveItems(prev =>
        prev.map(item => (item.id === editingItem.id ? updated : item)),
      );
      notifySuccess(`${labels.singular} updated`, updated.name);
      setEditingItem(null);
      setEditName('');
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      haptics.error();
      setEditError(
        err instanceof Error
          ? err.message
          : `Failed to update ${labels.singular.toLowerCase()}.`,
      );
    } finally {
      if (mountedRef.current) {
        setIsSavingEdit(false);
      }
    }
  };

  const performDelete = async (item: CatalogItem) => {
    setDeletingId(item.id);
    setActionError(null);
    try {
      await deleteCatalogItem(activeTab, item.id, accessToken);
      if (!mountedRef.current) {
        return;
      }
      notifySuccess(`${labels.singular} deleted`, item.name);
      setActiveItems(prev => prev.filter(entry => entry.id !== item.id));
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : `Failed to delete ${labels.singular.toLowerCase()}.`;
      setActionError(message);
      notifyError('Delete failed', message);
    } finally {
      if (mountedRef.current) {
        setDeletingId(null);
      }
    }
  };

  const confirmDelete = (item: CatalogItem) => {
    Alert.alert(
      `Delete ${labels.singular}`,
      `Are you sure you want to delete "${item.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            performDelete(item);
          },
        },
      ],
    );
  };

  const isEditUnchanged =
    !editingItem || editName.trim() === editingItem.name.trim();

  const isEditSaveDisabled =
    isSavingEdit || isEditUnchanged || !editName.trim();
  const itemIcon = activeTab === 'categories' ? 'shape-outline' : 'tag-outline';

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <KeyboardAvoidingView
        style={layout.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={headerOffset}
      >
        <View style={layout.header}>
          <SegmentedControl
            value={activeTab}
            onChange={switchTab}
            options={[
              {
                value: 'categories',
                label: `Categories (${categories.length})`,
                testID: 'catalog-tab-categories',
              },
              {
                value: 'brands',
                label: `Brands (${brands.length})`,
                testID: 'catalog-tab-brands',
              },
            ]}
          />

          <SearchField
            testID="catalog-search-input"
            value={searchText}
            onChangeText={setSearchText}
            placeholder={`Search ${labels.plural.toLowerCase()}`}
          />

          {actionError ? (
            <Notice tone="danger" testID="catalog-action-error">
              {actionError}
            </Notice>
          ) : null}
        </View>

        {loading ? (
          <StateView
            loading
            testID="catalog-loading"
            message={`Loading ${labels.plural.toLowerCase()}...`}
          />
        ) : loadError ? (
          <StateView
            testID="catalog-error"
            tone="danger"
            icon="cloud-alert-outline"
            message={loadError}
            actionTestID="catalog-retry-button"
            onRetry={() => {
              loadCatalog(false);
            }}
          />
        ) : (
          <FlatList
            data={filteredItems}
            keyExtractor={item => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={layout.listContent}
            refreshing={refreshing}
            onRefresh={() => {
              loadCatalog(true);
            }}
            ListEmptyComponent={
              <StateView
                testID="catalog-empty"
                icon={itemIcon}
                message={
                  searchText.trim()
                    ? `No matching ${labels.plural.toLowerCase()} found.`
                    : `No ${labels.plural.toLowerCase()} added yet.`
                }
              />
            }
            renderItem={({ item }) => {
              const isDeletingThis = deletingId === item.id;
              return (
                <RowCard
                  testID={`catalog-item-${item.id}`}
                  icon={itemIcon}
                  right={
                    <View style={styles.itemActions}>
                      <IconButton
                        testID={`catalog-edit-${item.id}`}
                        icon="pencil-outline"
                        size={20}
                        iconColor={colors.textSecondary}
                        style={styles.iconButton}
                        accessibilityLabel={`Edit ${item.name}`}
                        disabled={isDeletingThis}
                        onPress={() => openEditModal(item)}
                      />
                      <IconButton
                        testID={`catalog-delete-${item.id}`}
                        icon="trash-can-outline"
                        size={20}
                        iconColor={colors.textSecondary}
                        style={styles.iconButton}
                        accessibilityLabel={`Delete ${item.name}`}
                        loading={isDeletingThis}
                        disabled={isDeletingThis}
                        onPress={() => confirmDelete(item)}
                      />
                    </View>
                  }
                >
                  <Text
                    variant="titleSmall"
                    style={layout.bold}
                    testID={`catalog-item-name-${item.id}`}
                  >
                    {item.name}
                  </Text>
                </RowCard>
              );
            }}
          />
        )}

        <View style={styles.footer}>
          <Button
            testID="catalog-open-add"
            mode="contained"
            icon="plus"
            style={styles.addButton}
            contentStyle={styles.addButtonContent}
            disabled={loading || Boolean(loadError)}
            onPress={openAddSheet}
          >
            Add {labels.singular.toLowerCase()}
          </Button>
        </View>
      </KeyboardAvoidingView>

      <AppModal
        visible={isAddOpen}
        variant="sheet"
        title={`Add ${labels.singular.toLowerCase()}`}
        testID="catalog-add-sheet"
        closeTestID="catalog-add-close"
        scrollable
        onClose={() => {
          if (!isAdding) {
            setIsAddOpen(false);
          }
        }}
      >
        <FormField
          testID="catalog-add-input"
          label={`${labels.singular} name`}
          error={formError}
          errorTestID="catalog-form-error"
          value={newName}
          onChangeText={text => {
            setNewName(text);
            if (formError) {
              setFormError(null);
            }
          }}
          placeholder={labels.placeholder}
          autoCapitalize="words"
          autoFocus
          editable={!isAdding}
          onSubmitEditing={handleAdd}
          returnKeyType="done"
        />
        {suggestions.length > 0 ? (
          <View style={layout.wrap}>
            {suggestions.map(name => (
              <SelectChip
                key={name}
                testID={`catalog-suggestion-${name}`}
                selected={newName.trim() === name}
                disabled={isAdding}
                onPress={() => {
                  setNewName(name);
                  setFormError(null);
                }}
              >
                {name}
              </SelectChip>
            ))}
          </View>
        ) : null}
        <Button
          testID="catalog-add-button"
          mode="contained"
          style={styles.addButton}
          contentStyle={styles.addButtonContent}
          loading={isAdding}
          disabled={isAdding}
          onPress={handleAdd}
        >
          Save
        </Button>
        <Text variant="bodySmall" style={styles.hint}>
          This stays open so you can add several.
        </Text>
      </AppModal>

      <AppModal
        visible={Boolean(editingItem)}
        variant="sheet"
        onClose={() => {
          if (!isSavingEdit) {
            setEditingItem(null);
          }
        }}
        title={`Edit ${labels.singular}`}
        testID="catalog-edit-modal"
        footer={
          <>
            <Button
              testID="catalog-edit-cancel-button"
              disabled={isSavingEdit}
              onPress={() => setEditingItem(null)}
            >
              Cancel
            </Button>
            <Button
              testID="catalog-edit-save-button"
              mode="contained"
              loading={isSavingEdit}
              disabled={isEditSaveDisabled}
              onPress={() => {
                handleSaveEdit();
              }}
            >
              {isSavingEdit ? 'Saving...' : 'Save'}
            </Button>
          </>
        }
      >
        <FormField
          testID="catalog-edit-input"
          label={`${labels.singular} name`}
          error={editError}
          errorTestID="catalog-edit-error"
          value={editName}
          onChangeText={text => {
            setEditName(text);
            if (editError) {
              setEditError(null);
            }
          }}
          placeholder={labels.placeholder}
          editable={!isSavingEdit}
          autoFocus
        />
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  footer: { padding: spacing.lg, paddingTop: spacing.sm },
  addButton: { borderRadius: radius.md },
  addButtonContent: { minHeight: 50 },
  hint: { textAlign: 'center', color: colors.textMuted },
  itemActions: { flexDirection: 'row' },
  iconButton: { margin: 0 },
});
