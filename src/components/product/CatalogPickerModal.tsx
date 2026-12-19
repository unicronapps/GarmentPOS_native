import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Text } from 'react-native-paper';
import { layout } from '../../theme/layout';
import { CatalogItem, CatalogKind } from '../../types/catalog';
import { AppModal, Notice, OptionRow, SearchField } from '../ui';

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
    <AppModal
      visible={visible}
      onClose={onClose}
      title={`Select ${singular}`}
      testID="catalog-picker-modal"
      closeTestID="catalog-picker-close"
      dismissable
      footer={
        <Button
          testID="catalog-picker-continue-without"
          onPress={() => {
            onSelect(null);
            onClose();
          }}
        >
          {continueWithoutLabel}
        </Button>
      }
    >
      <SearchField
        testID="catalog-picker-search"
        value={searchText}
        onChangeText={setSearchText}
        placeholder={`Search ${plural.toLowerCase()}...`}
      />

      {loading && items.length === 0 ? (
        <View style={styles.stateBox} testID="catalog-picker-loading">
          <ActivityIndicator />
          <Text variant="bodyMedium" style={layout.muted}>
            Loading {plural.toLowerCase()}...
          </Text>
        </View>
      ) : error && items.length === 0 ? (
        <View style={styles.stateBox} testID="catalog-picker-error">
          <Notice tone="danger">{error}</Notice>
          {onRetry ? (
            <Button
              testID="catalog-picker-retry"
              mode="contained-tonal"
              icon="refresh"
              onPress={onRetry}
            >
              Retry
            </Button>
          ) : null}
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={item => item.id}
          style={styles.list}
          contentContainerStyle={layout.stack}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.stateBox} testID="catalog-picker-empty">
              <Text variant="bodyMedium" style={layout.muted}>
                No {plural.toLowerCase()} found.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <OptionRow
              testID={`catalog-picker-item-${item.id}`}
              title={item.name}
              selected={
                item.id === selectedId ||
                (!selectedId &&
                  selectedName.trim().toLowerCase() ===
                    item.name.trim().toLowerCase())
              }
              onPress={() => {
                onSelect(item);
                onClose();
              }}
            />
          )}
        />
      )}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  stateBox: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  list: { maxHeight: 340 },
});
