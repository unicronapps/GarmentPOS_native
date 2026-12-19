import React, { useMemo, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Pill,
  RowCard,
  SelectChip,
  StateView,
  StatTile,
} from '../components/ui';
import { RootStackParamList } from '../navigation/types';
import { useProduct } from '../hooks/useProduct';
import { useStockMovements } from '../hooks/useStockMovements';
import { layout } from '../theme/layout';
import { ProductVariantDetail, StockMovementItem } from '../types/product';
import { formatDate } from '../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'StockMovements'>;

function formatReason(reason: string): string {
  if (!reason) {
    return 'Movement';
  }
  return reason.charAt(0).toUpperCase() + reason.slice(1).toLowerCase();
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
      colour && size
        ? `${colour} / ${size}`
        : `Variant ${item.variant_id.slice(0, 8)}`;
    const isPositive = item.qty > 0;
    const tone = isPositive ? 'success' : 'danger';
    const formattedQty = isPositive ? `+${item.qty}` : String(item.qty);

    return (
      <RowCard
        testID={`movement-item-${item.id}`}
        icon={isPositive ? 'package-down' : 'package-up'}
        tone={tone}
        right={
          <Pill tone={tone} testID={`movement-qty-${item.id}`}>
            {formattedQty}
          </Pill>
        }
      >
        <Text variant="titleSmall" style={layout.bold}>
          {variantLabel}
        </Text>
        <Text variant="bodyMedium" style={layout.secondary}>
          {formatReason(item.reason)}
        </Text>
        <Text variant="bodySmall" style={layout.muted}>
          {formatDate(item.created_at)}
          {barcode ? ` • ${barcode}` : ''}
        </Text>
        {item.sale_id || item.return_id ? (
          <Text variant="bodySmall" style={layout.muted}>
            {item.sale_id ? `Sale: ${item.sale_id}` : ''}
            {item.sale_id && item.return_id ? ' • ' : ''}
            {item.return_id ? `Return: ${item.return_id}` : ''}
          </Text>
        ) : null}
      </RowCard>
    );
  };

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <View style={layout.header}>
        <View>
          <Text
            variant="titleLarge"
            style={layout.bold}
            testID="movements-product-name"
          >
            {displayProductName}
          </Text>
          <Text
            variant="bodyMedium"
            style={layout.secondary}
            testID="movements-scope-label"
          >
            {activeVariant
              ? `Showing variant: ${activeVariant.colour} / ${activeVariant.size} (${activeVariant.stock_qty} in stock)`
              : selectedVariantId
                ? 'Showing selected variant history'
                : 'Showing all variants of this product'}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={layout.row}>
            <SelectChip
              testID="movements-filter-all"
              selected={!selectedVariantId}
              onPress={() => setSelectedVariantId(undefined)}
            >
              All Variants
            </SelectChip>
            {(product?.variants ?? []).map(variant => (
              <SelectChip
                key={variant.id}
                testID={`movements-filter-${variant.id}`}
                selected={selectedVariantId === variant.id}
                onPress={() => setSelectedVariantId(variant.id)}
              >
                {`${variant.colour} / ${variant.size} (${variant.stock_qty})`}
              </SelectChip>
            ))}
          </View>
        </ScrollView>

        <View style={layout.row}>
          <StatTile label="Entries" valueTestID="movements-count">
            {movements.length}
          </StatTile>
          <StatTile
            label="Stock In"
            tone="success"
            valueTestID="movements-total-in"
          >
            +{totalIn}
          </StatTile>
          <StatTile
            label="Stock Out"
            tone="danger"
            valueTestID="movements-total-out"
          >
            -{totalOut}
          </StatTile>
        </View>
      </View>

      {loading && movements.length === 0 ? (
        <StateView
          loading
          testID="movements-loading"
          message="Loading stock movements..."
        />
      ) : error && movements.length === 0 ? (
        <StateView
          testID="movements-error"
          tone="danger"
          icon="cloud-alert-outline"
          message={error}
          actionTestID="movements-retry-button"
          onRetry={refetch}
        />
      ) : (
        <FlatList
          data={movements}
          keyExtractor={item => item.id}
          renderItem={renderMovementItem}
          contentContainerStyle={layout.listContent}
          refreshing={loading}
          onRefresh={refetch}
          ListEmptyComponent={
            <StateView
              testID="movements-empty"
              icon="history"
              message="No stock movements recorded yet."
            />
          }
        />
      )}
    </SafeAreaView>
  );
}
