import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';
import { useProduct } from '../hooks/useProduct';
import { deleteProduct } from '../services/productService';
import { printLabels } from '../services/labelPrinterService';
import { ProductVariantDetail } from '../types/product';
import { getVariantCellKey } from '../utils/variantGrid';

type Props = NativeStackScreenProps<RootStackParamList, 'ProductDetails'>;

const COLOUR_COL_WIDTH = 104;
const SIZE_COL_WIDTH = 96;
const HEADER_HEIGHT = 42;
const ROW_HEIGHT = 68;

const SWATCH_COLORS: Record<string, string> = {
  navy: '#1E3A8A',
  white: '#F8FAFC',
  olive: '#4D7C0F',
  black: '#0F172A',
  blue: '#2563EB',
  red: '#DC2626',
  green: '#16A34A',
  grey: '#64748B',
  beige: '#D6D3D1',
};

function formatCurrency(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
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

export function ProductDetailsScreen({ navigation, route }: Props) {
  const { productId } = route.params;
  const { accessToken } = useAuth();
  const { product, loading, error, notFound, refetch } = useProduct(productId);

  const [selectedColour, setSelectedColour] = useState<string>('');
  const [showCostPrice, setShowCostPrice] = useState(false);
  const [showModalCostPrice, setShowModalCostPrice] = useState(false);
  const [selectedVariant, setSelectedVariant] =
    useState<ProductVariantDetail | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const hasMountedFocusRef = useRef(false);

  // Refresh when returning from EditProduct so in-memory updates appear immediately
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        return;
      }
      refetch();
    });
    return unsubscribe;
  }, [navigation, refetch]);

  const { colours, sizes, variantMap, totalActivePieces, inactivePieces } =
    useMemo(() => {
      if (!product) {
        return {
          colours: [] as string[],
          sizes: [] as string[],
          variantMap: new Map<string, ProductVariantDetail>(),
          totalActivePieces: 0,
          inactivePieces: 0,
        };
      }

      const nextColours: string[] = [];
      const seenColours = new Set<string>();
      const nextSizes: string[] = [];
      const seenSizes = new Set<string>();
      const map = new Map<string, ProductVariantDetail>();

      let activeSum = 0;
      let inactiveSum = 0;

      for (const variant of product.variants) {
        const cKey = variant.colour.trim().toLowerCase();
        if (!seenColours.has(cKey)) {
          seenColours.add(cKey);
          nextColours.push(variant.colour);
        }

        const sKey = variant.size.trim().toLowerCase();
        if (!seenSizes.has(sKey)) {
          seenSizes.add(sKey);
          nextSizes.push(variant.size);
        }

        map.set(getVariantCellKey(variant.colour, variant.size), variant);

        if (variant.is_active) {
          activeSum += variant.stock_qty;
        } else {
          inactiveSum += variant.stock_qty;
        }
      }

      return {
        colours: nextColours,
        sizes: nextSizes,
        variantMap: map,
        totalActivePieces: activeSum,
        inactivePieces: inactiveSum,
      };
    }, [product]);

  useEffect(() => {
    if (!product || colours.length === 0) {
      return;
    }
    const stillExists = colours.some(
      c => c.trim().toLowerCase() === selectedColour.trim().toLowerCase(),
    );
    if (!selectedColour || !stillExists) {
      const withImage = colours.find(c =>
        product.product_images.some(
          img =>
            img.colour.trim().toLowerCase() === c.trim().toLowerCase(),
        ),
      );
      setSelectedColour(withImage ?? colours[0]);
    }
  }, [product, colours, selectedColour]);

  const activePhotoUri = useMemo(() => {
    if (!product || !selectedColour) {
      return null;
    }
    const match = product.product_images.find(
      img =>
        img.colour.trim().toLowerCase() === selectedColour.trim().toLowerCase(),
    );
    return match?.image_uri ?? null;
  }, [product, selectedColour]);

  const handlePrintVariantLabel = async (variant: ProductVariantDetail) => {
    if (!product || isPrinting) {
      return;
    }
    setIsPrinting(true);
    try {
      const copies = Math.max(1, variant.stock_qty);
      const result = await printLabels(
        [
          {
            variantId: variant.id,
            productName: product.product.name,
            size: variant.size,
            colour: variant.colour,
            barcode: variant.barcode,
            sellingPrice: variant.selling_price,
            quantity: copies,
          },
        ],
        { [variant.id]: copies },
      );

      Alert.alert(
        'Label Queued',
        `Queued ${result.totalLabels} label(s) for ${variant.colour} / ${variant.size} (${variant.barcode}).`,
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDeleteProduct = () => {
    if (!product || isDeleting) {
      return;
    }
    Alert.alert(
      'Delete Product?',
      `Delete "${product.product.name}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await deleteProduct(product.product.id, accessToken);
              if (navigation.canGoBack()) {
                navigation.goBack();
              }
            } catch (err) {
              Alert.alert(
                'Delete Failed',
                err instanceof Error
                  ? err.message
                  : 'Unable to delete product.',
              );
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ],
    );
  };

  if (loading && !product) {
    return (
      <SafeAreaView style={styles.centeredContainer} testID="product-loading">
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.stateMessage}>Loading product details...</Text>
      </SafeAreaView>
    );
  }

  if (error && !product) {
    return (
      <SafeAreaView style={styles.centeredContainer} testID="product-error">
        <Text style={styles.errorTitle}>Unable to Load Product</Text>
        <Text style={styles.stateMessage}>{error}</Text>
        <Pressable
          testID="product-retry-button"
          style={styles.primaryButton}
          onPress={refetch}
        >
          <Text style={styles.primaryButtonText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (notFound || !product) {
    return (
      <SafeAreaView style={styles.centeredContainer} testID="product-not-found">
        <Text style={styles.errorTitle}>Product Not Found</Text>
        <Text style={styles.stateMessage}>
          We could not find a product with ID &quot;{productId}&quot;.
        </Text>
        <View style={styles.rowActions}>
          <Pressable
            testID="product-retry-button"
            style={styles.secondaryButton}
            onPress={refetch}
          >
            <Text style={styles.secondaryButtonText}>Retry</Text>
          </Pressable>
          {navigation.canGoBack() ? (
            <Pressable
              style={styles.primaryButton}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.primaryButtonText}>Go Back</Text>
            </Pressable>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  const swatchBg =
    SWATCH_COLORS[selectedColour.trim().toLowerCase()] ?? '#CBD5E1';

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header Photo + Colour Switcher */}
        <View style={styles.card}>
          <View style={styles.photoBox} testID="product-photo-box">
            {activePhotoUri ? (
              isRenderableUri(activePhotoUri) ? (
                <Image
                  source={{ uri: activePhotoUri }}
                  style={styles.photoImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.mockPhotoContainer}>
                  <View
                    style={[styles.swatchCircle, { backgroundColor: swatchBg }]}
                  />
                  <Text style={styles.mockPhotoTitle}>
                    {selectedColour} Garment Photo
                  </Text>
                  <Text style={styles.mockPhotoUri} numberOfLines={1}>
                    {activePhotoUri.split('/').pop()}
                  </Text>
                </View>
              )
            ) : (
              <View style={styles.mockPhotoContainer}>
                <View
                  style={[styles.swatchCircle, { backgroundColor: swatchBg }]}
                />
                <Text style={styles.noPhotoText}>
                  No photo for {selectedColour || 'this colour'}
                </Text>
              </View>
            )}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.colourPillsRow}>
              {colours.map(colour => {
                const isSelected =
                  colour.trim().toLowerCase() ===
                  selectedColour.trim().toLowerCase();
                return (
                  <Pressable
                    key={colour}
                    testID={`detail-colour-chip-${colour}`}
                    onPress={() => setSelectedColour(colour)}
                    style={[
                      styles.colourPill,
                      isSelected && styles.colourPillSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.colourPillText,
                        isSelected && styles.colourPillTextSelected,
                      ]}
                    >
                      {colour}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>

        {/* Product Info */}
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <View style={styles.flex}>
              <Text style={styles.productName} testID="detail-product-name">
                {product.product.name}
              </Text>
              <Text style={styles.productSub}>
                {[product.product.brand, product.product.category]
                  .filter(Boolean)
                  .join(' • ') || 'Uncategorized'}
              </Text>
            </View>
            <View style={styles.headerActionGroup}>
              <Pressable
                testID="edit-product-button"
                style={styles.editButton}
                onPress={() =>
                  navigation.navigate('EditProduct', {
                    productId: product.product.id,
                  })
                }
              >
                <Text style={styles.editButtonText}>Edit</Text>
              </Pressable>
              <Pressable
                testID="delete-product-button"
                disabled={isDeleting}
                style={styles.deleteButton}
                onPress={handleDeleteProduct}
              >
                <Text style={styles.deleteButtonText}>
                  {isDeleting ? '...' : 'Delete'}
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.infoGrid}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Selling Price</Text>
              <Text style={styles.infoValue} testID="detail-selling-price">
                {formatCurrency(product.product.selling_price)}
              </Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Cost Price</Text>
              <View style={styles.costPriceGroup}>
                <Text style={styles.infoValue} testID="detail-cost-price">
                  {showCostPrice
                    ? formatCurrency(product.product.cost_price)
                    : '••••'}
                </Text>
                <Pressable
                  testID="toggle-cost-price-button"
                  style={styles.showButton}
                  onPress={() => setShowCostPrice(prev => !prev)}
                >
                  <Text style={styles.showButtonText}>
                    {showCostPrice ? 'Hide' : 'Show'}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>HSN Code</Text>
              <Text style={styles.infoValue} testID="detail-hsn-code">
                {product.product.hsn_code || '—'}
              </Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>GST Rate</Text>
              <Text style={styles.infoValue} testID="detail-gst-rate">
                {product.product.gst_rate !== null
                  ? `${product.product.gst_rate}%`
                  : '—'}
              </Text>
            </View>

            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Low-Stock Threshold</Text>
              <Text style={styles.infoValue}>
                {product.product.low_stock_level} pcs
              </Text>
            </View>
          </View>
        </View>

        {/* Read-Only Stock Grid */}
        <View style={styles.card}>
          <View style={styles.stockHeaderRow}>
            <Text style={styles.sectionTitle}>Stock Matrix</Text>
            <View style={styles.totalBadge}>
              <Text style={styles.totalBadgeText} testID="detail-total-pieces">
                Total: {totalActivePieces} pcs
                {inactivePieces > 0 ? ` (+${inactivePieces} inactive)` : ''}
              </Text>
            </View>
          </View>

          <View style={styles.legendRow}>
            <View style={[styles.legendChip, styles.cellNormal]}>
              <Text style={styles.legendText}>OK</Text>
            </View>
            <View style={[styles.legendChip, styles.cellLow]}>
              <Text style={styles.legendTextLow}>⚠ Low</Text>
            </View>
            <View style={[styles.legendChip, styles.cellOut]}>
              <Text style={styles.legendTextOut}>✕ Out</Text>
            </View>
            <View style={[styles.legendChip, styles.cellInactive]}>
              <Text style={styles.legendTextInactive}>Inactive</Text>
            </View>
          </View>

          <View style={styles.gridFrame}>
            <View style={styles.fixedColumn}>
              <View style={[styles.headerCell, styles.fixedHeaderCell]}>
                <Text style={styles.headerText}>Colour</Text>
              </View>
              {colours.map(colour => (
                <View key={colour} style={styles.fixedRowCell}>
                  <Text style={styles.colourLabel} numberOfLines={1}>
                    {colour}
                  </Text>
                </View>
              ))}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View>
                <View style={styles.scrollRow}>
                  {sizes.map(size => (
                    <View
                      key={size}
                      style={[styles.headerCell, styles.sizeHeaderCell]}
                    >
                      <Text style={styles.headerText}>{size}</Text>
                    </View>
                  ))}
                </View>

                {colours.map(colour => (
                  <View key={colour} style={styles.scrollRow}>
                    {sizes.map(size => {
                      const variant = variantMap.get(
                        getVariantCellKey(colour, size),
                      );
                      if (!variant) {
                        return (
                          <View
                            key={`${colour}-${size}`}
                            testID={`detail-cell-missing-${colour}-${size}`}
                            style={[styles.stockCell, styles.cellMissing]}
                          >
                            <Text style={styles.missingDash}>–</Text>
                          </View>
                        );
                      }

                      const isInactive = !variant.is_active;
                      const isOut = !isInactive && variant.stock_qty === 0;
                      const isLow =
                        !isInactive &&
                        variant.stock_qty > 0 &&
                        variant.stock_qty <= variant.low_stock_level;

                      const cellStyle = isInactive
                        ? styles.cellInactive
                        : isOut
                          ? styles.cellOut
                          : isLow
                            ? styles.cellLow
                            : styles.cellNormal;

                      const statusLabel = isInactive
                        ? 'Inactive'
                        : isOut
                          ? '✕ Out'
                          : isLow
                            ? '⚠ Low'
                            : 'OK';

                      const statusTextStyle = isInactive
                        ? styles.legendTextInactive
                        : isOut
                          ? styles.legendTextOut
                          : isLow
                            ? styles.legendTextLow
                            : styles.legendText;

                      return (
                        <Pressable
                          key={variant.id}
                          testID={`detail-cell-${colour}-${size}`}
                          style={[styles.stockCell, cellStyle]}
                          onPress={() => {
                            setShowModalCostPrice(false);
                            setSelectedVariant(variant);
                          }}
                        >
                          <Text style={styles.stockQtyText}>
                            {variant.stock_qty}
                          </Text>
                          <Text
                            testID={`detail-cell-status-${colour}-${size}`}
                            style={[styles.statusTag, statusTextStyle]}
                          >
                            {statusLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>

          <Text style={styles.tapHint}>
            Tap any cell to inspect barcode, prices, and print a label.
          </Text>

          <Pressable
            testID="view-stock-movements-button"
            style={styles.movementsButton}
            onPress={() =>
              navigation.navigate('StockMovements', {
                productId: product.product.id,
                productName: product.product.name,
              })
            }
          >
            <Text style={styles.movementsButtonText}>
              View Stock Movements
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Variant Cell Detail Modal */}
      <Modal
        visible={Boolean(selectedVariant)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedVariant(null)}
      >
        <View style={styles.modalBackdrop} testID="variant-detail-modal">
          {selectedVariant ? (
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {selectedVariant.colour} / {selectedVariant.size}
                </Text>
                <View
                  style={[
                    styles.statusPill,
                    selectedVariant.is_active
                      ? styles.statusPillActive
                      : styles.statusPillInactive,
                  ]}
                >
                  <Text
                    style={
                      selectedVariant.is_active
                        ? styles.statusPillActiveText
                        : styles.statusPillInactiveText
                    }
                  >
                    {selectedVariant.is_active ? 'Active' : 'Inactive'}
                  </Text>
                </View>
              </View>

              <View style={styles.infoGrid}>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Barcode</Text>
                  <Text style={styles.infoValue} testID="modal-variant-barcode">
                    {selectedVariant.barcode}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Stock Qty</Text>
                  <Text style={styles.infoValue} testID="modal-variant-stock">
                    {selectedVariant.stock_qty} pcs
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Selling Price</Text>
                  <Text style={styles.infoValue} testID="modal-variant-selling">
                    {formatCurrency(selectedVariant.selling_price)}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Cost Price</Text>
                  <View style={styles.costPriceGroup}>
                    <Text style={styles.infoValue} testID="modal-variant-cost">
                      {showModalCostPrice
                        ? formatCurrency(selectedVariant.cost_price)
                        : '••••'}
                    </Text>
                    <Pressable
                      testID="modal-toggle-cost-button"
                      style={styles.showButton}
                      onPress={() => setShowModalCostPrice(prev => !prev)}
                    >
                      <Text style={styles.showButtonText}>
                        {showModalCostPrice ? 'Hide' : 'Show'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              <View style={styles.modalActions}>
                <Pressable
                  testID="modal-close-button"
                  style={styles.secondaryButton}
                  onPress={() => setSelectedVariant(null)}
                >
                  <Text style={styles.secondaryButtonText}>Close</Text>
                </Pressable>
                <Pressable
                  testID="modal-variant-movements-button"
                  style={styles.secondaryButton}
                  onPress={() => {
                    const variantId = selectedVariant.id;
                    setSelectedVariant(null);
                    navigation.navigate('StockMovements', {
                      productId: product.product.id,
                      productName: product.product.name,
                      variantId,
                    });
                  }}
                >
                  <Text style={styles.secondaryButtonText}>Stock History</Text>
                </Pressable>
                <Pressable
                  testID="print-variant-label-button"
                  disabled={isPrinting}
                  style={styles.primaryButton}
                  onPress={() => handlePrintVariantLabel(selectedVariant)}
                >
                  <Text style={styles.primaryButtonText}>
                    {isPrinting ? 'Printing...' : 'Print label'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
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
    gap: 16,
  },
  centeredContainer: {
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
  stateMessage: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
  },
  rowActions: {
    flexDirection: 'row',
    gap: 10,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  photoBox: {
    height: 160,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  mockPhotoContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 16,
  },
  swatchCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  mockPhotoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  mockPhotoUri: {
    fontSize: 12,
    color: '#64748B',
  },
  noPhotoText: {
    fontSize: 13,
    color: '#64748B',
  },
  colourPillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  colourPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  colourPillSelected: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  colourPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  colourPillTextSelected: {
    color: '#FFFFFF',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  productName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  productSub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  editButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  editButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  headerActionGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  deleteButton: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  deleteButtonText: {
    color: '#B91C1C',
    fontSize: 14,
    fontWeight: '700',
  },
  infoGrid: {
    gap: 10,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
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
  costPriceGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  showButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  showButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  stockHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  totalBadge: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  totalBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  legendChip: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
  },
  legendTextLow: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  legendTextOut: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  legendTextInactive: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  gridFrame: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  fixedColumn: {
    width: COLOUR_COL_WIDTH,
    borderRightWidth: 1,
    borderRightColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  headerCell: {
    height: HEADER_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 10,
    backgroundColor: '#F1F5F9',
    borderBottomWidth: 1,
    borderBottomColor: '#CBD5E1',
  },
  fixedHeaderCell: {
    alignItems: 'flex-start',
  },
  sizeHeaderCell: {
    width: SIZE_COL_WIDTH,
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
  },
  headerText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  fixedRowCell: {
    height: ROW_HEIGHT,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  colourLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  scrollRow: {
    flexDirection: 'row',
  },
  stockCell: {
    width: SIZE_COL_WIDTH,
    height: ROW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
    padding: 6,
  },
  cellNormal: {
    backgroundColor: '#F0FDF4',
  },
  cellLow: {
    backgroundColor: '#FFFBEB',
  },
  cellOut: {
    backgroundColor: '#FEF2F2',
  },
  cellInactive: {
    backgroundColor: '#F1F5F9',
  },
  cellMissing: {
    backgroundColor: '#FFFFFF',
  },
  missingDash: {
    fontSize: 18,
    color: '#94A3B8',
    fontWeight: '600',
  },
  stockQtyText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  statusTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  tapHint: {
    fontSize: 12,
    color: '#64748B',
  },
  movementsButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  movementsButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
    alignItems: 'center',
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
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillActive: {
    backgroundColor: '#DCFCE7',
  },
  statusPillInactive: {
    backgroundColor: '#E2E8F0',
  },
  statusPillActiveText: {
    color: '#166534',
    fontSize: 12,
    fontWeight: '700',
  },
  statusPillInactiveText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
  },
});
