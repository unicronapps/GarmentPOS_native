import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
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
        `${value} still has ${activeStockSum} unit(s) in stock. Removing it will set those variants inactive (is_active = false) while keeping their barcodes and stock history.`,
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
      return;
    }

    savingLockRef.current = true;
    setIsSaving(true);
    setErrors({});

    try {
      await updateProduct(diffResult.payload, {
        accessToken,
        apiPayload: diffResult.apiPayload,
      });
      allowLeaveRef.current = true;
      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (err) {
      setErrors({
        submit:
          err instanceof Error
            ? err.message
            : 'Unable to save product changes. Please retry.',
      });
    } finally {
      savingLockRef.current = false;
      setIsSaving(false);
    }
  };

  if (loading && !product) {
    return (
      <SafeAreaView style={styles.centeredContainer} testID="edit-loading">
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.stateMessage}>Loading product for editing...</Text>
      </SafeAreaView>
    );
  }

  if (error && !product) {
    return (
      <SafeAreaView style={styles.centeredContainer} testID="edit-error">
        <Text style={styles.errorTitle}>Unable to Load Product</Text>
        <Text style={styles.stateMessage}>{error}</Text>
        <Pressable
          testID="edit-retry-button"
          style={styles.primarySaveButton}
          onPress={refetch}
        >
          <Text style={styles.primarySaveText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (notFound || !product) {
    return (
      <SafeAreaView style={styles.centeredContainer} testID="edit-not-found">
        <Text style={styles.errorTitle}>Product Not Found</Text>
        <Text style={styles.stateMessage}>
          We could not find product &quot;{productId}&quot;.
        </Text>
      </SafeAreaView>
    );
  }

  const activeCell = activeCellTarget
    ? cells[getVariantCellKey(activeCellTarget.colour, activeCellTarget.size)]
    : undefined;

  const isSaveDisabled = isSaving || !hasUnsavedChanges;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 80}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {errors.submit ? (
            <View style={styles.submitErrorBox} testID="edit-submit-error">
              <Text style={styles.errorText}>{errors.submit}</Text>
            </View>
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

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Sizes & Colours</Text>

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
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Variants & Stock</Text>
            <Text style={styles.helperNote}>
              Existing stock is read-only. Add new sizes or colours to record
              opening purchase stock, or tap More to adjust price / status.
            </Text>
            {errors.variants ? (
              <Text testID="error-variants" style={styles.errorText}>
                {errors.variants}
              </Text>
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
                <Text style={styles.deactivatedTitle}>
                  Deactivated Variants (is_active = false)
                </Text>
                {deactivatedExistingVariants.map(variant => (
                  <View key={variant.id} style={styles.deactivatedRow}>
                    <View style={styles.flex}>
                      <Text style={styles.deactivatedLabel}>
                        {variant.colour} / {variant.size} • {variant.stock_qty}{' '}
                        pcs
                      </Text>
                      <Text style={styles.deactivatedBarcode}>
                        Barcode: {variant.barcode}
                      </Text>
                    </View>
                    <Pressable
                      testID={`reactivate-${variant.colour}-${variant.size}`}
                      style={styles.reactivateButton}
                      onPress={() =>
                        handleReactivateVariant(variant.colour, variant.size)
                      }
                    >
                      <Text style={styles.reactivateText}>Reactivate</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          <Pressable
            testID="edit-save-button"
            disabled={isSaveDisabled}
            onPress={handleSave}
            style={({ pressed }) => [
              styles.primarySaveButton,
              pressed && styles.pressed,
              isSaveDisabled && styles.disabled,
            ]}
          >
            {isSaving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primarySaveText}>
                {hasUnsavedChanges ? 'Save Changes' : 'No Changes to Save'}
              </Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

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
    paddingBottom: 36,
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  helperNote: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '500',
  },
  submitErrorBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  deactivatedBox: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  deactivatedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  deactivatedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  deactivatedLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  deactivatedBarcode: {
    fontSize: 11,
    color: '#64748B',
  },
  reactivateButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  reactivateText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
  },
  primarySaveButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primarySaveText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
});
