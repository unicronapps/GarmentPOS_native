import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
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
        setError('MRP override must be 0 or greater.');
        return;
      }
    }

    if (trimmedSelling) {
      const parsedSelling = Number(trimmedSelling);
      if (!Number.isFinite(parsedSelling) || parsedSelling <= 0) {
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
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.card}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.cardScrollContent}
          >
            <Text style={styles.title}>
            {colour} / {size}
          </Text>
          <Text style={styles.subtitle}>
            Override price or disable this variant combination.
          </Text>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              {isExisting
                ? 'Deactivate variant (is_active = false)'
                : 'Disable combination'}
            </Text>
            <Switch
              testID="cell-disable-switch"
              value={cellDisabled}
              onValueChange={setCellDisabled}
            />
          </View>

          {isExisting && cellDisabled && existingStockQty > 0 ? (
            <View
              style={styles.warningBox}
              testID="cell-deactivate-stock-warning"
            >
              <Text style={styles.warningText}>
                Warning: {existingStockQty} unit(s) still in stock. Deactivating
                hides this variant from new bills while preserving its barcode
                and stock history.
              </Text>
            </View>
          ) : null}

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>MRP Override (optional)</Text>
            <TextInput
              testID="cell-mrp-override-input"
              style={styles.input}
              value={mrpText}
              onChangeText={text => {
                setMrpText(text);
                if (error) {
                  setError(null);
                }
              }}
              placeholder={defaultMrp ? `Default: ${defaultMrp}` : 'None'}
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              editable={!cellDisabled}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Selling Price Override (optional)</Text>
            <TextInput
              testID="cell-selling-override-input"
              style={styles.input}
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
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              editable={!cellDisabled}
            />
          </View>

            {error ? (
              <Text testID="cell-modal-error" style={styles.errorText}>
                {error}
              </Text>
            ) : null}

            {isExisting && variantId ? (
              <VariantOtherBarcodesSection
                variantId={variantId}
                accessToken={accessToken}
                disabled={cellDisabled}
              />
            ) : null}

            <View style={styles.actions}>
              <Pressable
                testID="cell-modal-cancel"
                onPress={onClose}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                testID="cell-modal-save"
                onPress={handleSave}
                style={styles.saveButton}
              >
                <Text style={styles.saveText}>Apply</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    maxHeight: '85%',
  },
  cardScrollContent: {
    gap: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  fieldGroup: {
    gap: 6,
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
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '500',
  },
  warningBox: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  warningText: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  saveButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1D4ED8',
  },
  saveText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
