import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Icon, Surface, Text, TouchableRipple } from 'react-native-paper';
import { IconBubble, Pill, RowCard, StateView } from '../components/ui';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';
import { fetchProducts } from '../services/productService';
import { colors, radius, spacing, Tone } from '../theme';
import { layout } from '../theme/layout';
import { ProductSummary } from '../types/product';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
>;

function QuickAction({
  testID,
  icon,
  tone,
  label,
  onPress,
}: {
  testID: string;
  icon: string;
  tone: Tone;
  label: string;
  onPress: () => void;
}) {
  return (
    <Surface elevation={0} style={styles.action}>
      <TouchableRipple
        testID={testID}
        borderless
        style={styles.actionTouch}
        accessibilityRole="button"
        onPress={onPress}
      >
        <View style={styles.actionContent}>
          <IconBubble icon={icon} tone={tone} />
          <Text variant="labelLarge" style={styles.actionLabel}>
            {label}
          </Text>
        </View>
      </TouchableRipple>
    </Surface>
  );
}

export function HomeScreen({ navigation }: Props) {
  const { tenant, staff, store, accessToken, isRestoring } = useAuth();
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchProducts(tenant?.storeId, accessToken);
      setProducts(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load products.',
      );
    } finally {
      setLoading(false);
    }
  }, [tenant?.storeId, accessToken]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadProducts();
  }, [isRestoring, loadProducts]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isRestoring) {
        loadProducts();
      }
    });
    return unsubscribe;
  }, [navigation, isRestoring, loadProducts]);

  const renderEmptyState = () => {
    if (loading) {
      return (
        <StateView
          loading
          testID="home-products-loading"
          message="Loading products..."
        />
      );
    }
    if (error) {
      return (
        <StateView
          testID="home-products-error"
          tone="danger"
          icon="cloud-alert-outline"
          message={error}
          actionTestID="home-products-retry"
          onRetry={loadProducts}
        />
      );
    }
    return (
      <StateView
        testID="home-products-empty"
        icon="tshirt-crew-outline"
        message="No products found for this store yet."
      />
    );
  };

  return (
    <View style={layout.screen}>
      <FlatList
        data={products}
        keyExtractor={item => item.id}
        contentContainerStyle={layout.listContent}
        onRefresh={loadProducts}
        refreshing={loading && products.length > 0}
        ListHeaderComponent={
          <View style={styles.header}>
            {tenant ? (
              <View style={styles.storeBanner} testID="home-store-banner">
                <View style={styles.storeIcon}>
                  <Icon source="storefront-outline" size={26} color="#FFFFFF" />
                </View>
                <View style={layout.flex}>
                  <Text variant="titleMedium" style={styles.storeName}>
                    {store?.name ?? tenant.storeName}
                  </Text>
                  <Text variant="bodySmall" style={styles.storeMeta}>
                    {staff
                      ? `${staff.name} (${staff.role}) • ${staff.phone}`
                      : `ID: ${tenant.storeId} • Plan: ${String(tenant.validPlan)}`}
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.actions}>
              <QuickAction
                testID="home-create-bill-button"
                icon="receipt-text-plus-outline"
                tone="success"
                label="New Bill"
                onPress={() => navigation.navigate('CreateBill')}
              />
              <QuickAction
                testID="home-search-barcode-button"
                icon="barcode-scan"
                tone="primary"
                label="Scan Barcode"
                onPress={() => navigation.navigate('SearchByBarcode')}
              />
              <QuickAction
                testID="home-add-product-button"
                icon="plus-box-outline"
                tone="primary"
                label="Add Product"
                onPress={() => navigation.navigate('AddProduct')}
              />
              <QuickAction
                testID="home-manage-catalog-button"
                icon="tag-multiple-outline"
                tone="warning"
                label="Brands & Categories"
                onPress={() => navigation.navigate('BrandsAndCategories')}
              />
            </View>

            {products.length > 0 ? (
              <Text variant="titleMedium" style={layout.bold}>
                Products ({products.length})
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={renderEmptyState()}
        renderItem={({ item }) => (
          <RowCard
            testID={`product-row-${item.id}`}
            icon="tshirt-crew-outline"
            onPress={() =>
              navigation.navigate('ProductDetails', { productId: item.id })
            }
            right={<Pill tone="primary">GST {item.gst_rate}%</Pill>}
          >
            <Text variant="titleSmall" style={layout.bold}>
              {item.name}
            </Text>
            <Text variant="bodySmall" style={layout.muted}>
              {[
                item.brand,
                item.category,
                item.hsn_code ? `HSN ${item.hsn_code}` : null,
              ]
                .filter(Boolean)
                .join(' • ') || 'Tap to view variants & stock'}
            </Text>
          </RowCard>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.lg, marginBottom: 2 },
  storeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
  },
  storeIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  storeName: { color: '#FFFFFF', fontWeight: '700' },
  storeMeta: { color: '#DFE7FF' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  action: {
    flexGrow: 1,
    flexBasis: '45%',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actionTouch: { borderRadius: radius.md },
  actionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  actionLabel: { flex: 1, fontWeight: '700', color: colors.text },
});
