import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, ScrollView, StyleSheet, View } from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { IconButton, Text } from 'react-native-paper';
import {
  IconBubble,
  Pill,
  RowCard,
  SearchField,
  SelectChip,
  StateView,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import {
  fetchProducts,
  fetchStoreProductDetails,
} from '../services/productService';
import { colors, radius } from '../theme';
import { layout } from '../theme/layout';
import { ProductSummary } from '../types/product';
import { formatMoney } from '../utils/format';
import { StockSummary, summarizeStock } from '../utils/stock';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Products'>,
  NativeStackScreenProps<RootStackParamList>
>;

function StockPill({ stock }: { stock: StockSummary }) {
  if (stock.pieces === 0) {
    return <Pill tone="danger">Out of stock</Pill>;
  }
  return (
    <Pill tone={stock.lowVariants > 0 ? 'warning' : 'success'}>
      {stock.pieces} pcs
    </Pill>
  );
}

export function ProductsScreen({ navigation, route }: Props) {
  const { tenant, accessToken, isRestoring } = useAuth();
  const storeId = tenant?.storeId;

  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [stockById, setStockById] = useState<
    Record<string, StockSummary | null>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [lowOnly, setLowOnly] = useState(false);

  const loadProducts = useCallback(
    async (fresh = false) => {
      setLoading(true);
      setError(null);
      // The list shows at once; prices and stock fill in when they arrive
      fetchStoreProductDetails(storeId, accessToken, fresh)
        .then(details =>
          setStockById(
            Object.fromEntries(
              details.map(detail => [
                detail.product.id,
                summarizeStock(detail),
              ]),
            ),
          ),
        )
        .catch(() => {});
      try {
        setProducts(await fetchProducts(storeId, accessToken));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load products.',
        );
      } finally {
        setLoading(false);
      }
    },
    [storeId, accessToken],
  );

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadProducts();
    return navigation.addListener('focus', () => {
      loadProducts();
    });
  }, [navigation, isRestoring, loadProducts]);

  const openLowStock = route.params?.lowStock;
  useEffect(() => {
    if (openLowStock) {
      setLowOnly(true);
      setCategory(null);
      setSearchText('');
      // Cleared so the same link works again after the filter is turned off
      navigation.setParams({ lowStock: undefined });
    }
  }, [navigation, openLowStock]);

  const categories = useMemo(
    () =>
      [
        ...new Set(
          products.map(p => p.category).filter((c): c is string => Boolean(c)),
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [products],
  );

  const visibleProducts = useMemo(() => {
    const words = searchText.trim().toLowerCase().split(/\s+/);
    return products.filter(product => {
      const text = `${product.name} ${product.brand ?? ''} ${
        product.category ?? ''
      }`.toLowerCase();
      return (
        words.every(word => text.includes(word)) &&
        (!category || product.category === category) &&
        (!lowOnly || (stockById[product.id]?.lowVariants ?? 0) > 0)
      );
    });
  }, [products, searchText, category, lowOnly, stockById]);

  const renderEmpty = () => {
    if (loading) {
      return (
        <StateView
          loading
          testID="products-loading"
          message="Loading products..."
        />
      );
    }
    if (error) {
      return (
        <StateView
          testID="products-error"
          tone="danger"
          icon="cloud-alert-outline"
          message={error}
          actionTestID="products-retry"
          onRetry={() => loadProducts(true)}
        />
      );
    }
    return (
      <StateView
        testID="products-empty"
        icon="hanger"
        message={
          products.length > 0
            ? 'No products match. Try another search or filter.'
            : 'No products yet. Tap + to add the first one.'
        }
      />
    );
  };

  return (
    <View style={layout.screen}>
      <View style={styles.header}>
        <View style={styles.searchRow}>
          <View style={layout.flex}>
            <SearchField
              testID="products-search-input"
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search products"
            />
          </View>
          <IconButton
            testID="products-add-button"
            icon="plus"
            mode="contained"
            containerColor={colors.primary}
            iconColor={colors.onPrimary}
            size={26}
            style={styles.add}
            accessibilityLabel="Add product"
            onPress={() => navigation.navigate('AddProduct')}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={layout.row}>
            <SelectChip
              testID="products-filter-all"
              selected={!category && !lowOnly}
              onPress={() => {
                setCategory(null);
                setLowOnly(false);
              }}
            >
              All
            </SelectChip>
            <SelectChip
              testID="products-filter-low"
              selected={lowOnly}
              onPress={() => setLowOnly(prev => !prev)}
            >
              Low stock
            </SelectChip>
            {categories.map(name => (
              <SelectChip
                key={name}
                testID={`products-category-${name}`}
                selected={category === name}
                onPress={() =>
                  setCategory(prev => (prev === name ? null : name))
                }
              >
                {name}
              </SelectChip>
            ))}
          </View>
        </ScrollView>
      </View>

      <FlatList
        data={visibleProducts}
        keyExtractor={item => item.id}
        contentContainerStyle={layout.listContent}
        keyboardShouldPersistTaps="handled"
        refreshing={loading && products.length > 0}
        onRefresh={() => loadProducts(true)}
        ListEmptyComponent={renderEmpty()}
        renderItem={({ item }) => {
          const stock = stockById[item.id];
          return (
            <RowCard
              testID={`product-row-${item.id}`}
              onPress={() =>
                navigation.navigate('ProductDetails', { productId: item.id })
              }
            >
              <View style={styles.product}>
                {stock?.imageUri ? (
                  <Image
                    source={{ uri: stock.imageUri }}
                    style={styles.photo}
                    resizeMode="cover"
                  />
                ) : (
                  <IconBubble icon="hanger" size={60} />
                )}
                <View style={styles.details}>
                  <Text
                    variant="titleSmall"
                    numberOfLines={2}
                    style={layout.bold}
                  >
                    {item.name}
                  </Text>
                  <Text
                    variant="bodySmall"
                    numberOfLines={1}
                    style={layout.muted}
                  >
                    {[item.brand, item.category].filter(Boolean).join(' · ') ||
                      'No category'}
                  </Text>
                </View>
                {stock ? (
                  <View style={styles.numbers}>
                    <Text
                      variant="titleMedium"
                      style={layout.amount}
                      testID={`product-price-${item.id}`}
                    >
                      {stock.minPrice === stock.maxPrice
                        ? formatMoney(stock.minPrice)
                        : `From ${formatMoney(stock.minPrice)}`}
                    </Text>
                    <StockPill stock={stock} />
                  </View>
                ) : null}
              </View>
            </RowCard>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { ...layout.header, paddingTop: 0 },
  searchRow: { ...layout.row, gap: 10 },
  add: { margin: 0, width: 50, height: 50, borderRadius: radius.md },
  product: { ...layout.row, gap: 12 },
  photo: {
    width: 60,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  details: { flex: 1, gap: 2 },
  numbers: { alignItems: 'flex-end', gap: 6 },
});
