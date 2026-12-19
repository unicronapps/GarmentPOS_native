import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  IconButton,
  SegmentedButtons,
  Text,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppModal,
  FormField,
  Notice,
  RowCard,
  SearchField,
  Section,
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
import { colors } from '../theme';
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

function hasDuplicateName(
  items: CatalogItem[],
  candidateName: string,
  excludeId?: string,
): boolean {
  const normalized = candidateName.trim().toLowerCase();
  return items.some(
    item => item.id !== excludeId && item.name.trim().toLowerCase() === normalized,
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

  const switchTab = (nextTab: CatalogKind) => {
    if (nextTab === activeTab) {
      return;
    }
    haptics.tap();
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
  const itemIcon =
    activeTab === 'categories' ? 'shape-outline' : 'tag-outline';

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <KeyboardAvoidingView
        style={layout.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={headerOffset}
      >
        <View style={layout.header}>
          <SegmentedButtons
            value={activeTab}
            onValueChange={value => switchTab(value as CatalogKind)}
            buttons={[
              {
                value: 'categories',
                label: `Categories (${categories.length})`,
                icon: 'shape-outline',
                testID: 'catalog-tab-categories',
              },
              {
                value: 'brands',
                label: `Brands (${brands.length})`,
                icon: 'tag-outline',
                testID: 'catalog-tab-brands',
              },
            ]}
          />

          <Section>
            <View style={layout.rowTop}>
              <FormField
                testID="catalog-add-input"
                label={`New ${labels.singular.toLowerCase()} name`}
                style={layout.flex}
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
                editable={!isAdding}
                onSubmitEditing={() => {
                  handleAdd();
                }}
                returnKeyType="done"
              />
              <Button
                testID="catalog-add-button"
                mode="contained"
                icon="plus"
                style={styles.inlineButton}
                loading={isAdding}
                disabled={isAdding}
                onPress={() => {
                  handleAdd();
                }}
              >
                Add
              </Button>
            </View>
          </Section>

          <SearchField
            testID="catalog-search-input"
            value={searchText}
            onChangeText={setSearchText}
            placeholder={`Search ${labels.plural.toLowerCase()}...`}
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
                        iconColor={colors.primary}
                        style={styles.iconButton}
                        accessibilityLabel={`Edit ${item.name}`}
                        disabled={isDeletingThis}
                        onPress={() => openEditModal(item)}
                      />
                      <IconButton
                        testID={`catalog-delete-${item.id}`}
                        icon="trash-can-outline"
                        size={20}
                        iconColor={colors.danger}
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
                    testID={`catalog-item-name-${item.id}`}
                  >
                    {item.name}
                  </Text>
                </RowCard>
              );
            }}
          />
        )}
      </KeyboardAvoidingView>

      <AppModal
        visible={Boolean(editingItem)}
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
  inlineButton: { marginTop: 8 },
  itemActions: { flexDirection: 'row' },
  iconButton: { margin: 0 },
});
