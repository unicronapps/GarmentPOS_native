import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Divider, Text } from 'react-native-paper';
import { VariantLine } from '../components/billing/VariantLine';
import { IconBubble, Notice, Pill, Section } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { fetchStoreProductDetails } from '../services/productService';
import { fetchSales } from '../services/salesService';
import { colors, radius, spacing } from '../theme';
import { layout } from '../theme/layout';
import { SaleRecord } from '../types/billing';
import { ProductDetail } from '../types/product';
import { formatDay, formatTime, isInRange, newestFirst } from '../utils/dates';
import { formatMoney } from '../utils/format';
import { isLowStock } from '../utils/stock';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
>;

const PREVIEW_COUNT = 5;

function sumTotals(sales: SaleRecord[]): number {
  return sales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0);
}

function QuickAction({
  testID,
  icon,
  label,
  onPress,
}: {
  testID: string;
  icon: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      android_ripple={{ color: colors.primaryContainer }}
      style={styles.action}
      onPress={onPress}
    >
      <IconBubble icon={icon} size={44} />
      <Text variant="labelLarge" style={styles.actionLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

export function HomeScreen({ navigation }: Props) {
  const { tenant, staff, store, accessToken, isRestoring } = useAuth();
  const storeId = tenant?.storeId;

  const [sales, setSales] = useState<SaleRecord[] | null>(null);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductDetail[] | null>(null);
  const [stockError, setStockError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (fresh = false) => {
      // Sales are quick and stock is slow, so neither waits for the other
      await Promise.all([
        fetchSales(storeId, undefined, accessToken)
          .then(list => {
            setSales(newestFirst(list));
            setSalesError(null);
          })
          .catch(err =>
            setSalesError(
              err instanceof Error ? err.message : 'Unable to load sales.',
            ),
          ),
        fetchStoreProductDetails(storeId, accessToken, fresh)
          .then(list => {
            setProducts(list);
            setStockError(false);
          })
          .catch(() => setStockError(true)),
      ]);
    },
    [storeId, accessToken],
  );

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    load();
    return navigation.addListener('focus', () => {
      load();
    });
  }, [navigation, isRestoring, load]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const today = (sales ?? []).filter(s => isInRange(s.created_at, 'today'));
  const yesterday = (sales ?? []).filter(s =>
    isInRange(s.created_at, 'yesterday'),
  );
  const todayTotal = sumTotals(today);

  const lowStock = useMemo(
    () =>
      (products ?? [])
        .flatMap(detail =>
          detail.variants.filter(isLowStock).map(variant => ({
            variant,
            productName: detail.product.name,
          })),
        )
        .sort((a, b) => a.variant.stock_qty - b.variant.stock_qty),
    [products],
  );

  const stats = [
    { label: 'Bills', value: sales ? String(today.length) : '—' },
    {
      label: 'Average bill',
      value: today.length
        ? formatMoney(Math.round(todayTotal / today.length))
        : '—',
    },
    {
      label: 'Yesterday',
      value: sales ? formatMoney(sumTotals(yesterday)) : '—',
    },
  ];

  return (
    <ScrollView
      style={layout.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      {tenant ? (
        <View testID="home-store-banner">
          <Text
            variant="headlineSmall"
            numberOfLines={2}
            style={styles.storeName}
          >
            {store?.name ?? tenant.storeName}
          </Text>
          {staff ? (
            <Text variant="bodyMedium" style={layout.secondary}>
              Signed in as {staff.name}
            </Text>
          ) : null}
        </View>
      ) : null}

      {salesError ? (
        <Notice tone="danger" testID="home-sales-error">
          {`${salesError} Pull down to try again.`}
        </Notice>
      ) : null}

      <View style={styles.hero}>
        <Text variant="titleSmall" style={styles.heroLabel}>
          Today&apos;s sales
        </Text>
        <Text
          variant="displaySmall"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.heroTotal}
          testID="home-today-total"
        >
          {sales ? formatMoney(todayTotal) : '—'}
        </Text>
        <View style={styles.heroStats}>
          {stats.map(stat => (
            <View key={stat.label} style={layout.flex}>
              <Text variant="titleMedium" style={styles.heroValue}>
                {stat.value}
              </Text>
              <Text variant="bodySmall" style={styles.heroLabel}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <QuickAction
          testID="home-quick-bill-button"
          icon="calculator-variant-outline"
          label="Quick bill"
          onPress={() => navigation.navigate('QuickBill')}
        />
        <QuickAction
          testID="home-search-barcode-button"
          icon="barcode-scan"
          label="Check stock"
          onPress={() => navigation.navigate('SearchByBarcode')}
        />
        <QuickAction
          testID="home-add-product-button"
          icon="plus"
          label="Add product"
          onPress={() => navigation.navigate('AddProduct')}
        />
        <QuickAction
          testID="home-manage-catalog-button"
          icon="tag-multiple-outline"
          label="Categories"
          onPress={() => navigation.navigate('BrandsAndCategories')}
        />
      </View>

      <Section
        title="Running low"
        testID="home-low-stock"
        right={
          lowStock.length > 0 ? (
            <Button
              testID="home-low-stock-all"
              compact
              onPress={() =>
                navigation.navigate('Products', { lowStock: true })
              }
            >
              See all
            </Button>
          ) : null
        }
      >
        {lowStock.length === 0 ? (
          <Text variant="bodyMedium" style={layout.secondary}>
            {stockError
              ? 'Stock could not be checked. Pull down to try again.'
              : products
              ? 'Nothing is running low.'
              : 'Checking stock...'}
          </Text>
        ) : (
          lowStock
            .slice(0, PREVIEW_COUNT)
            .map(({ variant, productName }, index) => (
              <View key={variant.id} style={styles.listItem}>
                {index > 0 ? <Divider /> : null}
                <Pressable
                  testID={`home-low-${variant.id}`}
                  accessibilityRole="button"
                  style={styles.listRow}
                  onPress={() =>
                    navigation.navigate('ProductDetails', {
                      productId: variant.product_id,
                    })
                  }
                >
                  <View style={layout.flex}>
                    <Text
                      variant="titleSmall"
                      numberOfLines={1}
                      style={layout.bold}
                    >
                      {productName}
                    </Text>
                    <VariantLine colour={variant.colour} size={variant.size} />
                  </View>
                  <Pill tone={variant.stock_qty > 0 ? 'warning' : 'danger'}>
                    {variant.stock_qty > 0
                      ? `${variant.stock_qty} left`
                      : 'Out of stock'}
                  </Pill>
                </Pressable>
              </View>
            ))
        )}
      </Section>

      <Section
        title="Recent bills"
        right={
          sales && sales.length > 0 ? (
            <Button
              testID="home-bills-all"
              compact
              onPress={() => navigation.navigate('Bills')}
            >
              See all
            </Button>
          ) : null
        }
      >
        {!sales || sales.length === 0 ? (
          <Text variant="bodyMedium" style={layout.secondary}>
            {sales
              ? 'No bills yet. Tap New Bill to make the first one.'
              : salesError
              ? 'Bills could not be loaded.'
              : 'Loading bills...'}
          </Text>
        ) : (
          sales.slice(0, PREVIEW_COUNT).map((sale, index) => (
            <View key={sale.id} style={styles.listItem}>
              {index > 0 ? <Divider /> : null}
              <Pressable
                testID={`home-bill-${sale.id}`}
                accessibilityRole="button"
                style={styles.listRow}
                onPress={() =>
                  navigation.navigate('BillDetails', {
                    saleId: sale.id,
                    initialSale: sale,
                  })
                }
              >
                <View style={layout.flex}>
                  <Text variant="titleSmall" style={layout.bold}>
                    Bill #{sale.bill_no}
                  </Text>
                  <Text variant="bodySmall" style={layout.muted}>
                    {isInRange(sale.created_at, 'today')
                      ? formatTime(sale.created_at)
                      : formatDay(sale.created_at)}
                  </Text>
                </View>
                <Text variant="titleMedium" style={layout.amount}>
                  {formatMoney(sale.total)}
                </Text>
              </Pressable>
            </View>
          ))
        )}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingTop: 0,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  storeName: { fontWeight: '800', color: colors.text },
  hero: {
    gap: spacing.xs,
    padding: 20,
    borderRadius: radius.lg,
    backgroundColor: colors.ink,
  },
  heroLabel: { color: colors.onInkMuted },
  heroTotal: {
    fontWeight: '800',
    color: colors.onInk,
    fontVariant: ['tabular-nums'],
  },
  heroStats: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  heroValue: { ...layout.amount, color: colors.onInk },
  actions: { flexDirection: 'row', gap: 10 },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  actionLabel: {
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  listItem: { gap: spacing.sm },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
  },
});
