import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text, TouchableRipple } from 'react-native-paper';
import { colors } from '../../theme';
import { layout } from '../../theme/layout';
import {
  BrandRecord,
  CatalogItem,
  CatalogKind,
  CategoryRecord,
} from '../../types/catalog';
import { haptics } from '../../utils/feedback';
import { FormField, Section } from '../ui';
import { CatalogPickerModal } from './CatalogPickerModal';

export interface ProductFormErrors {
  name?: string;
  mrp?: string;
  sellingPrice?: string;
  gstRate?: string;
  lowStockLevel?: string;
  variants?: string;
  submit?: string;
}

interface ProductFormFieldsProps {
  name: string;
  category: string;
  brand: string;
  categoryId?: string | null;
  brandId?: string | null;
  categories?: CategoryRecord[];
  brands?: BrandRecord[];
  catalogLoading?: boolean;
  catalogError?: string | null;
  hsnCode: string;
  gstRate: string;
  mrp: string;
  sellingPrice: string;
  lowStockLevel?: string;
  showLowStockLevel?: boolean;
  errors: ProductFormErrors;
  disabled?: boolean;
  onChangeName: (value: string) => void;
  onChangeCategory?: (value: string) => void;
  onChangeBrand?: (value: string) => void;
  onSelectCategory?: (item: CatalogItem | null) => void;
  onSelectBrand?: (item: CatalogItem | null) => void;
  onRetryCatalog?: () => void;
  onChangeHsnCode: (value: string) => void;
  onChangeGstRate: (value: string) => void;
  onChangeMrp: (value: string) => void;
  onChangeSellingPrice: (value: string) => void;
  onChangeLowStockLevel?: (value: string) => void;
}

/** Field-shaped button that opens the catalog picker. */
function CatalogSelector({
  kind,
  label,
  value,
  disabled,
  onOpen,
  onClear,
}: {
  kind: 'category' | 'brand';
  label: string;
  value: string;
  disabled: boolean;
  onOpen: () => void;
  onClear: () => void;
}) {
  return (
    <View style={styles.selector}>
      <TouchableRipple
        testID={`product-${kind}-selector`}
        borderless
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || 'not selected'}`}
        style={styles.selectorTouch}
        onPress={() => {
          haptics.tap();
          onOpen();
        }}
      >
        <View style={styles.selectorContent}>
          <View style={layout.flex}>
            <Text variant="labelSmall" style={layout.muted}>
              {label}
            </Text>
            <Text
              variant="bodyLarge"
              numberOfLines={1}
              style={value ? null : layout.muted}
            >
              {value || 'Select'}
            </Text>
          </View>
          {value ? null : (
            <Icon source="menu-down" size={22} color={colors.textSecondary} />
          )}
        </View>
      </TouchableRipple>
      {value ? (
        <IconButton
          testID={`product-${kind}-clear`}
          icon="close-circle"
          size={18}
          iconColor={colors.textMuted}
          style={styles.clear}
          accessibilityLabel={`Clear ${kind}`}
          disabled={disabled}
          onPress={onClear}
        />
      ) : null}
    </View>
  );
}

export function ProductFormFields({
  name,
  category,
  brand,
  categoryId = null,
  brandId = null,
  categories = [],
  brands = [],
  catalogLoading = false,
  catalogError = null,
  hsnCode,
  gstRate,
  mrp,
  sellingPrice,
  lowStockLevel = '3',
  showLowStockLevel = false,
  errors,
  disabled = false,
  onChangeName,
  onChangeCategory,
  onChangeBrand,
  onSelectCategory,
  onSelectBrand,
  onRetryCatalog,
  onChangeHsnCode,
  onChangeGstRate,
  onChangeMrp,
  onChangeSellingPrice,
  onChangeLowStockLevel,
}: ProductFormFieldsProps) {
  const [pickerKind, setPickerKind] = useState<CatalogKind | null>(null);

  const displayCategory =
    (categoryId ? categories.find(c => c.id === categoryId)?.name : undefined) ??
    category;
  const displayBrand =
    (brandId ? brands.find(b => b.id === brandId)?.name : undefined) ?? brand;

  return (
    <>
      <Section title="Product Details" icon="tshirt-crew-outline">
        <FormField
          testID="product-name-input"
          label="Product Name *"
          error={errors.name}
          errorTestID="error-name"
          value={name}
          onChangeText={onChangeName}
          placeholder="e.g. Cotton Slim Fit Shirt"
          editable={!disabled}
        />

        <View style={layout.rowTop}>
          {onSelectCategory ? (
            <CatalogSelector
              kind="category"
              label="Category"
              value={displayCategory}
              disabled={disabled}
              onOpen={() => setPickerKind('categories')}
              onClear={() => onSelectCategory(null)}
            />
          ) : (
            <FormField
              testID="product-category-input"
              label="Category"
              style={layout.flex}
              value={category}
              onChangeText={onChangeCategory}
              placeholder="e.g. Shirts"
              editable={!disabled}
            />
          )}
          {onSelectBrand ? (
            <CatalogSelector
              kind="brand"
              label="Brand"
              value={displayBrand}
              disabled={disabled}
              onOpen={() => setPickerKind('brands')}
              onClear={() => onSelectBrand(null)}
            />
          ) : (
            <FormField
              testID="product-brand-input"
              label="Brand"
              style={layout.flex}
              value={brand}
              onChangeText={onChangeBrand}
              placeholder="e.g. Raymond"
              editable={!disabled}
            />
          )}
        </View>

        <View style={layout.rowTop}>
          <FormField
            testID="product-hsn-input"
            label="HSN Code"
            style={layout.flex}
            value={hsnCode}
            onChangeText={onChangeHsnCode}
            placeholder="e.g. 6205"
            keyboardType="number-pad"
            editable={!disabled}
          />
          <FormField
            testID="product-gst-input"
            label="GST Rate"
            suffix="%"
            style={layout.flex}
            error={errors.gstRate}
            errorTestID="error-gst"
            value={gstRate}
            onChangeText={onChangeGstRate}
            placeholder="5 or 12"
            keyboardType="decimal-pad"
            editable={!disabled}
          />
        </View>
      </Section>

      <Section title="Default Pricing" icon="currency-inr">
        <View style={layout.rowTop}>
          <FormField
            testID="product-mrp-input"
            label="MRP"
            prefix="₹"
            style={layout.flex}
            error={errors.mrp}
            errorTestID="error-mrp"
            value={mrp}
            onChangeText={onChangeMrp}
            placeholder="0.00"
            keyboardType="decimal-pad"
            editable={!disabled}
          />
          <FormField
            testID="product-selling-input"
            label="Selling Price *"
            prefix="₹"
            style={layout.flex}
            error={errors.sellingPrice}
            errorTestID="error-selling-price"
            value={sellingPrice}
            onChangeText={onChangeSellingPrice}
            placeholder="0.00"
            keyboardType="decimal-pad"
            editable={!disabled}
          />
        </View>

        {showLowStockLevel ? (
          <FormField
            testID="product-low-stock-input"
            label="Low-Stock Alert Level"
            suffix="pcs"
            error={errors.lowStockLevel}
            errorTestID="error-low-stock"
            value={lowStockLevel}
            onChangeText={onChangeLowStockLevel}
            placeholder="e.g. 3"
            keyboardType="number-pad"
            editable={!disabled}
          />
        ) : null}
      </Section>

      {pickerKind ? (
        <CatalogPickerModal
          visible
          kind={pickerKind}
          items={pickerKind === 'categories' ? categories : brands}
          selectedId={pickerKind === 'categories' ? categoryId : brandId}
          selectedName={
            pickerKind === 'categories' ? displayCategory : displayBrand
          }
          loading={catalogLoading}
          error={catalogError}
          onSelect={item => {
            if (pickerKind === 'categories') {
              onSelectCategory?.(item);
            } else {
              onSelectBrand?.(item);
            }
          }}
          onRetry={onRetryCatalog}
          onClose={() => setPickerKind(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  selector: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  selectorTouch: { flex: 1, borderRadius: 10 },
  selectorContent: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  clear: { margin: 0 },
});
