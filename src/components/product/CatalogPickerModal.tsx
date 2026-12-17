import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CatalogItem, CatalogKind } from '../../types/catalog';

interface CatalogPickerModalProps {
  visible: boolean;
  kind: CatalogKind;
  items: CatalogItem[];
  selectedId: string | null;
  selectedName: string;
  loading?: boolean;
  error?: string | null;
  onSelect: (item: CatalogItem | null) => void;
  onRetry?: () => void;
  onClose: () => void;
}

export function CatalogPickerModal({
  visible,
  kind,
  items,
  selectedId,
  selectedName,
  loading = false,
  error = null,
  onSelect,
  onRetry,
  onClose,
}: CatalogPickerModalProps) {
  const [searchText, setSearchText] = useState('');

  const singular = kind === 'categories' ? 'Category' : 'Brand';
  const plural = kind === 'categories' ? 'Categories' : 'Brands';
  const continueWithoutLabel =
    kind === 'categories'
      ? 'Continue without category'
      : 'Continue without brand';

  useEffect(() => {
    if (!visible) {
      setSearchText('');
    }
  }, [visible]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter(item => item.name.toLowerCase().includes(q));
  }, [items, searchText]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay} testID="catalog-picker-modal">
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Select {singular}</Text>
            <Pressable
              testID="catalog-picker-close"
              style={styles.closeButton}
              onPress={onClose}
            >
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>

          <TextInput
            testID="catalog-picker-search"
            style={styles.searchInput}
            value={searchText}
            onChangeText={setSearchText}
            placeholder={`Search ${plural.toLowerCase()}...`}
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
          />

          {loading && items.length === 0 ? (
            <View style={styles.stateBox} testID="catalog-picker-loading">
              <ActivityIndicator size="small" color="#1D4ED8" />
              <Text style={styles.stateText}>
                Loading {plural.toLowerCase()}...
              </Text>
            </View>
          ) : error && items.length === 0 ? (
            <View style={styles.stateBox} testID="catalog-picker-error">
              <Text style={styles.errorText}>{error}</Text>
              {onRetry ? (
                <Pressable
                  testID="catalog-picker-retry"
                  style={styles.retryButton}
                  onPress={onRetry}
                >
                  <Text style={styles.retryText}>Retry</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <FlatList
              data={filteredItems}
              keyExtractor={item => item.id}
              style={styles.list}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View style={styles.stateBox} testID="catalog-picker-empty">
                  <Text style={styles.stateText}>
                    No {plural.toLowerCase()} found.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isSelected =
                  item.id === selectedId ||
                  (!selectedId &&
                    selectedName.trim().toLowerCase() ===
                      item.name.trim().toLowerCase());
                return (
                  <Pressable
                    testID={`catalog-picker-item-${item.id}`}
                    style={[
                      styles.optionRow,
                      isSelected && styles.optionRowSelected,
                    ]}
                    onPress={() => {
                      onSelect(item);
                      onClose();
                    }}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        isSelected && styles.optionTextSelected,
                      ]}
                    >
                      {item.name}
                    </Text>
                    {isSelected ? (
                      <Text style={styles.checkMark}>✓</Text>
                    ) : null}
                  </Pressable>
                );
              }}
            />
          )}

          <View style={styles.footerBox}>
            <Pressable
              testID="catalog-picker-continue-without"
              style={styles.continueWithoutButton}
              onPress={() => {
                onSelect(null);
                onClose();
              }}
            >
              <Text style={styles.continueWithoutText}>
                {continueWithoutLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    gap: 10,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  closeButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  closeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  list: {
    maxHeight: 240,
  },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
    backgroundColor: '#FFFFFF',
  },
  optionRowSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  optionText: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '500',
  },
  optionTextSelected: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
  checkMark: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  stateBox: {
    paddingVertical: 20,
    alignItems: 'center',
    gap: 8,
  },
  stateText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  retryButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  retryText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  footerBox: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
  },
  continueWithoutButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  continueWithoutText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  errorText: {
    fontSize: 12,
    color: '#B91C1C',
  },
});
