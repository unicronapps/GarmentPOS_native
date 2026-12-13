import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

export interface ProductFormErrors {
  name?: string;
  costPrice?: string;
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
  hsnCode: string;
  gstRate: string;
  costPrice: string;
  sellingPrice: string;
  lowStockLevel?: string;
  showLowStockLevel?: boolean;
  errors: ProductFormErrors;
  disabled?: boolean;
  onChangeName: (value: string) => void;
  onChangeCategory: (value: string) => void;
  onChangeBrand: (value: string) => void;
  onChangeHsnCode: (value: string) => void;
  onChangeGstRate: (value: string) => void;
  onChangeCostPrice: (value: string) => void;
  onChangeSellingPrice: (value: string) => void;
  onChangeLowStockLevel?: (value: string) => void;
}

export function ProductFormFields({
  name,
  category,
  brand,
  hsnCode,
  gstRate,
  costPrice,
  sellingPrice,
  lowStockLevel = '2',
  showLowStockLevel = false,
  errors,
  disabled = false,
  onChangeName,
  onChangeCategory,
  onChangeBrand,
  onChangeHsnCode,
  onChangeGstRate,
  onChangeCostPrice,
  onChangeSellingPrice,
  onChangeLowStockLevel,
}: ProductFormFieldsProps) {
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
            <TextInput
              testID="product-category-input"
              style={styles.input}
              value={category}
              onChangeText={onChangeCategory}
              placeholder="e.g. Shirts"
              placeholderTextColor="#94A3B8"
              editable={!disabled}
            />
          </View>
          <View style={[styles.fieldGroup, styles.flex]}>
            <Text style={styles.label}>Brand</Text>
            <TextInput
              testID="product-brand-input"
              style={styles.input}
              value={brand}
              onChangeText={onChangeBrand}
              placeholder="e.g. Raymond"
              placeholderTextColor="#94A3B8"
              editable={!disabled}
            />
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
            <Text style={styles.label}>Cost Price</Text>
            <TextInput
              testID="product-cost-input"
              style={[
                styles.input,
                errors.costPrice ? styles.inputError : null,
              ]}
              value={costPrice}
              onChangeText={onChangeCostPrice}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              editable={!disabled}
            />
            {errors.costPrice ? (
              <Text testID="error-cost-price" style={styles.errorText}>
                {errors.costPrice}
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
  inputError: {
    borderColor: '#DC2626',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '500',
  },
});
