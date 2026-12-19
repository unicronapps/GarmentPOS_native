import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Divider, Text } from 'react-native-paper';
import { colors, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { BillCartItem } from '../../types/billing';
import { formatMoney } from '../../utils/format';
import { Section, StateView } from '../ui';
import { VariantLine } from './VariantLine';

export type CatalogVariant = Omit<BillCartItem, 'qty'>;
export type CatalogStatus = 'loading' | 'ready' | 'error';

const MAX_RESULTS = 20;

/** Every typed word must appear somewhere in the name, colour, size or barcode. */
export function searchCatalog(
  catalog: CatalogVariant[],
  query: string,
): CatalogVariant[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return [];
  }
  const matches: CatalogVariant[] = [];
  for (const variant of catalog) {
    const text =
      `${variant.productName} ${variant.colour} ${variant.size} ${variant.barcode}`.toLowerCase();
    if (words.every(word => text.includes(word))) {
      matches.push(variant);
      if (matches.length === MAX_RESULTS) {
        break;
      }
    }
  }
  return matches;
}

interface ProductSearchResultsProps {
  results: CatalogVariant[];
  status: CatalogStatus;
  onSelect: (variant: CatalogVariant) => void;
  onRefresh: () => void;
}

export function ProductSearchResults({
  results,
  status,
  onSelect,
  onRefresh,
}: ProductSearchResultsProps) {
  if (results.length === 0) {
    if (status === 'loading') {
      return <StateView loading message="Loading products..." />;
    }
    return (
      <StateView
        testID="bill-search-empty"
        icon={status === 'error' ? 'cloud-alert-outline' : 'magnify-close'}
        message={
          status === 'error'
            ? 'Products could not be loaded. You can still add by barcode.'
            : 'No product matches. Check the spelling or scan the tag.'
        }
      >
        <Button
          testID="bill-refresh-catalog-button"
          mode="contained-tonal"
          icon="refresh"
          onPress={onRefresh}
        >
          Refresh products
        </Button>
      </StateView>
    );
  }

  return (
    <Section style={styles.list}>
      {results.map((variant, index) => (
        <View key={variant.variantId}>
          {index > 0 ? <Divider /> : null}
          <Pressable
            testID={`bill-search-result-${variant.variantId}`}
            accessibilityRole="button"
            accessibilityLabel={`Add ${variant.productName}, ${variant.colour}, ${variant.size}`}
            android_ripple={{ color: colors.primaryContainer }}
            style={styles.row}
            onPress={() => onSelect(variant)}
          >
            <View style={styles.details}>
              <Text variant="titleSmall" numberOfLines={1} style={layout.bold}>
                {variant.productName}
              </Text>
              <VariantLine
                colour={variant.colour}
                size={variant.size}
                detail={
                  variant.stockQty > 0
                    ? `${variant.stockQty} left`
                    : 'Out of stock'
                }
              />
            </View>
            <Text variant="titleMedium" style={layout.amount}>
              {formatMoney(variant.unitPrice)}
            </Text>
          </Pressable>
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  list: { padding: 0, gap: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  details: { flex: 1, gap: 2 },
});
