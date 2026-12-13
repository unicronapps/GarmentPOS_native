import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useProduct } from '../hooks/useProduct';
import { useStockMovements } from '../hooks/useStockMovements';
import { ProductVariantDetail, StockMovementItem } from '../types/product';

type Props = NativeStackScreenProps<RootStackParamList, 'StockMovements'>;

function formatReason(reason: string): string {
  if (!reason) {
    return 'Movement';
  }
  return reason.charAt(0).toUpperCase() + reason.slice(1).toLowerCase();
}

function formatTimestamp(iso: string): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
}

export function StockMovementsScreen({ route }: Props) {
  const { productId, productName, variantId: initialVariantId } = route.params;

  const [selectedVariantId, setSelectedVariantId] = useState<
    string | undefined
  >(initialVariantId);

  const { product } = useProduct(productId);
  const { movements, loading, error, refetch } = useStockMovements({
    productId,
    variantId: selectedVariantId,
  });

  const variantsById = useMemo(() => {
    const map = new Map<string, ProductVariantDetail>();
    for (const variant of product?.variants ?? []) {
      map.set(variant.id, variant);
    }
    return map;
  }, [product]);

  const activeVariant = selectedVariantId
    ? variantsById.get(selectedVariantId)
    : undefined;

  const { totalIn, totalOut } = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const item of movements) {
      if (item.qty > 0) {
        added += item.qty;
      } else if (item.qty < 0) {
        removed += Math.abs(item.qty);
      }
    }
    return { totalIn: added, totalOut: removed };
  }, [movements]);

  const displayProductName = product?.product.name ?? productName ?? 'Product';

  const renderMovementItem = ({ item }: { item: StockMovementItem }) => {
    const variant = variantsById.get(item.variant_id);
    const colour = item.colour ?? variant?.colour;
    const size = item.size ?? variant?.size;
    const barcode = item.barcode ?? variant?.barcode;
    const variantLabel =
      colour && size ? `${colour} / ${size}` : `Variant ${item.variant_id.slice(0, 8)}`;
    const isPositive = item.qty > 0;
    const formattedQty = isPositive ? `+${item.qty}` : String(item.qty);

    return (
      <View style={styles.movementCard} testID={`movement-item-${item.id}`}>
        <View style={styles.movementTopRow}>
          <View style={styles.reasonAndVariant}>
            <View
              style={[
                styles.reasonBadge,
                isPositive ? styles.reasonBadgeIn : styles.reasonBadgeOut,
              ]}
            >
              <Text
                style={[
                  styles.reasonText,
                  isPositive ? styles.reasonTextIn : styles.reasonTextOut,
                ]}
              >
                {formatReason(item.reason)}
              </Text>
            </View>
            <Text style={styles.variantTitle}>{variantLabel}</Text>
          </View>
          <Text
            testID={`movement-qty-${item.id}`}
            style={[
              styles.qtyText,
              isPositive ? styles.qtyPositive : styles.qtyNegative,
            ]}
          >
            {formattedQty}
          </Text>
        </View>

        <View style={styles.movementMetaRow}>
          <Text style={styles.metaText}>
            {barcode ? `Barcode: ${barcode}` : ''}
          </Text>
          <Text style={styles.metaText}>
            {formatTimestamp(item.created_at)}
          </Text>
        </View>

        {item.sale_id || item.return_id ? (
          <Text style={styles.refText}>
            {item.sale_id ? `Sale: ${item.sale_id}` : ''}
            {item.sale_id && item.return_id ? ' • ' : ''}
            {item.return_id ? `Return: ${item.return_id}` : ''}
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        <View style={styles.headerCard}>
          <Text style={styles.productTitle} testID="movements-product-name">
            {displayProductName}
          </Text>
          <Text style={styles.filterSubtitle} testID="movements-scope-label">
            {activeVariant
              ? `Showing variant: ${activeVariant.colour} / ${activeVariant.size} (${activeVariant.stock_qty} in stock)`
              : selectedVariantId
                ? 'Showing selected variant history'
                : 'Showing all variants of this product'}
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.chipsRow}>
              <Pressable
                testID="movements-filter-all"
                onPress={() => setSelectedVariantId(undefined)}
                style={[
                  styles.chip,
                  !selectedVariantId && styles.chipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    !selectedVariantId && styles.chipTextSelected,
                  ]}
                >
                  All Variants
                </Text>
              </Pressable>

              {(product?.variants ?? []).map(variant => {
                const isSelected = selectedVariantId === variant.id;
                return (
                  <Pressable
                    key={variant.id}
                    testID={`movements-filter-${variant.id}`}
                    onPress={() => setSelectedVariantId(variant.id)}
                    style={[styles.chip, isSelected && styles.chipSelected]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        isSelected && styles.chipTextSelected,
                      ]}
                    >
                      {variant.colour} / {variant.size} ({variant.stock_qty})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.summaryRow}>
            <View style={styles.summaryPill}>
              <Text style={styles.summaryLabel}>Entries</Text>
              <Text style={styles.summaryValue} testID="movements-count">
                {movements.length}
              </Text>
            </View>
            <View style={[styles.summaryPill, styles.summaryPillIn]}>
              <Text style={styles.summaryLabelIn}>Stock In</Text>
              <Text style={styles.summaryValueIn} testID="movements-total-in">
                +{totalIn}
              </Text>
            </View>
            <View style={[styles.summaryPill, styles.summaryPillOut]}>
              <Text style={styles.summaryLabelOut}>Stock Out</Text>
              <Text style={styles.summaryValueOut} testID="movements-total-out">
                -{totalOut}
              </Text>
            </View>
          </View>
        </View>

        {loading && movements.length === 0 ? (
          <View style={styles.centeredBox} testID="movements-loading">
            <ActivityIndicator size="large" color="#1D4ED8" />
            <Text style={styles.mutedText}>Loading stock movements...</Text>
          </View>
        ) : error && movements.length === 0 ? (
          <View style={styles.centeredBox} testID="movements-error">
            <Text style={styles.errorText}>{error}</Text>
            <Pressable
              testID="movements-retry-button"
              style={styles.retryButton}
              onPress={refetch}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={movements}
            keyExtractor={item => item.id}
            renderItem={renderMovementItem}
            contentContainerStyle={styles.listContent}
            refreshing={loading}
            onRefresh={refetch}
            ListEmptyComponent={
              <View style={styles.centeredBox} testID="movements-empty">
                <Text style={styles.mutedText}>
                  No stock movements recorded yet.
                </Text>
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  container: {
    flex: 1,
    padding: 16,
    gap: 12,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  productTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  filterSubtitle: {
    fontSize: 13,
    color: '#475569',
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  chipSelected: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryPill: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  summaryPillIn: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  summaryPillOut: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  summaryValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  summaryLabelIn: {
    fontSize: 11,
    fontWeight: '600',
    color: '#166534',
  },
  summaryValueIn: {
    fontSize: 15,
    fontWeight: '700',
    color: '#166534',
  },
  summaryLabelOut: {
    fontSize: 11,
    fontWeight: '600',
    color: '#991B1B',
  },
  summaryValueOut: {
    fontSize: 15,
    fontWeight: '700',
    color: '#B91C1C',
  },
  listContent: {
    gap: 10,
    paddingBottom: 24,
    flexGrow: 1,
  },
  movementCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  movementTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  reasonAndVariant: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  reasonBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  reasonBadgeIn: {
    backgroundColor: '#DCFCE7',
  },
  reasonBadgeOut: {
    backgroundColor: '#FEE2E2',
  },
  reasonText: {
    fontSize: 11,
    fontWeight: '700',
  },
  reasonTextIn: {
    color: '#166534',
  },
  reasonTextOut: {
    color: '#B91C1C',
  },
  variantTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
  },
  qtyText: {
    fontSize: 16,
    fontWeight: '700',
  },
  qtyPositive: {
    color: '#16A34A',
  },
  qtyNegative: {
    color: '#DC2626',
  },
  movementMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
  },
  refText: {
    fontSize: 11,
    color: '#475569',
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
  errorText: {
    fontSize: 14,
    color: '#B91C1C',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
