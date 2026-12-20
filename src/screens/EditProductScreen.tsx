import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Text } from 'react-native-paper';
import { KeyboardScreen, Notice, Section, StateView } from '../components/ui';
import { STATIC_STAFF_ID, STATIC_STORE_ID } from '../config/api';
import { RootStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';
import { ChipSelector } from '../components/product/ChipSelector';
import { ColourPhotoList } from '../components/product/ColourPhotoList';
import {
  ProductFormErrors,
  ProductFormFields,
} from '../components/product/ProductFormFields';
import { VariantGrid } from '../components/product/VariantGrid';
import { VariantCellModal } from '../components/product/VariantCellModal';
import { RowFillModal } from '../components/product/RowFillModal';
import { useProduct } from '../hooks/useProduct';
import { useVariantGrid } from '../hooks/useVariantGrid';
import { useCatalogOptions } from '../hooks/useCatalogOptions';
import { updateProduct } from '../services/productService';
import { colors } from '../theme';
import { layout } from '../theme/layout';
import { notifyError, notifySuccess } from '../utils/feedback';
import { computeProductUpdateDiff } from '../utils/productDiff';
import { validateProductFields } from '../utils/productValidation';
import {
  FALLBACK_COLOUR,
  FALLBACK_SIZE,
  getVariantCellKey,
  sanitizeIntegerInput,
} from '../utils/variantGrid';

type Props = NativeStackScreenProps<RootStackParamList, 'EditProduct'>;

export function EditProductScreen({ navigation, route }: Props) {
  const { productId } = route.params;
  const { tenant, staff, store, accessToken, isRestoring } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;
  const staffId = staff?.id ?? STATIC_STAFF_ID;

  const { product, loading, error, notFound, refetch } = useProduct(productId);

  const savingLockRef = useRef(false);
  const allowLeaveRef = useRef(false);
  const prefilledIdRef = useRef<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [brandId, setBrandId] = useState<string | null>(null);
  const [hsnCode, setHsnCode] = useState('');
  const [gstRate, setGstRate] = useState('');
  const [mrp, setMrp] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [lowStockLevel, setLowStockLevel] = useState('2');

  const {
    sizeOptions,
    selectedSizes,
    colourOptions,
    selectedColours,
    photosByColour,
    effectiveSizes,
    effectiveColours,
    cells,
    totalVariants,
    totalPieces,
    toggleSize,
    toggleColour,
    addCustomSize,
    addCustomColour,
    pickPhoto,
    removePhoto,
    getUploadedPhotoUrl,
    changeQuantity,
    fillAll,
    applyRowFill,
    updateCellMore,
    setExistingVariantsActiveForDimension,
    hydrateFromProduct,
    getOrCreateImageId,
  } = useVariantGrid({ storeId, mode: 'edit' });

  const {
    categories,
    brands,
    loading: catalogLoading,
    error: catalogError,
    reload: reloadCatalog,
  } = useCatalogOptions({ storeId, accessToken, isRestoring });

  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [isSaving, setIsSaving] = useState(false);

  const [activeCellTarget, setActiveCellTarget] = useState<{
    colour: string;
    size: string;
  } | null>(null);
  const [rowFillColour, setRowFillColour] = useState<string | null>(null);

  // Prefill form and variant grid once fetched product arrives
  useEffect(() => {
    if (!product || prefilledIdRef.current === product.product.id) {
      return;
    }
    prefilledIdRef.current = product.product.id;

    setName(product.product.name);
    setCategory(product.product.category ?? '');
    setCategoryId(product.product.category_id ?? null);
    setBrand(product.product.brand ?? '');
    setBrandId(product.product.brand_id ?? null);
    setHsnCode(product.product.hsn_code ?? '');
    setGstRate(
      product.product.gst_rate !== null ? String(product.product.gst_rate) : '',
    );
    setMrp(
      product.product.mrp !== null ? String(product.product.mrp) : '',
    );
    setSellingPrice(String(product.product.selling_price));
    setLowStockLevel(String(product.product.low_stock_level));
    hydrateFromProduct(product);
  }, [product, hydrateFromProduct]);

  useEffect(() => {
    if (totalVariants > 0 && errors.variants) {
      setErrors(prev => ({ ...prev, variants: undefined }));
    }
  }, [totalVariants, errors.variants]);

  const diffResult = useMemo(() => {
    if (!product) {
      return null;
    }
    return computeProductUpdateDiff(product, {
      name,
      category,
      brand,
      categoryId,
      brandId,
      hsnCode,
      gstRate,
      mrp,
      sellingPrice,
      lowStockLevel,
      effectiveColours,
      effectiveSizes,
      photosByColour,
      cells,
      getOrCreateImageId,
      staffId,
    });
  }, [
    product,
    name,
    category,
    brand,
    categoryId,
    brandId,
    hsnCode,
    gstRate,
    mrp,
    sellingPrice,
    lowStockLevel,
    effectiveColours,
    effectiveSizes,
    photosByColour,
    cells,
    getOrCreateImageId,
    staffId,
  ]);

  const hasUnsavedChanges = Boolean(diffResult?.hasChanges);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', event => {
      if (!hasUnsavedChanges || allowLeaveRef.current) {
        return;
      }

      event.preventDefault();
      Alert.alert(
        'Discard unsaved changes?',
        'You have unsaved edits to this product. Are you sure you want to leave?',
        [
          { text: 'Keep Editing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              allowLeaveRef.current = true;
              navigation.dispatch(event.data.action);
            },
          },
        ],
      );
    });

    return unsubscribe;
  }, [navigation, hasUnsavedChanges]);

  const deactivatedExistingVariants = useMemo(() => {
    if (!product) {
      return [];
    }
    return product.variants.filter(variant => {
      const cell = cells[getVariantCellKey(variant.colour, variant.size)];
      return cell ? cell.disabled : !variant.is_active;
    });
  }, [product, cells]);

  const handleToggleDimension = (
    dimension: 'size' | 'colour',
    value: string,
  ) => {
    const normalized = value.trim().toLowerCase();
    const currentlySelected = (
      dimension === 'size' ? selectedSizes : selectedColours
    ).some(item => item.trim().toLowerCase() === normalized);

    const toggleFn = dimension === 'size' ? toggleSize : toggleColour;

    if (!currentlySelected) {
      toggleFn(value);
      setExistingVariantsActiveForDimension(dimension, value, true);
      return;
    }

    // Check if this chip belongs to existing saved variants
    const matchingExisting = (product?.variants ?? []).filter(v =>
      dimension === 'size'
        ? v.size.trim().toLowerCase() === normalized
        : v.colour.trim().toLowerCase() === normalized,
    );

    if (matchingExisting.length === 0) {
      toggleFn(value);
      return;
    }

    const activeStockSum = matchingExisting.reduce((sum, v) => {
      const cell = cells[getVariantCellKey(v.colour, v.size)];
      const isDisabled = cell ? cell.disabled : !v.is_active;
      return isDisabled ? sum : sum + v.stock_qty;
    }, 0);

    const applyDeactivation = () => {
      toggleFn(value);
      setExistingVariantsActiveForDimension(dimension, value, false);
    };

    if (activeStockSum > 0) {
      Alert.alert(
        `Deactivate ${value}?`,
        `${value} still has ${activeStockSum} unit(s) in stock. Removing it will make those variants inactive while keeping their barcodes and stock history.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Deactivate',
            style: 'destructive',
            onPress: applyDeactivation,
          },
        ],
      );
    } else {
      applyDeactivation();
    }
  };

  const handleReactivateVariant = (colour: string, size: string) => {
    const cNorm = colour.trim().toLowerCase();
    const sNorm = size.trim().toLowerCase();

    if (
      cNorm !== FALLBACK_COLOUR.toLowerCase() &&
      !selectedColours.some(c => c.trim().toLowerCase() === cNorm)
    ) {
      toggleColour(colour);
    }
    if (
      sNorm !== FALLBACK_SIZE.toLowerCase() &&
      !selectedSizes.some(s => s.trim().toLowerCase() === sNorm)
    ) {
      toggleSize(size);
    }

    const cell = cells[getVariantCellKey(colour, size)];
    updateCellMore(colour, size, {
      disabled: false,
      mrpOverride: cell?.mrpOverride ?? '',
      sellingPriceOverride: cell?.sellingPriceOverride ?? '',
    });
  };

  const handleSave = async () => {
    if (savingLockRef.current || !product || !diffResult || !diffResult.hasChanges) {
      return;
    }

    const validationErrors = validateProductFields({
      name,
      sellingPrice,
      mrp,
      gstRate,
      lowStockLevel,
      validateLowStock: true,
      totalVariants,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      notifyError('Check product details', Object.values(validationErrors)[0]);
      return;
    }

    savingLockRef.current = true;
    setIsSaving(true);
    setErrors({});

    try {
      const { payload, apiPayload } = diffResult;
      const images = await Promise.all(
        apiPayload.images.map(async image => ({
          ...image,
          url: await getUploadedPhotoUrl(image.url, accessToken),
        })),
      );
      const upsertedImages =
        payload.product_images_upserted &&
        (await Promise.all(
          payload.product_images_upserted.map(async image => ({
            ...image,
            image_uri: await getUploadedPhotoUrl(image.image_uri, accessToken),
          })),
        ));

      await updateProduct(
        {
          ...payload,
          ...(upsertedImages
            ? { product_images_upserted: upsertedImages }
            : {}),
        },
        { accessToken, apiPayload: { ...apiPayload, images } },
      );
      allowLeaveRef.current = true;
      notifySuccess('Changes saved', name.trim());
      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to save product changes. Please retry.';
      setErrors({ submit: message });
      notifyError('Changes not saved', message);
    } finally {
      savingLockRef.current = false;
      setIsSaving(false);
    }
  };

  if (loading && !product) {
    return (
      <StateView
        loading
        testID="edit-loading"
        message="Loading product for editing..."
      />
    );
  }

  if (error && !product) {
    return (
      <StateView
        testID="edit-error"
        tone="danger"
        icon="cloud-alert-outline"
        title="Unable to Load Product"
        message={error}
        actionTestID="edit-retry-button"
        onRetry={refetch}
      />
    );
  }

  if (notFound || !product) {
    return (
      <StateView
        testID="edit-not-found"
        icon="magnify-close"
        title="Product Not Found"
        message={`We could not find product "${productId}".`}
      />
    );
  }

  const activeCell = activeCellTarget
    ? cells[getVariantCellKey(activeCellTarget.colour, activeCellTarget.size)]
    : undefined;

  const isSaveDisabled = isSaving || !hasUnsavedChanges;

  return (
    <KeyboardScreen
      footer={
        <Button
          testID="edit-save-button"
          mode="contained"
          icon="content-save-outline"
          style={layout.flex}
          contentStyle={styles.saveContent}
          loading={isSaving}
          disabled={isSaveDisabled}
          onPress={handleSave}
        >
          {hasUnsavedChanges ? 'Save Changes' : 'No Changes to Save'}
        </Button>
      }
      modals={
        <>
          <VariantCellModal
            visible={Boolean(activeCellTarget)}
            colour={activeCellTarget?.colour ?? ''}
            size={activeCellTarget?.size ?? ''}
            variantId={activeCell?.variantId}
            accessToken={accessToken}
            isExisting={activeCell?.isExisting ?? false}
            existingStockQty={activeCell?.existingStockQty ?? 0}
            disabled={activeCell?.disabled ?? false}
            mrpOverride={activeCell?.mrpOverride ?? ''}
            sellingPriceOverride={activeCell?.sellingPriceOverride ?? ''}
            defaultMrp={mrp}
            defaultSellingPrice={sellingPrice}
            onClose={() => setActiveCellTarget(null)}
            onSave={updates => {
              if (!activeCellTarget) {
                return;
              }
              updateCellMore(
                activeCellTarget.colour,
                activeCellTarget.size,
                updates,
              );
              setActiveCellTarget(null);
            }}
          />

          <RowFillModal
            visible={Boolean(rowFillColour)}
            colour={rowFillColour ?? ''}
            onClose={() => setRowFillColour(null)}
            onApply={qtyText => {
              if (rowFillColour) {
                applyRowFill(rowFillColour, qtyText);
              }
              setRowFillColour(null);
            }}
          />
        </>
      }
    >
      {errors.submit ? (
        <Notice tone="danger" testID="edit-submit-error">
          {errors.submit}
        </Notice>
      ) : null}

      <ProductFormFields
        name={name}
        category={category}
        brand={brand}
        categoryId={categoryId}
        brandId={brandId}
        categories={categories}
        brands={brands}
        catalogLoading={catalogLoading}
        catalogError={catalogError}
        hsnCode={hsnCode}
        gstRate={gstRate}
        mrp={mrp}
        sellingPrice={sellingPrice}
        lowStockLevel={lowStockLevel}
        showLowStockLevel
        errors={errors}
        disabled={isSaving}
        onChangeName={text => {
          setName(text);
          if (errors.name) {
            setErrors(prev => ({ ...prev, name: undefined }));
          }
        }}
        onSelectCategory={item => {
          setCategory(item?.name ?? '');
          setCategoryId(item?.id ?? null);
        }}
        onSelectBrand={item => {
          setBrand(item?.name ?? '');
          setBrandId(item?.id ?? null);
        }}
        onRetryCatalog={reloadCatalog}
        onChangeHsnCode={setHsnCode}
        onChangeGstRate={text => {
          setGstRate(text);
          if (errors.gstRate) {
            setErrors(prev => ({ ...prev, gstRate: undefined }));
          }
        }}
        onChangeMrp={text => {
          setMrp(text);
          if (errors.mrp) {
            setErrors(prev => ({ ...prev, mrp: undefined }));
          }
        }}
        onChangeSellingPrice={text => {
          setSellingPrice(text);
          if (errors.sellingPrice) {
            setErrors(prev => ({ ...prev, sellingPrice: undefined }));
          }
        }}
        onChangeLowStockLevel={text => {
          setLowStockLevel(sanitizeIntegerInput(text));
          if (errors.lowStockLevel) {
            setErrors(prev => ({ ...prev, lowStockLevel: undefined }));
          }
        }}
      />

      <Section title="Sizes & Colours" icon="palette-outline">
        <ChipSelector
          label="Sizes"
          options={sizeOptions}
          selected={selectedSizes}
          placeholder="Add custom size (e.g. 3XL)"
          testIDPrefix="sizes"
          disabled={isSaving}
          onToggle={val => handleToggleDimension('size', val)}
          onAddCustom={addCustomSize}
        />

        <ChipSelector
          label="Colours"
          options={colourOptions}
          selected={selectedColours}
          placeholder="Add custom colour (e.g. Maroon)"
          testIDPrefix="colours"
          disabled={isSaving}
          onToggle={val => handleToggleDimension('colour', val)}
          onAddCustom={addCustomColour}
        />

        <ColourPhotoList
          colours={effectiveColours}
          photosByColour={photosByColour}
          disabled={isSaving}
          onPickPhoto={pickPhoto}
          onRemovePhoto={removePhoto}
        />
      </Section>

      <Section title="Variants & Stock" icon="grid">
        <Notice tone="primary">
          Existing stock is read-only. Add new sizes or colours to record
          opening purchase stock, or tap More to adjust price / status.
        </Notice>
        {errors.variants ? (
          <Notice tone="danger" textTestID="error-variants">
            {errors.variants}
          </Notice>
        ) : null}

        <VariantGrid
          colours={effectiveColours}
          sizes={effectiveSizes}
          cells={cells}
          totalVariants={totalVariants}
          totalPieces={totalPieces}
          editMode
          disabled={isSaving}
          onChangeQuantity={changeQuantity}
          onFillAll={fillAll}
          onOpenRowFill={colour => setRowFillColour(colour)}
          onOpenCellMore={(colour, size) =>
            setActiveCellTarget({ colour, size })
          }
        />

        {deactivatedExistingVariants.length > 0 ? (
          <View
            style={styles.deactivatedBox}
            testID="deactivated-variants-section"
          >
            <Text variant="titleSmall" style={styles.deactivatedTitle}>
              Deactivated Variants
            </Text>
            {deactivatedExistingVariants.map(variant => (
              <View key={variant.id} style={layout.row}>
                <View style={layout.flex}>
                  <Text variant="bodyMedium" style={layout.bold}>
                    {variant.colour} / {variant.size} • {variant.stock_qty} pcs
                  </Text>
                  <Text variant="bodySmall" style={layout.secondary}>
                    Barcode: {variant.barcode}
                  </Text>
                </View>
                <Button
                  testID={`reactivate-${variant.colour}-${variant.size}`}
                  mode="contained-tonal"
                  compact
                  onPress={() =>
                    handleReactivateVariant(variant.colour, variant.size)
                  }
                >
                  Reactivate
                </Button>
              </View>
            ))}
          </View>
        ) : null}
      </Section>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  saveContent: { height: 46 },
  deactivatedBox: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.dangerContainer,
  },
  deactivatedTitle: { fontWeight: '700', color: colors.onDangerContainer },
});
