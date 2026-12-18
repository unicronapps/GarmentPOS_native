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
import { useVariantGrid } from '../hooks/useVariantGrid';
import { useCatalogOptions } from '../hooks/useCatalogOptions';
import { saveProduct } from '../services/productService';
import { printLabels } from '../services/labelPrinterService';
import {
  PrintableVariantLabel,
  ProductImageRecord,
  ProductVariantRecord,
  SaveProductRequest,
  StockMovementRecord,
} from '../types/product';
import { generateUuid } from '../utils/idAndBarcode';
import { validateProductFields } from '../utils/productValidation';
import {
  FALLBACK_COLOUR,
  FALLBACK_SIZE,
  getVariantCellKey,
  parseNonNegativeInt,
  sanitizeIntegerInput,
} from '../utils/variantGrid';

type Props = NativeStackScreenProps<RootStackParamList, 'AddProduct'>;

const DEFAULT_LOW_STOCK_LEVEL = '3';

export function AddProductScreen({ navigation }: Props) {
  const { tenant, staff, store, accessToken, isRestoring } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;
  const staffId = staff?.id ?? STATIC_STAFF_ID;

  // Product-level UUID generated once on device so save retries remain idempotent
  const productIdRef = useRef<string>(generateUuid());
  const savingLockRef = useRef(false);
  const allowLeaveRef = useRef(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [brandId, setBrandId] = useState<string | null>(null);
  const [hsnCode, setHsnCode] = useState('');
  const [gstRate, setGstRate] = useState('');
  const [mrp, setMrp] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [lowStockLevel, setLowStockLevel] = useState(DEFAULT_LOW_STOCK_LEVEL);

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
    getOrCreateImageId,
    ensureCell,
  } = useVariantGrid({ storeId, mode: 'add' });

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

  useEffect(() => {
    if (totalVariants > 0 && errors.variants) {
      setErrors(prev => ({ ...prev, variants: undefined }));
    }
  }, [totalVariants, errors.variants]);

  const hasUnsavedChanges = useMemo(() => {
    if (
      name.trim() ||
      category.trim() ||
      categoryId ||
      brand.trim() ||
      brandId ||
      hsnCode.trim() ||
      gstRate.trim() ||
      mrp.trim() ||
      sellingPrice.trim() ||
      (lowStockLevel.trim() &&
        lowStockLevel.trim() !== DEFAULT_LOW_STOCK_LEVEL) ||
      selectedSizes.length > 0 ||
      selectedColours.length > 0 ||
      Object.keys(photosByColour).length > 0
    ) {
      return true;
    }

    return Object.values(cells).some(
      cell =>
        cell.disabled ||
        parseNonNegativeInt(cell.quantityText) > 0 ||
        cell.mrpOverride.trim().length > 0 ||
        cell.sellingPriceOverride.trim().length > 0,
    );
  }, [
    name,
    category,
    categoryId,
    brand,
    brandId,
    hsnCode,
    gstRate,
    mrp,
    sellingPrice,
    lowStockLevel,
    selectedSizes,
    selectedColours,
    photosByColour,
    cells,
  ]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', event => {
      if (!hasUnsavedChanges || allowLeaveRef.current) {
        return;
      }

      event.preventDefault();
      Alert.alert(
        'Discard unsaved product?',
        'You have unsaved product details. Leaving now will discard your changes.',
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

  const handleSave = async (shouldPrint: boolean) => {
    if (savingLockRef.current) {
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
      const now = new Date().toISOString();
      const productId = productIdRef.current;
      const trimmedName = name.trim();
      const defaultSellingNum = Number(sellingPrice.trim());
      const defaultMrpNum = mrp.trim() ? Number(mrp.trim()) : null;
      const gstNum = gstRate.trim() ? Number(gstRate.trim()) : null;

      const productImages: ProductImageRecord[] = [];
      for (const colour of effectiveColours) {
        const colourKey = colour.trim().toLowerCase();
        const imageUri = photosByColour[colourKey];
        if (!imageUri) {
          continue;
        }
        productImages.push({
          id: getOrCreateImageId(colourKey),
          product_id: productId,
          colour,
          image_uri: imageUri,
        });
      }

      const variants: ProductVariantRecord[] = [];
      const stockMovements: StockMovementRecord[] = [];
      const qtyByBarcode = new Map<string, number>();

      for (const colour of effectiveColours) {
        for (const size of effectiveSizes) {
          const cell = ensureCell(colour, size);
          if (cell.disabled) {
            continue;
          }

          const qty = parseNonNegativeInt(cell.quantityText);
          qtyByBarcode.set(cell.barcode, qty);
          const resolvedMrp = cell.mrpOverride.trim()
            ? Number(cell.mrpOverride.trim())
            : defaultMrpNum;
          const resolvedSelling = cell.sellingPriceOverride.trim()
            ? Number(cell.sellingPriceOverride.trim())
            : defaultSellingNum;

          variants.push({
            id: cell.variantId,
            product_id: productId,
            store_id: storeId,
            size,
            colour,
            barcode: cell.barcode,
            mrp: resolvedMrp,
            selling_price: resolvedSelling,
            is_active: true,
          });

          if (qty > 0) {
            stockMovements.push({
              id: cell.stockMovementId,
              store_id: storeId,
              variant_id: cell.variantId,
              qty_delta: qty,
              reason: 'purchase',
              created_at: now,
            });
          }
        }
      }

      const request: SaveProductRequest = {
        product: {
          id: productId,
          store_id: storeId,
          name: trimmedName,
          category: category.trim() || null,
          brand: brand.trim() || null,
          category_id: categoryId,
          brand_id: brandId,
          hsn_code: hsnCode.trim() || null,
          gst_rate: gstNum,
          mrp: defaultMrpNum,
          selling_price: defaultSellingNum,
          created_at: now,
        },
        product_images: productImages,
        variants,
        stock_movements: stockMovements,
      };

      const saved = await saveProduct(request, {
        accessToken,
        staffId,
        lowStockLevel: Number(lowStockLevel.trim()),
      });

      let printSummary = '';
      if (shouldPrint) {
        const defaultCopies: Record<string, number> = {};
        const printableLabels: PrintableVariantLabel[] = saved.variants.map(
          variant => {
            const qty = qtyByBarcode.get(variant.barcode) ?? 0;
            defaultCopies[variant.id] = qty;
            return {
              variantId: variant.id,
              productName: saved.product.name,
              size: variant.size,
              colour: variant.colour,
              barcode: variant.barcode,
              sellingPrice: variant.selling_price,
              quantity: qty,
            };
          },
        );
        const printResult = await printLabels(printableLabels, defaultCopies);
        printSummary = printResult.queued
          ? ` Queued ${printResult.totalLabels} label(s) for printing.`
          : ' No labels queued (all quantities are 0).';
      }

      allowLeaveRef.current = true;
      Alert.alert(
        'Product Saved',
        `${saved.product.name} saved with ${saved.variants.length} variant(s).${printSummary}`,
      );
      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (error) {
      setErrors({
        submit:
          error instanceof Error
            ? error.message
            : 'Failed to save product. Please retry.',
      });
    } finally {
      savingLockRef.current = false;
      setIsSaving(false);
    }
  };

  const activeCell = activeCellTarget
    ? cells[getVariantCellKey(activeCellTarget.colour, activeCellTarget.size)]
    : undefined;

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
            <View style={styles.submitErrorBox} testID="submit-error-banner">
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
              onToggle={toggleSize}
              onAddCustom={addCustomSize}
            />
            {selectedSizes.length === 0 ? (
              <Text style={styles.fallbackHint} testID="fallback-size-hint">
                No size selected — using &quot;{FALLBACK_SIZE}&quot;
              </Text>
            ) : null}

            <ChipSelector
              label="Colours"
              options={colourOptions}
              selected={selectedColours}
              placeholder="Add custom colour (e.g. Maroon)"
              testIDPrefix="colours"
              disabled={isSaving}
              onToggle={toggleColour}
              onAddCustom={addCustomColour}
            />
            {selectedColours.length === 0 ? (
              <Text style={styles.fallbackHint} testID="fallback-colour-hint">
                No colour selected — using &quot;{FALLBACK_COLOUR}&quot;
              </Text>
            ) : null}

            <ColourPhotoList
              colours={effectiveColours}
              photosByColour={photosByColour}
              disabled={isSaving}
              onPickPhoto={pickPhoto}
              onRemovePhoto={removePhoto}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Variant Matrix & Stock</Text>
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
              disabled={isSaving}
              onChangeQuantity={changeQuantity}
              onFillAll={fillAll}
              onOpenRowFill={colour => setRowFillColour(colour)}
              onOpenCellMore={(colour, size) =>
                setActiveCellTarget({ colour, size })
              }
            />
          </View>

          <View style={styles.footerActions}>
            <Pressable
              testID="save-product-button"
              disabled={isSaving}
              onPress={() => handleSave(false)}
              style={({ pressed }) => [
                styles.secondarySaveButton,
                pressed && styles.pressed,
                isSaving && styles.disabled,
              ]}
            >
              {isSaving ? (
                <ActivityIndicator color="#1D4ED8" />
              ) : (
                <Text style={styles.secondarySaveText}>Save</Text>
              )}
            </Pressable>

            <Pressable
              testID="save-and-print-button"
              disabled={isSaving}
              onPress={() => handleSave(true)}
              style={({ pressed }) => [
                styles.primarySaveButton,
                pressed && styles.pressed,
                isSaving && styles.disabled,
              ]}
            >
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primarySaveText}>
                  Save and print labels
                </Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <VariantCellModal
        visible={Boolean(activeCellTarget)}
        colour={activeCellTarget?.colour ?? ''}
        size={activeCellTarget?.size ?? ''}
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
          setErrors(prev =>
            prev.variants ? { ...prev, variants: undefined } : prev,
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
  fallbackHint: {
    fontSize: 12,
    color: '#64748B',
    fontStyle: 'italic',
  },
  footerActions: {
    flexDirection: 'row',
    gap: 10,
  },
  secondarySaveButton: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderColor: '#1D4ED8',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondarySaveText: {
    color: '#1D4ED8',
    fontSize: 15,
    fontWeight: '700',
  },
  primarySaveButton: {
    flex: 1.5,
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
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
    opacity: 0.6,
  },
});
