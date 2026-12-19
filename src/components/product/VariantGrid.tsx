import React, { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { colors, radius } from '../../theme';
import { layout } from '../../theme/layout';
import { VariantCellState } from '../../types/product';
import { haptics } from '../../utils/feedback';
import {
  getVariantCellKey,
  sanitizeIntegerInput,
} from '../../utils/variantGrid';
import { FormField, StatTile } from '../ui';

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
const ROW_HEIGHT = 92;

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
    haptics.success();
    onFillAll(cleaned);
  };

  return (
    <View style={styles.container}>
      <View style={layout.row}>
        <StatTile label="Variants" valueTestID="total-variants-count">
          {totalVariants}
        </StatTile>
        <StatTile
          label="Total Pieces"
          tone="success"
          valueTestID="total-pieces-count"
        >
          {totalPieces}
        </StatTile>
      </View>

      <View style={layout.rowTop}>
        <FormField
          testID="fill-all-input"
          label={editMode ? 'Qty for new variants' : 'Qty for all variants'}
          style={layout.flex}
          value={fillAllText}
          onChangeText={text => setFillAllText(sanitizeIntegerInput(text))}
          keyboardType="number-pad"
          editable={!disabled}
        />
        <Button
          testID="fill-all-button"
          mode="contained-tonal"
          style={styles.fillAllButton}
          disabled={disabled || !fillAllText}
          onPress={handleApplyFillAll}
        >
          {editMode ? 'Fill new' : 'Fill all'}
        </Button>
      </View>

      <View style={styles.gridFrame}>
        {/* Fixed Colour Column */}
        <View style={styles.fixedColumn}>
          <View style={styles.headerCell}>
            <Text variant="labelLarge">Colour</Text>
          </View>
          {colours.map(colour => (
            <View key={colour.trim().toLowerCase()} style={styles.fixedRowCell}>
              <Text
                variant="titleSmall"
                style={styles.colourLabel}
                numberOfLines={1}
              >
                {colour}
              </Text>
              <Button
                testID={`fill-row-${colour}`}
                compact
                icon="table-row"
                disabled={disabled}
                style={styles.fillRowButton}
                labelStyle={styles.smallLabel}
                onPress={() => onOpenRowFill(colour)}
              >
                Fill row
              </Button>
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
            <View style={styles.scrollRow}>
              {sizes.map(size => (
                <View
                  key={size.trim().toLowerCase()}
                  style={[styles.headerCell, styles.sizeHeaderCell]}
                >
                  <Text variant="labelLarge" numberOfLines={1}>
                    {size}
                  </Text>
                </View>
              ))}
            </View>

            {colours.map(colour => (
              <View key={colour.trim().toLowerCase()} style={styles.scrollRow}>
                {sizes.map(size => {
                  const key = getVariantCellKey(colour, size);
                  const cell = cells[key];
                  const isCellDisabled = cell?.disabled ?? false;
                  const isExistingCell = Boolean(cell?.isExisting);
                  const hasOverride = Boolean(
                    cell?.sellingPriceOverride || cell?.mrpOverride,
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
                          style={styles.readonlyStock}
                        >
                          <Text variant="labelLarge" style={layout.secondary}>
                            {cell?.existingStockQty ?? 0} stock
                          </Text>
                        </View>
                      ) : (
                        // Plain input: Paper's outlined field is too tall and
                        // too heavy to repeat for every cell of a large matrix
                        <TextInput
                          testID={`qty-${colour}-${size}`}
                          accessibilityLabel={`Quantity for ${colour} ${size}`}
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
                          placeholderTextColor={colors.textMuted}
                          keyboardType="number-pad"
                          selectTextOnFocus
                          editable={!disabled && !isCellDisabled}
                        />
                      )}
                      <Button
                        testID={`more-${colour}-${size}`}
                        compact
                        mode={hasOverride ? 'contained-tonal' : 'text'}
                        textColor={isCellDisabled ? colors.danger : undefined}
                        disabled={disabled}
                        labelStyle={styles.smallLabel}
                        onPress={() => {
                          haptics.tap();
                          onOpenCellMore(colour, size);
                        }}
                      >
                        {isCellDisabled
                          ? isExistingCell
                            ? 'Inactive'
                            : 'Disabled'
                          : hasOverride
                            ? '₹ More'
                            : 'More'}
                      </Button>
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
  container: { gap: 12 },
  fillAllButton: { marginTop: 8 },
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
    paddingHorizontal: 12,
    backgroundColor: colors.surfaceMuted,
  },
  sizeHeaderCell: { width: SIZE_COL_WIDTH, alignItems: 'center' },
  fixedRowCell: {
    height: ROW_HEIGHT,
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: 4,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  colourLabel: { fontWeight: '700', paddingHorizontal: 8 },
  fillRowButton: { alignSelf: 'flex-start' },
  smallLabel: { fontSize: 12, marginVertical: 6 },
  scrollRow: { flexDirection: 'row' },
  dataCell: {
    width: SIZE_COL_WIDTH,
    height: ROW_HEIGHT,
    padding: 8,
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dataCellDisabled: { backgroundColor: colors.surfaceMuted },
  qtyInput: {
    height: 40,
    borderWidth: 1,
    borderColor: colors.outline,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 0,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    color: colors.text,
    backgroundColor: colors.surface,
  },
  qtyInputDisabled: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  readonlyStock: {
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
});
