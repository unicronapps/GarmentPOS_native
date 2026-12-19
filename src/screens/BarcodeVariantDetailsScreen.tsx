import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { VariantOtherBarcodesSection } from '../components/product/VariantOtherBarcodesSection';
import { useAuth } from '../context/AuthContext';
import { useProduct } from '../hooks/useProduct';
import { RootStackParamList } from '../navigation/types';
import { printLabels } from '../services/labelPrinterService';

type Props = NativeStackScreenProps<
  RootStackParamList,
  'BarcodeVariantDetails'
>;

function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `₹${value.toFixed(value % 1 === 0 ? 0 : 2)}`;
}

function isRenderableUri(uri: string): boolean {
  return (
    uri.startsWith('http://') ||
    uri.startsWith('https://') ||
    uri.startsWith('file://') ||
    uri.startsWith('content://') ||
    uri.startsWith('data:')
  );
}

export function BarcodeVariantDetailsScreen({ navigation, route }: Props) {
  const { productId, variantId, initialVariant } = route.params;
  const { accessToken } = useAuth();
  const { product, loading, error, notFound, refetch } = useProduct(productId);
  const [isPrinting, setIsPrinting] = useState(false);

  const variantInfo = useMemo(() => {
    const fetchedVariant =
      product?.variants.find(v => v.id === variantId) ?? null;

    if (fetchedVariant && product) {
      return {
        id: fetchedVariant.id,
        productName: product.product.name,
        category: product.product.category,
        brand: product.product.brand,
        hsnCode: product.product.hsn_code,
        gstRate: product.product.gst_rate,
        colour: fetchedVariant.colour,
        size: fetchedVariant.size,
        barcode: fetchedVariant.barcode,
        sellingPrice: fetchedVariant.selling_price,
        mrp: fetchedVariant.mrp,
        stockQty: fetchedVariant.stock_qty,
        lowStockLevel: fetchedVariant.low_stock_level,
        isActive: fetchedVariant.is_active,
      };
    }

    if (initialVariant) {
      const mrpNum =
        initialVariant.mrp !== undefined &&
        initialVariant.mrp !== null &&
        Number.isFinite(Number(initialVariant.mrp))
          ? Number(initialVariant.mrp)
          : null;
      const gstNum =
        initialVariant.gst_rate !== undefined &&
        initialVariant.gst_rate !== null &&
        Number.isFinite(Number(initialVariant.gst_rate))
          ? Number(initialVariant.gst_rate)
          : null;
      return {
        id: initialVariant.id,
        productName: initialVariant.product_name,
        category: initialVariant.category ?? null,
        brand: initialVariant.brand ?? null,
        hsnCode: null as string | null,
        gstRate: gstNum,
        colour: initialVariant.colour,
        size: initialVariant.size,
        barcode: initialVariant.barcode,
        sellingPrice: Number(initialVariant.selling_price ?? 0),
        mrp: mrpNum,
        stockQty: Number(initialVariant.stock_qty ?? 0),
        lowStockLevel: Number(initialVariant.low_stock_level ?? 3),
        isActive: initialVariant.is_active ?? true,
      };
    }

    return null;
  }, [product, variantId, initialVariant]);

  const colourPhotoUri = useMemo(() => {
    if (!variantInfo) {
      return null;
    }
    const targetColour = variantInfo.colour.trim().toLowerCase();

    const matchedFromProduct = product?.product_images.find(
      img => img.colour.trim().toLowerCase() === targetColour,
    )?.image_uri;
    if (matchedFromProduct) {
      return matchedFromProduct;
    }

    const matchedFromInitial = initialVariant?.images?.find(
      img => (img.colour ?? '').trim().toLowerCase() === targetColour,
    )?.url;
    if (matchedFromInitial) {
      return matchedFromInitial;
    }

    return initialVariant?.image_url ?? null;
  }, [variantInfo, product, initialVariant]);

  const handlePrintLabel = async () => {
    if (!variantInfo || isPrinting) {
      return;
    }
    setIsPrinting(true);
    try {
      const copies = Math.max(1, variantInfo.stockQty);
      const res = await printLabels(
        [
          {
            variantId: variantInfo.id,
            productName: variantInfo.productName,
            size: variantInfo.size,
            colour: variantInfo.colour,
            barcode: variantInfo.barcode,
            sellingPrice: variantInfo.sellingPrice,
            quantity: copies,
          },
        ],
        { [variantInfo.id]: copies },
      );
      Alert.alert(
        'Print Queued',
        `Queued ${res.totalLabels} label(s) for ${variantInfo.colour} / ${variantInfo.size} (${variantInfo.barcode}).`,
      );
    } finally {
      setIsPrinting(false);
    }
  };

  if (loading && !variantInfo) {
    return (
      <SafeAreaView
        style={styles.centeredBox}
        testID="scanned-variant-loading"
      >
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.stateText}>Loading scanned variant...</Text>
      </SafeAreaView>
    );
  }

  if (error && !variantInfo) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="scanned-variant-error">
        <Text style={styles.errorTitle}>Unable to Load Variant</Text>
        <Text style={styles.stateText}>{error}</Text>
        <Pressable
          testID="scanned-variant-retry"
          style={styles.primaryButton}
          onPress={refetch}
        >
          <Text style={styles.primaryButtonText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if ((notFound && !variantInfo) || !variantInfo) {
    return (
      <SafeAreaView
        style={styles.centeredBox}
        testID="scanned-variant-not-found"
      >
        <Text style={styles.errorTitle}>Variant Not Found</Text>
        <Text style={styles.stateText}>
          We could not find details for this barcode variant.
        </Text>
      </SafeAreaView>
    );
  }

  const isOut = variantInfo.isActive && variantInfo.stockQty === 0;
  const isLow =
    variantInfo.isActive &&
    variantInfo.stockQty > 0 &&
    variantInfo.stockQty <= variantInfo.lowStockLevel;
  const statusLabel = !variantInfo.isActive
    ? 'Inactive'
    : isOut
      ? '✕ Out of Stock'
      : isLow
        ? '⚠ Low Stock'
        : 'In Stock';

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Colour Photo Card (only this variant's colour) */}
        <View style={styles.photoCard}>
          {colourPhotoUri && isRenderableUri(colourPhotoUri) ? (
            <Image
              source={{ uri: colourPhotoUri }}
              style={styles.heroPhoto}
              resizeMode="cover"
              testID="scanned-variant-photo"
            />
          ) : (
            <View
              style={styles.photoPlaceholder}
              testID="scanned-variant-no-photo"
            >
              <Text style={styles.photoPlaceholderText}>
                {loading
                  ? `Loading ${variantInfo.colour} photo...`
                  : `No photo for ${variantInfo.colour}`}
              </Text>
            </View>
          )}
        </View>

        {/* Focused Variant Summary Card */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text
                style={styles.productName}
                testID="scanned-variant-product-name"
              >
                {variantInfo.productName}
              </Text>
              <Text style={styles.metaText}>
                {[variantInfo.brand, variantInfo.category]
                  .filter(Boolean)
                  .join(' • ') || 'Garment Variant'}
              </Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                !variantInfo.isActive
                  ? styles.badgeInactive
                  : isOut
                    ? styles.badgeOut
                    : isLow
                      ? styles.badgeLow
                      : styles.badgeOk,
              ]}
            >
              <Text
                testID="scanned-variant-status"
                style={[
                  styles.statusBadgeText,
                  !variantInfo.isActive
                    ? styles.badgeInactiveText
                    : isOut
                      ? styles.badgeOutText
                      : isLow
                        ? styles.badgeLowText
                        : styles.badgeOkText,
                ]}
              >
                {statusLabel}
              </Text>
            </View>
          </View>

          <View style={styles.variantHighlightRow}>
            <View style={styles.highlightChip}>
              <Text style={styles.highlightLabel}>Colour</Text>
              <Text
                style={styles.highlightValue}
                testID="scanned-variant-colour"
              >
                {variantInfo.colour}
              </Text>
            </View>
            <View style={styles.highlightChip}>
              <Text style={styles.highlightLabel}>Size</Text>
              <Text style={styles.highlightValue} testID="scanned-variant-size">
                {variantInfo.size}
              </Text>
            </View>
            <View style={styles.highlightChip}>
              <Text style={styles.highlightLabel}>Stock</Text>
              <Text
                style={styles.highlightValue}
                testID="scanned-variant-stock"
              >
                {variantInfo.stockQty} pcs
              </Text>
            </View>
          </View>

          <View style={styles.infoGrid}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Selling Price</Text>
              <Text
                style={styles.infoValue}
                testID="scanned-variant-selling-price"
              >
                {formatCurrency(variantInfo.sellingPrice)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>MRP</Text>
              <Text style={styles.infoValue} testID="scanned-variant-mrp">
                {formatCurrency(variantInfo.mrp)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Barcode</Text>
              <Text style={styles.infoValue} testID="scanned-variant-barcode">
                {variantInfo.barcode}
              </Text>
            </View>
            {variantInfo.hsnCode ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>HSN Code</Text>
                <Text style={styles.infoValue}>{variantInfo.hsnCode}</Text>
              </View>
            ) : null}
            {variantInfo.gstRate !== null ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>GST Rate</Text>
                <Text style={styles.infoValue}>{variantInfo.gstRate}%</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.actionRow}>
            <Pressable
              testID="scanned-variant-movements-button"
              style={styles.secondaryButton}
              onPress={() =>
                navigation.navigate('StockMovements', {
                  productId,
                  productName: variantInfo.productName,
                  variantId: variantInfo.id,
                })
              }
            >
              <Text style={styles.secondaryButtonText}>Stock History</Text>
            </Pressable>
            <Pressable
              testID="scanned-variant-print-button"
              disabled={isPrinting}
              style={styles.secondaryButton}
              onPress={handlePrintLabel}
            >
              <Text style={styles.secondaryButtonText}>
                {isPrinting ? 'Printing...' : 'Print Label'}
              </Text>
            </Pressable>
          </View>

          <VariantOtherBarcodesSection
            variantId={variantInfo.id}
            accessToken={accessToken}
          />
        </View>

        <Pressable
          testID="see-other-variants-button"
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.pressed,
          ]}
          onPress={() => navigation.navigate('ProductDetails', { productId })}
        >
          <Text style={styles.primaryButtonText}>
            See other sizes and colour stock
          </Text>
        </Pressable>
      </ScrollView>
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
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F1F5F9',
    gap: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  stateText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
  },
  photoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  heroPhoto: {
    width: '100%',
    height: 220,
    backgroundColor: '#E2E8F0',
  },
  photoPlaceholder: {
    height: 150,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    padding: 16,
  },
  photoPlaceholderText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  productName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  metaText: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeOk: {
    backgroundColor: '#DCFCE7',
  },
  badgeOkText: {
    color: '#166534',
  },
  badgeLow: {
    backgroundColor: '#FEF3C7',
  },
  badgeLowText: {
    color: '#92400E',
  },
  badgeOut: {
    backgroundColor: '#FEE2E2',
  },
  badgeOutText: {
    color: '#B91C1C',
  },
  badgeInactive: {
    backgroundColor: '#E2E8F0',
  },
  badgeInactiveText: {
    color: '#475569',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  variantHighlightRow: {
    flexDirection: 'row',
    gap: 8,
  },
  highlightChip: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  highlightLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  highlightValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  infoGrid: {
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  infoLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#1D4ED8',
    fontSize: 13,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
