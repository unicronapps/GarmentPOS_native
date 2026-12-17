import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  BrandRecord,
  CatalogItem,
  CatalogKind,
  CategoryRecord,
} from '../../types/catalog';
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
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Product Details</Text>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Product Name *</Text>
          <TextInput
            testID="product-name-input"
            style={[styles.input, errors.name ? styles.inputError : null]}
            value={name}
            onChangeText={onChangeName}
            placeholder="e.g. Cotton Slim Fit Shirt"
            placeholderTextColor="#94A3B8"
            editable={!disabled}
          />
          {errors.name ? (
            <Text testID="error-name" style={styles.errorText}>
              {errors.name}
            </Text>
          ) : null}
        </View>

        <View style={styles.twoColRow}>
          <View style={[styles.fieldGroup, styles.flex]}>
            <Text style={styles.label}>Category</Text>
            {onSelectCategory ? (
              <View style={styles.selectorRow}>
                <Pressable
                  testID="product-category-selector"
                  disabled={disabled}
                  style={styles.selectorButton}
                  onPress={() => setPickerKind('categories')}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.selectorText,
                      !displayCategory && styles.selectorPlaceholder,
                    ]}
                  >
                    {displayCategory || 'Select category'}
                  </Text>
                  <Text style={styles.selectorChevron}>▾</Text>
                </Pressable>
                {displayCategory ? (
                  <Pressable
                    testID="product-category-clear"
                    disabled={disabled}
                    style={styles.clearChip}
                    onPress={() => onSelectCategory(null)}
                  >
                    <Text style={styles.clearChipText}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <TextInput
                testID="product-category-input"
                style={styles.input}
                value={category}
                onChangeText={onChangeCategory}
                placeholder="e.g. Shirts"
                placeholderTextColor="#94A3B8"
                editable={!disabled}
              />
            )}
          </View>
          <View style={[styles.fieldGroup, styles.flex]}>
            <Text style={styles.label}>Brand</Text>
            {onSelectBrand ? (
              <View style={styles.selectorRow}>
                <Pressable
                  testID="product-brand-selector"
                  disabled={disabled}
                  style={styles.selectorButton}
                  onPress={() => setPickerKind('brands')}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.selectorText,
                      !displayBrand && styles.selectorPlaceholder,
                    ]}
                  >
                    {displayBrand || 'Select brand'}
                  </Text>
                  <Text style={styles.selectorChevron}>▾</Text>
                </Pressable>
                {displayBrand ? (
                  <Pressable
                    testID="product-brand-clear"
                    disabled={disabled}
                    style={styles.clearChip}
                    onPress={() => onSelectBrand(null)}
                  >
                    <Text style={styles.clearChipText}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <TextInput
                testID="product-brand-input"
                style={styles.input}
                value={brand}
                onChangeText={onChangeBrand}
                placeholder="e.g. Raymond"
                placeholderTextColor="#94A3B8"
                editable={!disabled}
              />
            )}
          </View>
        </View>

        <View style={styles.twoColRow}>
          <View style={[styles.fieldGroup, styles.flex]}>
            <Text style={styles.label}>HSN Code</Text>
            <TextInput
              testID="product-hsn-input"
              style={styles.input}
              value={hsnCode}
              onChangeText={onChangeHsnCode}
              placeholder="e.g. 6205"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              editable={!disabled}
            />
          </View>
          <View style={[styles.fieldGroup, styles.flex]}>
            <Text style={styles.label}>GST Rate (%)</Text>
            <TextInput
              testID="product-gst-input"
              style={[styles.input, errors.gstRate ? styles.inputError : null]}
              value={gstRate}
              onChangeText={onChangeGstRate}
              placeholder="e.g. 5 or 12"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              editable={!disabled}
            />
            {errors.gstRate ? (
              <Text testID="error-gst" style={styles.errorText}>
                {errors.gstRate}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Default Pricing</Text>
        <View style={styles.twoColRow}>
          <View style={[styles.fieldGroup, styles.flex]}>
            <Text style={styles.label}>MRP</Text>
            <TextInput
              testID="product-mrp-input"
              style={[styles.input, errors.mrp ? styles.inputError : null]}
              value={mrp}
              onChangeText={onChangeMrp}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              editable={!disabled}
            />
            {errors.mrp ? (
              <Text testID="error-mrp" style={styles.errorText}>
                {errors.mrp}
              </Text>
            ) : null}
          </View>

          <View style={[styles.fieldGroup, styles.flex]}>
            <Text style={styles.label}>Selling Price *</Text>
            <TextInput
              testID="product-selling-input"
              style={[
                styles.input,
                errors.sellingPrice ? styles.inputError : null,
              ]}
              value={sellingPrice}
              onChangeText={onChangeSellingPrice}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              editable={!disabled}
            />
            {errors.sellingPrice ? (
              <Text testID="error-selling-price" style={styles.errorText}>
                {errors.sellingPrice}
              </Text>
            ) : null}
          </View>
        </View>

        {showLowStockLevel ? (
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Low-Stock Alert Level</Text>
            <TextInput
              testID="product-low-stock-input"
              style={[
                styles.input,
                errors.lowStockLevel ? styles.inputError : null,
              ]}
              value={lowStockLevel}
              onChangeText={onChangeLowStockLevel}
              placeholder="e.g. 3"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              editable={!disabled}
            />
            {errors.lowStockLevel ? (
              <Text testID="error-low-stock" style={styles.errorText}>
                {errors.lowStockLevel}
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>

      {pickerKind ? (
        <CatalogPickerModal
          visible
          kind={pickerKind}
          items={pickerKind === 'categories' ? categories : brands}
          selectedId={pickerKind === 'categories' ? categoryId : brandId}
          selectedName={pickerKind === 'categories' ? displayCategory : displayBrand}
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
  flex: {
    flex: 1,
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
  fieldGroup: {
    gap: 6,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  selectorButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#F8FAFC',
    gap: 6,
  },
  selectorText: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '500',
  },
  selectorPlaceholder: {
    color: '#94A3B8',
    fontWeight: '400',
  },
  selectorChevron: {
    fontSize: 12,
    color: '#64748B',
  },
  clearChip: {
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  clearChipText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '700',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '500',
  },
});
