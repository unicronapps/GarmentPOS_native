import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppModal,
  InfoRow,
  Pill,
  Section,
  SelectChip,
  StateView,
} from '../components/ui';
import { RootStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';
import { useProduct } from '../hooks/useProduct';
import { deleteProduct } from '../services/productService';
import { printLabels } from '../services/labelPrinterService';
import { colors, radius, Tone, tones } from '../theme';
import { layout } from '../theme/layout';
import { ProductVariantDetail } from '../types/product';
import { haptics, notifyError, notifySuccess } from '../utils/feedback';
import { formatPrice } from '../utils/format';
import { getVariantCellKey } from '../utils/variantGrid';
import { VariantOtherBarcodesSection } from '../components/product/VariantOtherBarcodesSection';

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

function getStockStatus(variant: ProductVariantDetail): {
  label: string;
  tone: Tone;
} {
  if (!variant.is_active) {
    return { label: 'Inactive', tone: 'neutral' };
  }
  if (variant.stock_qty === 0) {
    return { label: '✕ Out', tone: 'danger' };
  }
  if (variant.stock_qty > 0 && variant.stock_qty <= variant.low_stock_level) {
    return { label: '⚠ Low', tone: 'warning' };
  }
  return { label: 'OK', tone: 'success' };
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

      notifySuccess(
        'Label Queued',
        `Queued ${result.totalLabels} label(s) for ${variant.colour} / ${variant.size} (${variant.barcode}).`,
      );
    } catch (err) {
      notifyError(
        'Print Failed',
        err instanceof Error ? err.message : 'Unable to print labels.',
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
              notifySuccess('Product deleted', product.product.name);
              if (navigation.canGoBack()) {
                navigation.goBack();
              }
            } catch (err) {
              notifyError(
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
      <StateView
        loading
        testID="product-loading"
        message="Loading product details..."
      />
    );
  }

  if (error && !product) {
    return (
      <StateView
        testID="product-error"
        tone="danger"
        icon="cloud-alert-outline"
        title="Unable to Load Product"
        message={error}
        actionTestID="product-retry-button"
        onRetry={refetch}
      />
    );
  }

  if (notFound || !product) {
    return (
      <StateView
        testID="product-not-found"
        icon="magnify-close"
        title="Product Not Found"
        message={`We could not find a product with ID "${productId}".`}
        actionTestID="product-retry-button"
        onRetry={refetch}
      >
        {navigation.canGoBack() ? (
          <Button onPress={() => navigation.goBack()}>Go Back</Button>
        ) : null}
      </StateView>
    );
  }

  const swatchBg =
    SWATCH_COLORS[selectedColour.trim().toLowerCase()] ?? '#CBD5E1';

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={layout.scrollContent}>
        {/* Header Photo + Colour Switcher */}
        <Section>
          <View style={styles.photoBox} testID="product-photo-box">
            {activePhotoUri && isRenderableUri(activePhotoUri) ? (
              <Image
                source={{ uri: activePhotoUri }}
                style={styles.photoImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.photoPlaceholder}>
                <View
                  style={[styles.swatchCircle, { backgroundColor: swatchBg }]}
                />
                <Text variant="titleSmall">
                  {activePhotoUri
                    ? `${selectedColour} Garment Photo`
                    : `No photo for ${selectedColour || 'this colour'}`}
                </Text>
                {activePhotoUri ? (
                  <Text
                    variant="bodySmall"
                    style={layout.muted}
                    numberOfLines={1}
                  >
                    {activePhotoUri.split('/').pop()}
                  </Text>
                ) : null}
              </View>
            )}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={layout.row}>
              {colours.map(colour => (
                <SelectChip
                  key={colour}
                  testID={`detail-colour-chip-${colour}`}
                  selected={
                    colour.trim().toLowerCase() ===
                    selectedColour.trim().toLowerCase()
                  }
                  onPress={() => setSelectedColour(colour)}
                >
                  {colour}
                </SelectChip>
              ))}
            </View>
          </ScrollView>
        </Section>

        {/* Product Info */}
        <Section>
          <View style={layout.rowTop}>
            <View style={layout.flex}>
              <Text
                variant="titleLarge"
                style={layout.bold}
                testID="detail-product-name"
              >
                {product.product.name}
              </Text>
              <Text variant="bodyMedium" style={layout.muted}>
                {[product.product.brand, product.product.category]
                  .filter(Boolean)
                  .join(' • ') || 'Uncategorized'}
              </Text>
            </View>
            <IconButton
              testID="edit-product-button"
              icon="pencil-outline"
              mode="contained-tonal"
              size={20}
              style={styles.iconButton}
              accessibilityLabel="Edit product"
              onPress={() =>
                navigation.navigate('EditProduct', {
                  productId: product.product.id,
                })
              }
            />
            <IconButton
              testID="delete-product-button"
              icon="trash-can-outline"
              mode="contained-tonal"
              size={20}
              iconColor={colors.danger}
              containerColor={colors.dangerContainer}
              style={styles.iconButton}
              accessibilityLabel="Delete product"
              loading={isDeleting}
              disabled={isDeleting}
              onPress={handleDeleteProduct}
            />
          </View>

          <View style={layout.stack}>
            <InfoRow
              label="Selling Price"
              emphasis
              valueTestID="detail-selling-price"
            >
              {formatPrice(product.product.selling_price)}
            </InfoRow>
            <InfoRow label="MRP" valueTestID="detail-mrp">
              {formatPrice(product.product.mrp)}
            </InfoRow>
            <InfoRow label="HSN Code" valueTestID="detail-hsn-code">
              {product.product.hsn_code || '—'}
            </InfoRow>
            <InfoRow label="GST Rate" valueTestID="detail-gst-rate">
              {product.product.gst_rate !== null
                ? `${product.product.gst_rate}%`
                : '—'}
            </InfoRow>
            <InfoRow label="Low-Stock Threshold">
              {product.product.low_stock_level} pcs
            </InfoRow>
          </View>
        </Section>

        {/* Read-Only Stock Grid */}
        <Section
          title="Stock Matrix"
          icon="grid"
          right={
            <Pill tone="primary" testID="detail-total-pieces">
              Total: {totalActivePieces} pcs
              {inactivePieces > 0 ? ` (+${inactivePieces} inactive)` : ''}
            </Pill>
          }
        >
          <View style={layout.wrap}>
            <Pill tone="success">OK</Pill>
            <Pill tone="warning">⚠ Low</Pill>
            <Pill tone="danger">✕ Out</Pill>
            <Pill tone="neutral">Inactive</Pill>
          </View>

          <View style={styles.gridFrame}>
            <View style={styles.fixedColumn}>
              <View style={styles.headerCell}>
                <Text variant="labelLarge">Colour</Text>
              </View>
              {colours.map(colour => (
                <View key={colour} style={styles.fixedRowCell}>
                  <Text
                    variant="titleSmall"
                    style={layout.bold}
                    numberOfLines={2}
                  >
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
                      <Text variant="labelLarge" numberOfLines={1}>
                        {size}
                      </Text>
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
                            style={styles.stockCell}
                          >
                            <Text style={layout.muted}>–</Text>
                          </View>
                        );
                      }

                      const status = getStockStatus(variant);
                      const tone = tones[status.tone];

                      return (
                        <View key={variant.id} style={styles.stockCell}>
                          <Pressable
                            testID={`detail-cell-${colour}-${size}`}
                            accessibilityRole="button"
                            accessibilityLabel={`${colour} ${size}, ${variant.stock_qty} in stock`}
                            style={({ pressed }) => [
                              styles.stockTile,
                              { backgroundColor: tone.container },
                              pressed && styles.pressed,
                            ]}
                            onPress={() => {
                              haptics.tap();
                              setSelectedVariant(variant);
                            }}
                          >
                            <Text
                              variant="titleMedium"
                              style={[
                                layout.amount,
                                { color: tone.foreground },
                              ]}
                            >
                              {variant.stock_qty}
                            </Text>
                            <Text
                              testID={`detail-cell-status-${colour}-${size}`}
                              variant="labelSmall"
                              style={{ color: tone.foreground }}
                            >
                              {status.label}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>

          <Text variant="bodySmall" style={layout.muted}>
            Tap any cell to inspect barcode, prices, and print a label.
          </Text>

          <Button
            testID="view-stock-movements-button"
            mode="contained-tonal"
            icon="history"
            onPress={() =>
              navigation.navigate('StockMovements', {
                productId: product.product.id,
                productName: product.product.name,
              })
            }
          >
            View Stock Movements
          </Button>
        </Section>
      </ScrollView>

      {/* Variant Cell Detail Modal */}
      <AppModal
        visible={Boolean(selectedVariant)}
        onClose={() => setSelectedVariant(null)}
        title={
          selectedVariant
            ? `${selectedVariant.colour} / ${selectedVariant.size}`
            : ''
        }
        testID="variant-detail-modal"
        closeTestID="modal-close-button"
        headerRight={
          selectedVariant ? (
            <Pill tone={selectedVariant.is_active ? 'success' : 'neutral'}>
              {selectedVariant.is_active ? 'Active' : 'Inactive'}
            </Pill>
          ) : null
        }
        scrollable
        footer={
          selectedVariant ? (
            <>
              <Button
                testID="modal-variant-movements-button"
                mode="outlined"
                icon="history"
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
                History
              </Button>
              <Button
                testID="print-variant-label-button"
                mode="contained"
                icon="printer-outline"
                loading={isPrinting}
                disabled={isPrinting}
                onPress={() => handlePrintVariantLabel(selectedVariant)}
              >
                {isPrinting ? 'Printing...' : 'Print label'}
              </Button>
            </>
          ) : null
        }
      >
        {selectedVariant ? (
          <>
            <View style={layout.stack}>
              <InfoRow label="Barcode" valueTestID="modal-variant-barcode">
                {selectedVariant.barcode}
              </InfoRow>
              <InfoRow label="Stock Qty" valueTestID="modal-variant-stock">
                {selectedVariant.stock_qty} pcs
              </InfoRow>
              <InfoRow
                label="Selling Price"
                valueTestID="modal-variant-selling"
              >
                {formatPrice(selectedVariant.selling_price)}
              </InfoRow>
              <InfoRow label="MRP" valueTestID="modal-variant-mrp">
                {formatPrice(selectedVariant.mrp)}
              </InfoRow>
            </View>

            <VariantOtherBarcodesSection
              variantId={selectedVariant.id}
              accessToken={accessToken}
            />
          </>
        ) : null}
      </AppModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  photoBox: {
    height: 220,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  photoImage: { width: '100%', height: '100%' },
  photoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  swatchCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: colors.border,
  },
  iconButton: { margin: 0 },
  gridFrame: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  fixedColumn: {
    width: COLOUR_COL_WIDTH,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  headerCell: {
    height: HEADER_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 10,
    backgroundColor: colors.surfaceMuted,
  },
  sizeHeaderCell: { width: SIZE_COL_WIDTH, alignItems: 'center' },
  fixedRowCell: {
    height: ROW_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  scrollRow: { flexDirection: 'row' },
  stockCell: {
    width: SIZE_COL_WIDTH,
    height: ROW_HEIGHT,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stockTile: {
    width: '100%',
    height: '100%',
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
