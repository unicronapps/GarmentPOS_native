import React, { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Icon, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VariantOtherBarcodesSection } from '../components/product/VariantOtherBarcodesSection';
import { InfoRow, Pill, Section, StateView, StatTile } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useProduct } from '../hooks/useProduct';
import { RootStackParamList } from '../navigation/types';
import { printLabels } from '../services/labelPrinterService';
import { colors, radius } from '../theme';
import { layout } from '../theme/layout';
import { notifyError, notifySuccess } from '../utils/feedback';
import { formatPrice } from '../utils/format';

type Props = NativeStackScreenProps<
  RootStackParamList,
  'BarcodeVariantDetails'
>;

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
      notifySuccess(
        'Print Queued',
        `Queued ${res.totalLabels} label(s) for ${variantInfo.colour} / ${variantInfo.size} (${variantInfo.barcode}).`,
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

  if (loading && !variantInfo) {
    return (
      <StateView
        loading
        testID="scanned-variant-loading"
        message="Loading scanned variant..."
      />
    );
  }

  if (error && !variantInfo) {
    return (
      <StateView
        testID="scanned-variant-error"
        tone="danger"
        icon="cloud-alert-outline"
        title="Unable to Load Variant"
        message={error}
        actionTestID="scanned-variant-retry"
        onRetry={refetch}
      />
    );
  }

  if ((notFound && !variantInfo) || !variantInfo) {
    return (
      <StateView
        testID="scanned-variant-not-found"
        icon="magnify-close"
        title="Variant Not Found"
        message="We could not find details for this barcode variant."
      />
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
  const statusTone = !variantInfo.isActive
    ? 'neutral'
    : isOut
      ? 'danger'
      : isLow
        ? 'warning'
        : 'success';

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={layout.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Colour Photo (only this variant's colour) */}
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
            <Icon
              source="image-off-outline"
              size={32}
              color={colors.textMuted}
            />
            <Text variant="bodyMedium" style={layout.muted}>
              {loading
                ? `Loading ${variantInfo.colour} photo...`
                : `No photo for ${variantInfo.colour}`}
            </Text>
          </View>
        )}

        {/* Focused Variant Summary Card */}
        <Section>
          <View style={layout.rowTop}>
            <View style={layout.flex}>
              <Text
                variant="titleLarge"
                style={layout.bold}
                testID="scanned-variant-product-name"
              >
                {variantInfo.productName}
              </Text>
              <Text variant="bodyMedium" style={layout.muted}>
                {[variantInfo.brand, variantInfo.category]
                  .filter(Boolean)
                  .join(' • ') || 'Garment Variant'}
              </Text>
            </View>
            <Pill tone={statusTone} testID="scanned-variant-status">
              {statusLabel}
            </Pill>
          </View>

          <View style={layout.row}>
            <StatTile label="Colour" valueTestID="scanned-variant-colour">
              {variantInfo.colour}
            </StatTile>
            <StatTile label="Size" valueTestID="scanned-variant-size">
              {variantInfo.size}
            </StatTile>
            <StatTile
              label="Stock"
              tone={statusTone}
              valueTestID="scanned-variant-stock"
            >
              {variantInfo.stockQty} pcs
            </StatTile>
          </View>

          <View style={layout.stack}>
            <InfoRow
              label="Selling Price"
              emphasis
              valueTestID="scanned-variant-selling-price"
            >
              {formatPrice(variantInfo.sellingPrice)}
            </InfoRow>
            <InfoRow label="MRP" valueTestID="scanned-variant-mrp">
              {formatPrice(variantInfo.mrp)}
            </InfoRow>
            <InfoRow label="Barcode" valueTestID="scanned-variant-barcode">
              {variantInfo.barcode}
            </InfoRow>
            {variantInfo.hsnCode ? (
              <InfoRow label="HSN Code">{variantInfo.hsnCode}</InfoRow>
            ) : null}
            {variantInfo.gstRate !== null ? (
              <InfoRow label="GST Rate">{variantInfo.gstRate}%</InfoRow>
            ) : null}
          </View>

          <View style={layout.row}>
            <Button
              testID="scanned-variant-movements-button"
              mode="outlined"
              icon="history"
              compact
              style={layout.flex}
              onPress={() =>
                navigation.navigate('StockMovements', {
                  productId,
                  productName: variantInfo.productName,
                  variantId: variantInfo.id,
                })
              }
            >
              Stock History
            </Button>
            <Button
              testID="scanned-variant-print-button"
              mode="contained-tonal"
              icon="printer-outline"
              compact
              style={layout.flex}
              loading={isPrinting}
              disabled={isPrinting}
              onPress={handlePrintLabel}
            >
              {isPrinting ? 'Printing...' : 'Print Label'}
            </Button>
          </View>

          <VariantOtherBarcodesSection
            variantId={variantInfo.id}
            accessToken={accessToken}
          />
        </Section>

        <Button
          testID="see-other-variants-button"
          mode="contained"
          icon="grid"
          contentStyle={styles.primaryContent}
          onPress={() => navigation.navigate('ProductDetails', { productId })}
        >
          See other sizes and colour stock
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroPhoto: {
    width: '100%',
    height: 260,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  photoPlaceholder: {
    height: 140,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.surface,
  },
  primaryContent: { height: 48 },
});
