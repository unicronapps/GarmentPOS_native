import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import {
  addVariantOtherBarcode,
  BarcodeConflictError,
  deleteVariantOtherBarcode,
  fetchVariantOtherBarcodes,
  updateVariantOtherBarcode,
} from '../../services/productService';
import { VariantOtherBarcodeRecord } from '../../types/product';
import { playScanFeedback } from '../../utils/scanFeedback';
import { BarcodeScannerPanel } from '../billing/BarcodeScannerPanel';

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
    } catch (err) {
      if (mountedRef.current) {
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
      setBarcodes(prev => prev.filter(entry => entry.id !== item.id));
      if (editingId === item.id) {
        setEditingId(null);
        setEditingText('');
      }
    } catch (err) {
      if (mountedRef.current) {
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
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>
          Other Barcodes ({barcodes.length})
        </Text>
        <Pressable
          testID="other-barcode-add-toggle"
          disabled={isBusy}
          style={styles.addToggleButton}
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
          <Text style={styles.addToggleText}>
            {isAddOpen ? 'Cancel' : '+ Add barcode'}
          </Text>
        </Pressable>
      </View>

      {isAddOpen ? (
        <View style={styles.inlineEditorRow}>
          <TextInput
            testID="other-barcode-add-input"
            style={[styles.input, styles.flex]}
            value={newBarcodeText}
            onChangeText={text => {
              setNewBarcodeText(text);
              if (actionError) {
                setActionError(null);
                setConflictVariantId(null);
              }
            }}
            placeholder="Manufacturer barcode"
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            editable={!isAdding && !disabled}
            onSubmitEditing={handleAddBarcode}
            returnKeyType="done"
          />
          <Pressable
            testID="other-barcode-scan-toggle"
            disabled={isAdding || disabled}
            style={[
              styles.scanMiniButton,
              (isAdding || disabled) && styles.disabled,
            ]}
            onPress={() =>
              setScannerTarget(prev => (prev === 'add' ? null : 'add'))
            }
          >
            <Text style={styles.scanMiniText}>
              {scannerTarget === 'add' ? 'Hide' : 'Scan'}
            </Text>
          </Pressable>
          <Pressable
            testID="other-barcode-add-save"
            disabled={isAdding || disabled}
            style={[
              styles.saveMiniButton,
              (isAdding || disabled) && styles.disabled,
            ]}
            onPress={handleAddBarcode}
          >
            <Text style={styles.saveMiniText}>
              {isAdding ? '...' : 'Add'}
            </Text>
          </Pressable>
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
        <View style={styles.actionErrorBox}>
          <Text testID="other-barcode-error" style={styles.errorText}>
            {actionError}
          </Text>
          {conflictVariantId ? (
            <Text
              testID="other-barcode-conflict-variant-id"
              style={styles.conflictVariantText}
            >
              Existing Variant ID: {conflictVariantId}
            </Text>
          ) : null}
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loadingRow} testID="other-barcode-loading">
          <ActivityIndicator size="small" color="#1D4ED8" />
          <Text style={styles.mutedText}>Loading other barcodes...</Text>
        </View>
      ) : loadError ? (
        <View style={styles.errorRow} testID="other-barcode-load-error">
          <Text style={[styles.errorText, styles.flex]}>{loadError}</Text>
          <Pressable
            testID="other-barcode-retry"
            style={styles.retryButton}
            onPress={loadOtherBarcodes}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : barcodes.length === 0 ? (
        <Text style={styles.mutedText} testID="other-barcode-empty">
          No manufacturer barcodes linked yet.
        </Text>
      ) : (
        <View style={styles.listGroup}>
          {barcodes.map(item => {
            const isEditing = editingId === item.id;
            const isDeletingThis = deletingId === item.id;

            if (isEditing) {
              return (
                <View
                  key={item.id}
                  style={styles.inlineEditorRow}
                  testID={`other-barcode-row-${item.id}`}
                >
                  <TextInput
                    testID={`other-barcode-edit-input-${item.id}`}
                    style={[styles.input, styles.flex]}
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
                  <Pressable
                    testID={`other-barcode-edit-scan-${item.id}`}
                    disabled={isSavingEdit || disabled}
                    style={[
                      styles.scanMiniButton,
                      (isSavingEdit || disabled) && styles.disabled,
                    ]}
                    onPress={() =>
                      setScannerTarget(prev =>
                        prev &&
                        typeof prev === 'object' &&
                        prev.editId === item.id
                          ? null
                          : { editId: item.id },
                      )
                    }
                  >
                    <Text style={styles.scanMiniText}>Scan</Text>
                  </Pressable>
                  <Pressable
                    testID={`other-barcode-edit-save-${item.id}`}
                    disabled={isSavingEdit || disabled}
                    style={[
                      styles.saveMiniButton,
                      (isSavingEdit || disabled) && styles.disabled,
                    ]}
                    onPress={() => handleSaveEdit(item)}
                  >
                    <Text style={styles.saveMiniText}>
                      {isSavingEdit ? '...' : 'Save'}
                    </Text>
                  </Pressable>
                  <Pressable
                    testID={`other-barcode-edit-cancel-${item.id}`}
                    disabled={isSavingEdit}
                    style={styles.cancelMiniButton}
                    onPress={() => {
                      setEditingId(null);
                      setEditingText('');
                      setActionError(null);
                    }}
                  >
                    <Text style={styles.cancelMiniText}>✕</Text>
                  </Pressable>
                </View>
              );
            }

            return (
              <View
                key={item.id}
                style={styles.barcodeRow}
                testID={`other-barcode-row-${item.id}`}
              >
                <Text
                  numberOfLines={1}
                  style={styles.barcodeText}
                  testID={`other-barcode-value-${item.id}`}
                >
                  {item.barcode}
                </Text>
                <View style={styles.rowActions}>
                  <Pressable
                    testID={`other-barcode-edit-${item.id}`}
                    disabled={isBusy}
                    style={styles.iconButton}
                    onPress={() => {
                      setActionError(null);
                      setEditingId(item.id);
                      setEditingText(item.barcode);
                    }}
                  >
                    <Text style={styles.editIconText}>✎</Text>
                  </Pressable>
                  <Pressable
                    testID={`other-barcode-delete-${item.id}`}
                    disabled={isBusy}
                    style={[styles.iconButton, styles.deleteIconButton]}
                    onPress={() => confirmDelete(item)}
                  >
                    <Text style={styles.deleteIconText}>
                      {isDeletingThis ? '...' : '🗑'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  section: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  addToggleButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  addToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  inlineEditorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  saveMiniButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  saveMiniText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  scanMiniButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  scanMiniText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
  },
  scannerWrapper: {
    borderRadius: 10,
    overflow: 'hidden',
  },
  cancelMiniButton: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  cancelMiniText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  retryButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  listGroup: {
    gap: 6,
  },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  barcodeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  deleteIconButton: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  editIconText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  deleteIconText: {
    fontSize: 13,
    color: '#DC2626',
  },
  mutedText: {
    fontSize: 12,
    color: '#64748B',
  },
  errorText: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '500',
  },
  actionErrorBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  conflictVariantText: {
    fontSize: 11,
    color: '#7F1D1D',
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.5,
  },
});
