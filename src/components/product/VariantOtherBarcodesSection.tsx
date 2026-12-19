import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Button,
  Divider,
  Icon,
  IconButton,
  Text,
} from 'react-native-paper';
import Toast from 'react-native-toast-message';
import {
  addVariantOtherBarcode,
  BarcodeConflictError,
  deleteVariantOtherBarcode,
  fetchVariantOtherBarcodes,
  updateVariantOtherBarcode,
} from '../../services/productService';
import { colors, radius } from '../../theme';
import { layout } from '../../theme/layout';
import { VariantOtherBarcodeRecord } from '../../types/product';
import { haptics, notifySuccess } from '../../utils/feedback';
import { playScanFeedback } from '../../utils/scanFeedback';
import { BarcodeScannerPanel } from '../billing/BarcodeScannerPanel';
import { FormField, Notice } from '../ui';

interface VariantOtherBarcodesSectionProps {
  variantId: string;
  accessToken?: string | null;
  disabled?: boolean;
}

export function VariantOtherBarcodesSection({
  variantId,
  accessToken,
  disabled = false,
}: VariantOtherBarcodesSectionProps) {
  const [barcodes, setBarcodes] = useState<VariantOtherBarcodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [conflictVariantId, setConflictVariantId] = useState<string | null>(
    null,
  );

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newBarcodeText, setNewBarcodeText] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [scannerTarget, setScannerTarget] = useState<
    'add' | { editId: string } | null
  >(null);

  const requestSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const surfaceBarcodeError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof BarcodeConflictError) {
      const msg =
        err.message || 'This barcode is already used by another variant.';
      Toast.show({
        type: 'error',
        text1: 'Duplicate Barcode',
        text2: msg,
        position: 'top',
        visibilityTime: 3500,
      });
      setActionError(msg);
      setConflictVariantId(err.variantId ?? null);
      return;
    }
    setConflictVariantId(null);
    setActionError(err instanceof Error ? err.message : fallback);
  }, []);

  const loadOtherBarcodes = useCallback(async () => {
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    setLoading(true);
    setLoadError(null);
    setActionError(null);
    setConflictVariantId(null);
    setIsAddOpen(false);
    setNewBarcodeText('');
    setEditingId(null);
    setEditingText('');
    setScannerTarget(null);

    try {
      const items = await fetchVariantOtherBarcodes(variantId, accessToken);
      if (!mountedRef.current || requestSeqRef.current !== seq) {
        return;
      }
      setBarcodes(items);
    } catch (err) {
      if (!mountedRef.current || requestSeqRef.current !== seq) {
        return;
      }
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load other barcodes.',
      );
    } finally {
      if (mountedRef.current && requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [variantId, accessToken]);

  useEffect(() => {
    loadOtherBarcodes();
  }, [loadOtherBarcodes]);

  const submitAddBarcode = async (rawBarcode: string) => {
    if (isAdding || disabled) {
      return;
    }
    const trimmed = rawBarcode.trim();
    if (!trimmed) {
      setActionError('Enter or scan a barcode value.');
      return;
    }

    setIsAdding(true);
    setActionError(null);
    setConflictVariantId(null);
    try {
      const created = await addVariantOtherBarcode(
        variantId,
        trimmed,
        accessToken,
      );
      if (!mountedRef.current) {
        return;
      }
      setBarcodes(prev => [...prev, created]);
      setNewBarcodeText('');
      setIsAddOpen(false);
      setScannerTarget(null);
      Toast.show({
        type: 'success',
        text1: 'Barcode Added',
        text2: created.barcode,
        position: 'top',
        visibilityTime: 2000,
      });
    } catch (err) {
      if (mountedRef.current) {
        playScanFeedback(true);
        surfaceBarcodeError(err, 'Unable to add barcode.');
      }
    } finally {
      if (mountedRef.current) {
        setIsAdding(false);
      }
    }
  };

  const handleAddBarcode = () => {
    submitAddBarcode(newBarcodeText);
  };

  const handleBarcodeScanned = (scannedCode: string) => {
    const trimmed = scannedCode.trim();
    if (!trimmed || !scannerTarget) {
      return;
    }
    playScanFeedback(false);
    const currentTarget = scannerTarget;
    setScannerTarget(null);

    if (currentTarget === 'add') {
      setNewBarcodeText(trimmed);
      submitAddBarcode(trimmed);
      return;
    }

    setEditingText(trimmed);
  };

  const handleSaveEdit = async (item: VariantOtherBarcodeRecord) => {
    if (isSavingEdit || disabled) {
      return;
    }
    const trimmed = editingText.trim();
    if (!trimmed) {
      setActionError('Enter a barcode value.');
      return;
    }
    if (trimmed === item.barcode.trim()) {
      setEditingId(null);
      setEditingText('');
      return;
    }

    setIsSavingEdit(true);
    setActionError(null);
    setConflictVariantId(null);
    try {
      const updated = await updateVariantOtherBarcode(
        item.id,
        trimmed,
        accessToken,
      );
      if (!mountedRef.current) {
        return;
      }
      setBarcodes(prev =>
        prev.map(entry => (entry.id === item.id ? updated : entry)),
      );
      setEditingId(null);
      setEditingText('');
      setScannerTarget(null);
      notifySuccess('Barcode updated', updated.barcode);
    } catch (err) {
      if (mountedRef.current) {
        haptics.error();
        surfaceBarcodeError(err, 'Unable to update barcode.');
      }
    } finally {
      if (mountedRef.current) {
        setIsSavingEdit(false);
      }
    }
  };

  const performDelete = async (item: VariantOtherBarcodeRecord) => {
    setDeletingId(item.id);
    setActionError(null);
    try {
      await deleteVariantOtherBarcode(item.id, accessToken);
      if (!mountedRef.current) {
        return;
      }
      notifySuccess('Barcode removed', item.barcode);
      setBarcodes(prev => prev.filter(entry => entry.id !== item.id));
      if (editingId === item.id) {
        setEditingId(null);
        setEditingText('');
      }
    } catch (err) {
      if (mountedRef.current) {
        haptics.error();
        setActionError(
          err instanceof Error ? err.message : 'Unable to delete barcode.',
        );
      }
    } finally {
      if (mountedRef.current) {
        setDeletingId(null);
      }
    }
  };

  const confirmDelete = (item: VariantOtherBarcodeRecord) => {
    if (disabled || deletingId) {
      return;
    }
    Alert.alert(
      'Delete Barcode',
      `Remove manufacturer barcode "${item.barcode}"? You will no longer be able to scan this code for this variant.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            performDelete(item);
          },
        },
      ],
    );
  };

  const isBusy = disabled || isAdding || isSavingEdit || Boolean(deletingId);

  return (
    <View style={styles.section} testID="other-barcodes-section">
      <Divider />
      <View style={layout.rowBetween}>
        <Text variant="titleSmall" style={layout.bold}>
          Other Barcodes ({barcodes.length})
        </Text>
        <Button
          testID="other-barcode-add-toggle"
          compact
          icon={isAddOpen ? 'close' : 'plus'}
          disabled={isBusy}
          onPress={() => {
            setActionError(null);
            setConflictVariantId(null);
            setIsAddOpen(prev => {
              if (prev) {
                setScannerTarget(null);
              }
              return !prev;
            });
          }}
        >
          {isAddOpen ? 'Cancel' : 'Add barcode'}
        </Button>
      </View>

      {isAddOpen ? (
        <View style={styles.editorRow}>
          <FormField
            testID="other-barcode-add-input"
            label="Manufacturer barcode"
            style={layout.flex}
            value={newBarcodeText}
            onChangeText={text => {
              setNewBarcodeText(text);
              if (actionError) {
                setActionError(null);
                setConflictVariantId(null);
              }
            }}
            autoCapitalize="none"
            editable={!isAdding && !disabled}
            onSubmitEditing={handleAddBarcode}
            returnKeyType="done"
          />
          <IconButton
            testID="other-barcode-scan-toggle"
            icon={
              scannerTarget === 'add' ? 'camera-off-outline' : 'barcode-scan'
            }
            mode="contained-tonal"
            style={styles.editorButton}
            accessibilityLabel={
              scannerTarget === 'add' ? 'Hide camera' : 'Scan barcode'
            }
            disabled={isAdding || disabled}
            onPress={() =>
              setScannerTarget(prev => (prev === 'add' ? null : 'add'))
            }
          />
          <IconButton
            testID="other-barcode-add-save"
            icon="check"
            mode="contained"
            style={styles.editorButton}
            accessibilityLabel="Add barcode"
            loading={isAdding}
            disabled={isAdding || disabled}
            onPress={handleAddBarcode}
          />
        </View>
      ) : null}

      {scannerTarget ? (
        <View style={styles.scannerWrapper}>
          <BarcodeScannerPanel
            height={190}
            testIDPrefix="other-barcode"
            permissionRationale="Allow camera access to scan manufacturer barcodes."
            statusMessage="Point camera at manufacturer barcode"
            onCodeScanned={handleBarcodeScanned}
            onClose={() => setScannerTarget(null)}
          />
        </View>
      ) : null}

      {actionError ? (
        <Notice tone="danger" textTestID="other-barcode-error">
          {actionError}
        </Notice>
      ) : null}
      {actionError && conflictVariantId ? (
        <Text
          testID="other-barcode-conflict-variant-id"
          variant="bodySmall"
          selectable
          style={layout.secondary}
        >
          Existing Variant ID: {conflictVariantId}
        </Text>
      ) : null}

      {loading ? (
        <View style={styles.loadingRow} testID="other-barcode-loading">
          <ActivityIndicator size="small" />
          <Text variant="bodyMedium" style={layout.muted}>
            Loading other barcodes...
          </Text>
        </View>
      ) : loadError ? (
        <View style={layout.stack} testID="other-barcode-load-error">
          <Notice tone="danger">{loadError}</Notice>
          <Button
            testID="other-barcode-retry"
            mode="contained-tonal"
            icon="refresh"
            onPress={loadOtherBarcodes}
          >
            Retry
          </Button>
        </View>
      ) : barcodes.length === 0 ? (
        <Text
          variant="bodyMedium"
          style={layout.muted}
          testID="other-barcode-empty"
        >
          No manufacturer barcodes linked yet.
        </Text>
      ) : (
        <View style={layout.stack}>
          {barcodes.map(item => {
            const isDeletingThis = deletingId === item.id;

            if (editingId === item.id) {
              const isScanningThis =
                typeof scannerTarget === 'object' &&
                scannerTarget?.editId === item.id;
              return (
                <View
                  key={item.id}
                  style={styles.editorRow}
                  testID={`other-barcode-row-${item.id}`}
                >
                  <FormField
                    testID={`other-barcode-edit-input-${item.id}`}
                    label="Barcode"
                    style={layout.flex}
                    value={editingText}
                    onChangeText={text => {
                      setEditingText(text);
                      if (actionError) {
                        setActionError(null);
                      }
                    }}
                    autoCapitalize="none"
                    editable={!isSavingEdit && !disabled}
                    onSubmitEditing={() => handleSaveEdit(item)}
                    returnKeyType="done"
                  />
                  <IconButton
                    testID={`other-barcode-edit-scan-${item.id}`}
                    icon={isScanningThis ? 'camera-off-outline' : 'barcode-scan'}
                    size={20}
                    style={styles.editorButton}
                    accessibilityLabel={
                      isScanningThis ? 'Hide camera' : 'Scan barcode'
                    }
                    disabled={isSavingEdit || disabled}
                    onPress={() =>
                      setScannerTarget(
                        isScanningThis ? null : { editId: item.id },
                      )
                    }
                  />
                  <IconButton
                    testID={`other-barcode-edit-save-${item.id}`}
                    icon="check"
                    size={20}
                    mode="contained"
                    style={styles.editorButton}
                    accessibilityLabel="Save barcode"
                    loading={isSavingEdit}
                    disabled={isSavingEdit || disabled}
                    onPress={() => handleSaveEdit(item)}
                  />
                  <IconButton
                    testID={`other-barcode-edit-cancel-${item.id}`}
                    icon="close"
                    size={20}
                    style={styles.editorButton}
                    accessibilityLabel="Cancel editing"
                    disabled={isSavingEdit}
                    onPress={() => {
                      setEditingId(null);
                      setEditingText('');
                      setActionError(null);
                    }}
                  />
                </View>
              );
            }

            return (
              <View
                key={item.id}
                style={styles.barcodeRow}
                testID={`other-barcode-row-${item.id}`}
              >
                <Icon source="barcode" size={20} color={colors.textMuted} />
                <Text
                  numberOfLines={1}
                  variant="bodyMedium"
                  style={styles.barcodeText}
                  testID={`other-barcode-value-${item.id}`}
                >
                  {item.barcode}
                </Text>
                <IconButton
                  testID={`other-barcode-edit-${item.id}`}
                  icon="pencil-outline"
                  size={18}
                  iconColor={colors.primary}
                  style={styles.rowButton}
                  accessibilityLabel={`Edit barcode ${item.barcode}`}
                  disabled={isBusy}
                  onPress={() => {
                    setActionError(null);
                    setEditingId(item.id);
                    setEditingText(item.barcode);
                  }}
                />
                <IconButton
                  testID={`other-barcode-delete-${item.id}`}
                  icon="trash-can-outline"
                  size={18}
                  iconColor={colors.danger}
                  style={styles.rowButton}
                  accessibilityLabel={`Delete barcode ${item.barcode}`}
                  loading={isDeletingThis}
                  disabled={isBusy}
                  onPress={() => confirmDelete(item)}
                />
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  editorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  // Lines the button up with the outlined input, whose label adds top space
  editorButton: { margin: 0, marginTop: 7 },
  scannerWrapper: { borderRadius: radius.md, overflow: 'hidden' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  barcodeText: { flex: 1, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rowButton: { margin: 0 },
});
