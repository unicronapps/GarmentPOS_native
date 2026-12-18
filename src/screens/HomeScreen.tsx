import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';
import { fetchProducts } from '../services/productService';
import { ProductSummary } from '../types/product';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
>;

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

  return (
    <View style={styles.container}>
      {tenant ? (
        <View style={styles.storeBanner} testID="home-store-banner">
          <Text style={styles.storeName}>
            {store?.name ?? tenant.storeName}
          </Text>
          <Text style={styles.storeMeta}>
            {staff
              ? `${staff.name} (${staff.role}) • ${staff.phone}`
              : `ID: ${tenant.storeId} • Plan: ${String(tenant.validPlan)}`}
          </Text>
        </View>
      ) : null}

      <View style={styles.actionBar}>
        <Text style={styles.sectionTitle}>Products</Text>
        <View style={styles.actionButtons}>
          <Pressable
            testID="home-create-bill-button"
            style={({ pressed }) => [
              styles.billButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => navigation.navigate('CreateBill')}
          >
            <Text style={styles.billButtonText}>+ New Bill</Text>
          </Pressable>
          <Pressable
            testID="home-add-product-button"
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => navigation.navigate('AddProduct')}
          >
            <Text style={styles.primaryButtonText}>+ Add Product</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.quickNavRow}>
        <Pressable
          testID="home-search-barcode-button"
          style={({ pressed }) => [
            styles.quickNavButton,
            pressed && styles.buttonPressed,
          ]}
          onPress={() => navigation.navigate('SearchByBarcode')}
        >
          <Text style={styles.quickNavTitle}>Search by Barcode</Text>
          <Text style={styles.quickNavAction}>Scan ›</Text>
        </Pressable>

        <Pressable
          testID="home-manage-catalog-button"
          style={({ pressed }) => [
            styles.quickNavButton,
            pressed && styles.buttonPressed,
          ]}
          onPress={() => navigation.navigate('BrandsAndCategories')}
        >
          <Text style={styles.quickNavTitle}>Brands &amp; Categories</Text>
          <Text style={styles.quickNavAction}>Manage ›</Text>
        </Pressable>
      </View>

      {loading && products.length === 0 ? (
        <View style={styles.centeredBox} testID="home-products-loading">
          <ActivityIndicator size="large" color="#1D4ED8" />
          <Text style={styles.mutedText}>Loading products...</Text>
        </View>
      ) : error && products.length === 0 ? (
        <View style={styles.centeredBox} testID="home-products-error">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            testID="home-products-retry"
            style={styles.secondaryButton}
            onPress={loadProducts}
          >
            <Text style={styles.secondaryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          onRefresh={loadProducts}
          refreshing={loading}
          ListEmptyComponent={
            <View style={styles.centeredBox} testID="home-products-empty">
              <Text style={styles.mutedText}>
                No products found for this store yet.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`product-row-${item.id}`}
              style={({ pressed }) => [
                styles.productCard,
                pressed && styles.buttonPressed,
              ]}
              onPress={() =>
                navigation.navigate('ProductDetails', { productId: item.id })
              }
            >
              <View style={styles.productCardHeader}>
                <Text style={styles.productName}>{item.name}</Text>
                <Text style={styles.gstBadge}>GST {item.gst_rate}%</Text>
              </View>
              <Text style={styles.productMeta}>
                {[item.brand, item.category, item.hsn_code ? `HSN ${item.hsn_code}` : null]
                  .filter(Boolean)
                  .join(' • ') || 'Tap to view variants & stock'}
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 12,
    backgroundColor: '#F1F5F9',
  },
  storeBanner: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  storeName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  storeMeta: {
    fontSize: 12,
    color: '#1D4ED8',
    fontWeight: '500',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  quickNavRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickNavButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  quickNavTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  quickNavAction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  billButton: {
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  billButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  secondaryButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.85,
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
  listContent: {
    gap: 10,
    paddingBottom: 20,
    flexGrow: 1,
  },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  productCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  productName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  gstBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  productMeta: {
    fontSize: 12,
    color: '#64748B',
  },
});
