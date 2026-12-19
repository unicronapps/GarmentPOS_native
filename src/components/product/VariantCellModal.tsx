import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Switch, Text } from 'react-native-paper';
import { layout } from '../../theme/layout';
import { haptics } from '../../utils/feedback';
import { AppModal, FormField, Notice } from '../ui';
import { VariantOtherBarcodesSection } from './VariantOtherBarcodesSection';

interface VariantCellModalProps {
  visible: boolean;
  colour: string;
  size: string;
  variantId?: string;
  accessToken?: string | null;
  isExisting?: boolean;
  existingStockQty?: number;
  disabled: boolean;
  mrpOverride: string;
  sellingPriceOverride: string;
  defaultMrp: string;
  defaultSellingPrice: string;
  onClose: () => void;
  onSave: (updates: {
    disabled: boolean;
    mrpOverride: string;
    sellingPriceOverride: string;
  }) => void;
}

export function VariantCellModal({
  visible,
  colour,
  size,
  variantId,
  accessToken,
  isExisting = false,
  existingStockQty = 0,
  disabled: initialDisabled,
  mrpOverride: initialMrp,
  sellingPriceOverride: initialSelling,
  defaultMrp,
  defaultSellingPrice,
  onClose,
  onSave,
}: VariantCellModalProps) {
  const [cellDisabled, setCellDisabled] = useState(initialDisabled);
  const [mrpText, setMrpText] = useState(initialMrp);
  const [sellingText, setSellingText] = useState(initialSelling);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setCellDisabled(initialDisabled);
      setMrpText(initialMrp);
      setSellingText(initialSelling);
      setError(null);
    }
  }, [visible, initialDisabled, initialMrp, initialSelling]);

  const handleSave = () => {
    const trimmedMrp = mrpText.trim();
    const trimmedSelling = sellingText.trim();

    if (trimmedMrp) {
      const parsedMrp = Number(trimmedMrp);
      if (!Number.isFinite(parsedMrp) || parsedMrp < 0) {
        haptics.error();
        setError('MRP override must be 0 or greater.');
        return;
      }
    }

    if (trimmedSelling) {
      const parsedSelling = Number(trimmedSelling);
      if (!Number.isFinite(parsedSelling) || parsedSelling <= 0) {
        haptics.error();
        setError('Selling price override must be greater than 0.');
        return;
      }
    }

    onSave({
      disabled: cellDisabled,
      mrpOverride: trimmedMrp,
      sellingPriceOverride: trimmedSelling,
    });
  };

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title={`${colour} / ${size}`}
      subtitle="Override price or disable this variant combination."
      scrollable
      footer={
        <>
          <Button testID="cell-modal-cancel" onPress={onClose}>
            Cancel
          </Button>
          <Button
            testID="cell-modal-save"
            mode="contained"
            onPress={handleSave}
          >
            Apply
          </Button>
        </>
      }
    >
      <View style={layout.rowBetween}>
        <Text variant="bodyLarge" style={layout.flex}>
          {isExisting ? 'Deactivate variant' : 'Disable combination'}
        </Text>
        <Switch
          testID="cell-disable-switch"
          value={cellDisabled}
          onValueChange={value => {
            haptics.tap();
            setCellDisabled(value);
          }}
        />
      </View>

      {isExisting && cellDisabled && existingStockQty > 0 ? (
        <Notice tone="warning" testID="cell-deactivate-stock-warning">
          {existingStockQty} unit(s) still in stock. Deactivating hides this
          variant from new bills while preserving its barcode and stock history.
        </Notice>
      ) : null}

      <FormField
        testID="cell-mrp-override-input"
        label="MRP Override (optional)"
        prefix="₹"
        value={mrpText}
        onChangeText={text => {
          setMrpText(text);
          if (error) {
            setError(null);
          }
        }}
        placeholder={defaultMrp ? `Default: ${defaultMrp}` : 'None'}
        keyboardType="decimal-pad"
        editable={!cellDisabled}
      />

      <FormField
        testID="cell-selling-override-input"
        label="Selling Price Override (optional)"
        prefix="₹"
        value={sellingText}
        onChangeText={text => {
          setSellingText(text);
          if (error) {
            setError(null);
          }
        }}
        placeholder={
          defaultSellingPrice
            ? `Default: ${defaultSellingPrice}`
            : 'Use default selling price'
        }
        keyboardType="decimal-pad"
        editable={!cellDisabled}
      />

      {error ? (
        <Notice tone="danger" textTestID="cell-modal-error">
          {error}
        </Notice>
      ) : null}

      {isExisting && variantId ? (
        <VariantOtherBarcodesSection
          variantId={variantId}
          accessToken={accessToken}
          disabled={cellDisabled}
        />
      ) : null}
    </AppModal>
  );
}
