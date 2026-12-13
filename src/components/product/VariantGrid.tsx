import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { VariantCellState } from '../../types/product';
import {
  getVariantCellKey,
  sanitizeIntegerInput,
} from '../../utils/variantGrid';

interface VariantGridProps {
  colours: string[];
  sizes: string[];
  cells: Record<string, VariantCellState>;
  totalVariants: number;
  totalPieces: number;
  editMode?: boolean;
  disabled?: boolean;
  onChangeQuantity: (colour: string, size: string, qtyText: string) => void;
  onFillAll: (qtyText: string) => void;
  onOpenRowFill: (colour: string) => void;
  onOpenCellMore: (colour: string, size: string) => void;
}

const COLOUR_COL_WIDTH = 118;
const SIZE_COL_WIDTH = 108;
const HEADER_HEIGHT = 44;
const ROW_HEIGHT = 82;

export function VariantGrid({
  colours,
  sizes,
  cells,
  totalVariants,
  totalPieces,
  editMode = false,
  disabled = false,
  onChangeQuantity,
  onFillAll,
  onOpenRowFill,
  onOpenCellMore,
}: VariantGridProps) {
  const [fillAllText, setFillAllText] = useState('');

  const handleApplyFillAll = () => {
    const cleaned = sanitizeIntegerInput(fillAllText);
    if (!cleaned) {
      return;
    }
    onFillAll(cleaned);
  };

  return (
    <View style={styles.container}>
      <View style={styles.summaryRow}>
        <View style={styles.statBadge}>
          <Text style={styles.statLabel}>Variants</Text>
          <Text style={styles.statValue} testID="total-variants-count">
            {totalVariants}
          </Text>
        </View>
        <View style={styles.statBadge}>
          <Text style={styles.statLabel}>Total Pieces</Text>
          <Text style={styles.statValue} testID="total-pieces-count">
            {totalPieces}
          </Text>
        </View>
      </View>

      <View style={styles.fillAllRow}>
        <Text style={styles.fillAllLabel}>
          {editMode ? 'Fill new' : 'Fill all'}
        </Text>
        <TextInput
          testID="fill-all-input"
          style={styles.fillAllInput}
          value={fillAllText}
          onChangeText={text => setFillAllText(sanitizeIntegerInput(text))}
          placeholder="Qty"
          placeholderTextColor="#94A3B8"
          keyboardType="number-pad"
          editable={!disabled}
        />
        <Pressable
          testID="fill-all-button"
          disabled={disabled || !fillAllText}
          onPress={handleApplyFillAll}
          style={({ pressed }) => [
            styles.fillAllButton,
            pressed && styles.pressed,
            (disabled || !fillAllText) && styles.disabled,
          ]}
        >
          <Text style={styles.fillAllButtonText}>Apply</Text>
        </Pressable>
      </View>

      <View style={styles.gridFrame}>
        {/* Fixed Colour Column */}
        <View style={styles.fixedColumn}>
          <View style={[styles.headerCell, styles.fixedHeaderCell]}>
            <Text style={styles.headerText}>Colour</Text>
          </View>
          {colours.map(colour => (
            <View
              key={colour.trim().toLowerCase()}
              style={styles.fixedRowCell}
            >
              <Text style={styles.colourLabel} numberOfLines={1}>
                {colour}
              </Text>
              <Pressable
                testID={`fill-row-${colour}`}
                disabled={disabled}
                onPress={() => onOpenRowFill(colour)}
                style={({ pressed }) => [
                  styles.fillRowButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.fillRowButtonText}>Fill row</Text>
              </Pressable>
            </View>
          ))}
        </View>

        {/* Horizontally Scrollable Size Columns */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          keyboardShouldPersistTaps="handled"
        >
          <View>
            <View style={styles.scrollHeaderRow}>
              {sizes.map(size => (
                <View
                  key={size.trim().toLowerCase()}
                  style={[styles.headerCell, styles.sizeHeaderCell]}
                >
                  <Text style={styles.headerText} numberOfLines={1}>
                    {size}
                  </Text>
                </View>
              ))}
            </View>

            {colours.map(colour => (
              <View
                key={colour.trim().toLowerCase()}
                style={styles.scrollDataRow}
              >
                {sizes.map(size => {
                  const key = getVariantCellKey(colour, size);
                  const cell = cells[key];
                  const isCellDisabled = cell?.disabled ?? false;
                  const isExistingCell = Boolean(cell?.isExisting);
                  const hasOverride = Boolean(
                    cell?.sellingPriceOverride || cell?.costPriceOverride,
                  );

                  return (
                    <View
                      key={key}
                      style={[
                        styles.dataCell,
                        isCellDisabled && styles.dataCellDisabled,
                      ]}
                    >
                      {isExistingCell ? (
                        <View
                          testID={`readonly-stock-${colour}-${size}`}
                          style={[
                            styles.readonlyStockBox,
                            isCellDisabled && styles.qtyInputDisabled,
                          ]}
                        >
                          <Text style={styles.readonlyStockText}>
                            {cell?.existingStockQty ?? 0} stock
                          </Text>
                        </View>
                      ) : (
                        <TextInput
                          testID={`qty-${colour}-${size}`}
                          style={[
                            styles.qtyInput,
                            isCellDisabled && styles.qtyInputDisabled,
                          ]}
                          value={
                            isCellDisabled ? '' : cell?.quantityText ?? '0'
                          }
                          onChangeText={text =>
                            onChangeQuantity(
                              colour,
                              size,
                              sanitizeIntegerInput(text),
                            )
                          }
                          placeholder={isCellDisabled ? 'Off' : '0'}
                          placeholderTextColor="#94A3B8"
                          keyboardType="number-pad"
                          editable={!disabled && !isCellDisabled}
                        />
                      )}
                      <View style={styles.cellFooter}>
                        <Pressable
                          testID={`more-${colour}-${size}`}
                          disabled={disabled}
                          onPress={() => onOpenCellMore(colour, size)}
                          style={({ pressed }) => [
                            styles.moreButton,
                            hasOverride && styles.moreButtonOverridden,
                            isCellDisabled && styles.moreButtonDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.moreButtonText,
                              isCellDisabled && styles.moreButtonTextDisabled,
                            ]}
                          >
                            {isCellDisabled
                              ? isExistingCell
                                ? 'Inactive'
                                : 'Disabled'
                              : hasOverride
                                ? '₹ More'
                                : 'More'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statBadge: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 13,
    color: '#1E40AF',
    fontWeight: '600',
  },
  statValue: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '700',
  },
  fillAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fillAllLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  fillAllInput: {
    width: 84,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    textAlign: 'center',
  },
  fillAllButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  fillAllButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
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
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  colourLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  fillRowButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  fillRowButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  scrollHeaderRow: {
    flexDirection: 'row',
  },
  scrollDataRow: {
    flexDirection: 'row',
  },
  dataCell: {
    width: SIZE_COL_WIDTH,
    height: ROW_HEIGHT,
    padding: 8,
    justifyContent: 'space-between',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  dataCellDisabled: {
    backgroundColor: '#F1F5F9',
  },
  qtyInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    textAlign: 'center',
  },
  qtyInputDisabled: {
    backgroundColor: '#E2E8F0',
    color: '#64748B',
  },
  readonlyStockBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 6,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readonlyStockText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  cellFooter: {
    alignItems: 'center',
  },
  moreButton: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  moreButtonOverridden: {
    backgroundColor: '#DBEAFE',
  },
  moreButtonDisabled: {
    backgroundColor: '#FEE2E2',
  },
  moreButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  moreButtonTextDisabled: {
    color: '#B91C1C',
  },
  pressed: {
    opacity: 0.75,
  },
  disabled: {
    opacity: 0.5,
  },
});
