import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import {
  createCatalogItem,
  deleteCatalogItem,
  fetchCatalogItems,
  updateCatalogItem,
} from '../services/catalogService';
import { CatalogItem, CatalogKind } from '../types/catalog';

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
      setFormError(`${labels.singular} name is required.`);
      return;
    }
    if (hasDuplicateName(activeItems, trimmed)) {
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
      setActiveItems(prev => [...prev, created]);
      setNewName('');
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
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
      setEditingItem(null);
      setEditName('');
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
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
      setActiveItems(prev => prev.filter(entry => entry.id !== item.id));
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      setActionError(
        err instanceof Error
          ? err.message
          : `Failed to delete ${labels.singular.toLowerCase()}.`,
      );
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.container}>
          <View style={styles.tabRow}>
            <Pressable
              testID="catalog-tab-categories"
              style={[
                styles.tabButton,
                activeTab === 'categories' && styles.tabButtonActive,
              ]}
              onPress={() => switchTab('categories')}
            >
              <Text
                style={[
                  styles.tabButtonText,
                  activeTab === 'categories' && styles.tabButtonTextActive,
                ]}
              >
                Categories ({categories.length})
              </Text>
            </Pressable>

            <Pressable
              testID="catalog-tab-brands"
              style={[
                styles.tabButton,
                activeTab === 'brands' && styles.tabButtonActive,
              ]}
              onPress={() => switchTab('brands')}
            >
              <Text
                style={[
                  styles.tabButtonText,
                  activeTab === 'brands' && styles.tabButtonTextActive,
                ]}
              >
                Brands ({brands.length})
              </Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Add {labels.singular}</Text>
            <View style={styles.addRow}>
              <TextInput
                testID="catalog-add-input"
                style={[styles.input, styles.flex, formError ? styles.inputError : null]}
                value={newName}
                onChangeText={text => {
                  setNewName(text);
                  if (formError) {
                    setFormError(null);
                  }
                }}
                placeholder={labels.placeholder}
                placeholderTextColor="#94A3B8"
                editable={!isAdding}
                onSubmitEditing={() => {
                  handleAdd();
                }}
                returnKeyType="done"
              />
              <Pressable
                testID="catalog-add-button"
                disabled={isAdding}
                style={({ pressed }) => [
                  styles.addButton,
                  isAdding && styles.buttonDisabled,
                  pressed && !isAdding && styles.buttonPressed,
                ]}
                onPress={() => {
                  handleAdd();
                }}
              >
                <Text style={styles.addButtonText}>
                  {isAdding ? 'Adding...' : '+ Add'}
                </Text>
              </Pressable>
            </View>
            {formError ? (
              <Text testID="catalog-form-error" style={styles.errorText}>
                {formError}
              </Text>
            ) : null}

            <TextInput
              testID="catalog-search-input"
              style={styles.searchInput}
              value={searchText}
              onChangeText={setSearchText}
              placeholder={`Search ${labels.plural.toLowerCase()}...`}
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
            />
          </View>

          {actionError ? (
            <View style={styles.actionErrorBanner} testID="catalog-action-error">
              <Text style={styles.errorText}>{actionError}</Text>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.centeredBox} testID="catalog-loading">
              <ActivityIndicator size="large" color="#1D4ED8" />
              <Text style={styles.mutedText}>
                Loading {labels.plural.toLowerCase()}...
              </Text>
            </View>
          ) : loadError ? (
            <View style={styles.centeredBox} testID="catalog-error">
              <Text style={styles.errorText}>{loadError}</Text>
              <Pressable
                testID="catalog-retry-button"
                style={styles.retryButton}
                onPress={() => {
                  loadCatalog(false);
                }}
              >
                <Text style={styles.retryButtonText}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <FlatList
              data={filteredItems}
              keyExtractor={item => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              refreshing={refreshing}
              onRefresh={() => {
                loadCatalog(true);
              }}
              ListEmptyComponent={
                <View style={styles.centeredBox} testID="catalog-empty">
                  <Text style={styles.mutedText}>
                    {searchText.trim()
                      ? `No matching ${labels.plural.toLowerCase()} found.`
                      : `No ${labels.plural.toLowerCase()} added yet.`}
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isDeletingThis = deletingId === item.id;
                return (
                  <View
                    style={styles.itemRow}
                    testID={`catalog-item-${item.id}`}
                  >
                    <View style={styles.itemInfo}>
                      <Text
                        style={styles.itemName}
                        testID={`catalog-item-name-${item.id}`}
                      >
                        {item.name}
                      </Text>
                    </View>
                    <View style={styles.itemActions}>
                      <Pressable
                        testID={`catalog-edit-${item.id}`}
                        disabled={isDeletingThis}
                        style={({ pressed }) => [
                          styles.editButton,
                          pressed && styles.buttonPressed,
                        ]}
                        onPress={() => openEditModal(item)}
                      >
                        <Text style={styles.editButtonText}>Edit</Text>
                      </Pressable>
                      <Pressable
                        testID={`catalog-delete-${item.id}`}
                        disabled={isDeletingThis}
                        style={({ pressed }) => [
                          styles.deleteButton,
                          isDeletingThis && styles.buttonDisabled,
                          pressed && !isDeletingThis && styles.buttonPressed,
                        ]}
                        onPress={() => confirmDelete(item)}
                      >
                        <Text style={styles.deleteButtonText}>
                          {isDeletingThis ? '...' : 'Delete'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={Boolean(editingItem)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isSavingEdit) {
            setEditingItem(null);
          }
        }}
      >
        <View style={styles.modalOverlay} testID="catalog-edit-modal">
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit {labels.singular}</Text>
            <TextInput
              testID="catalog-edit-input"
              style={[styles.input, editError ? styles.inputError : null]}
              value={editName}
              onChangeText={text => {
                setEditName(text);
                if (editError) {
                  setEditError(null);
                }
              }}
              placeholder={labels.placeholder}
              placeholderTextColor="#94A3B8"
              editable={!isSavingEdit}
              autoFocus
            />
            {editError ? (
              <Text testID="catalog-edit-error" style={styles.errorText}>
                {editError}
              </Text>
            ) : null}

            <View style={styles.modalActions}>
              <Pressable
                testID="catalog-edit-cancel-button"
                disabled={isSavingEdit}
                style={styles.modalCancelButton}
                onPress={() => setEditingItem(null)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                testID="catalog-edit-save-button"
                disabled={isSavingEdit || isEditUnchanged || !editName.trim()}
                style={[
                  styles.modalSaveButton,
                  (isSavingEdit || isEditUnchanged || !editName.trim()) &&
                    styles.buttonDisabled,
                ]}
                onPress={() => {
                  handleSaveEdit();
                }}
              >
                <Text style={styles.modalSaveText}>
                  {isSavingEdit ? 'Saving...' : 'Save'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    padding: 16,
    gap: 12,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: '#FFFFFF',
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  tabButtonTextActive: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  searchInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  addButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  actionErrorBanner: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: 13,
    color: '#B91C1C',
    fontWeight: '500',
  },
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
  },
  mutedText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '600',
  },
  listContent: {
    gap: 8,
    paddingBottom: 20,
    flexGrow: 1,
  },
  itemRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  editButtonText: {
    color: '#1D4ED8',
    fontSize: 13,
    fontWeight: '600',
  },
  deleteButton: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  deleteButtonText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalCancelButton: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalCancelText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  modalSaveButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  modalSaveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
