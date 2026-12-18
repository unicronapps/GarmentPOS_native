import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { STATIC_STAFF_ID, STATIC_STORE_ID } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { fetchCustomerById } from '../services/customerService';
import { createReturn, fetchReturns } from '../services/returnsService';
import { fetchSaleById } from '../services/salesService';
import {
  CustomerRecord,
  ReturnRefundMethod,
  ReturnRecord,
  SaleRecord,
} from '../types/billing';

type Props = NativeStackScreenProps<RootStackParamList, 'ReturnItems'>;

interface ItemReturnDraft {
  qty: number;
  refundText: string;
}

interface ReturnReasonOption {
  key: string;
  label: string;
}

const RETURN_REASON_OPTIONS: ReturnReasonOption[] = [
  { key: 'size-issue', label: 'Size issue' },
  { key: 'colour-mismatch', label: 'Colour / style mismatch' },
  { key: 'defective', label: 'Defective / damaged item' },
  { key: 'changed-mind', label: 'Customer changed mind' },
  { key: 'wrong-item', label: 'Wrong item billed' },
  { key: 'store-credit', label: 'Customer prefers store credit' },
  { key: 'other', label: 'Other' },
];

function formatMoney(value: number): string {
  return `₹${value.toFixed(value % 1 === 0 ? 0 : 2)}`;
}

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

export function ReturnItemsScreen({ navigation, route }: Props) {
  const {
    saleId,
    initialSale,
    customer: initialCustomer,
    variantLabels,
  } = route.params;
  const { tenant, staff, store, accessToken, isRestoring } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;
  const staffId = staff?.id ?? STATIC_STAFF_ID;

  const submitLockRef = useRef(false);

  const [sale, setSale] = useState<SaleRecord | null>(initialSale ?? null);
  const [customer, setCustomer] = useState<CustomerRecord | null>(
    initialCustomer ?? null,
  );
  const [pastReturns, setPastReturns] = useState<ReturnRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ItemReturnDraft>>({});

  const [selectedReasonKey, setSelectedReasonKey] = useState<string | null>(
    null,
  );
  const [customReason, setCustomReason] = useState('');
  const [reasonModalVisible, setReasonModalVisible] = useState(false);

  const [refundMethod, setRefundMethod] = useState<ReturnRefundMethod>(
    initialCustomer || initialSale?.customer_id ? 'points' : 'cash',
  );
  const [refundModalVisible, setRefundModalVisible] = useState(false);
  const [pendingExchange, setPendingExchange] = useState(false);

  const [loading, setLoading] = useState(!initialSale?.items);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadReturnContext = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      const [fetchedSale, returnsList] = await Promise.all([
        fetchSaleById(saleId, accessToken),
        fetchReturns({ storeId, saleId }, accessToken),
      ]);

      const resolvedSale = fetchedSale ?? initialSale ?? null;
      if (!resolvedSale) {
        setLoadError('Original bill not found.');
        return;
      }

      setSale(resolvedSale);
      setPastReturns(returnsList);

      if (resolvedSale.customer_id && !initialCustomer) {
        const fetchedCustomer = await fetchCustomerById(
          resolvedSale.customer_id,
          accessToken,
        );
        if (fetchedCustomer) {
          setCustomer(fetchedCustomer);
        }
      }

      if (!resolvedSale.customer_id) {
        setRefundMethod('cash');
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load sale items for return.',
      );
    } finally {
      setLoading(false);
    }
  }, [saleId, storeId, initialSale, initialCustomer, accessToken]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadReturnContext();
  }, [isRestoring, loadReturnContext]);

  const returnedQtyBySaleItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const ret of pastReturns) {
      for (const item of ret.items ?? []) {
        map.set(
          item.sale_item_id,
          (map.get(item.sale_item_id) ?? 0) + Number(item.qty ?? 0),
        );
      }
    }
    return map;
  }, [pastReturns]);

  const canRefundAsPoints = Boolean(sale?.customer_id);

  const selectedReasonOption = useMemo(
    () =>
      RETURN_REASON_OPTIONS.find(opt => opt.key === selectedReasonKey) ?? null,
    [selectedReasonKey],
  );

  const resolvedReasonText = useMemo(() => {
    if (!selectedReasonOption) {
      return null;
    }
    if (selectedReasonOption.key === 'other') {
      return customReason.trim() || 'Other';
    }
    return selectedReasonOption.label;
  }, [selectedReasonOption, customReason]);

  const handleAdjustReturnQty = (
    saleItemId: string,
    delta: number,
    maxQty: number,
    unitRefund: number,
  ) => {
    setDrafts(prev => {
      const currentQty = prev[saleItemId]?.qty ?? 0;
      const nextQty = Math.max(0, Math.min(maxQty, currentQty + delta));
      const nextRefund = roundTwoDecimals(nextQty * unitRefund);
      return {
        ...prev,
        [saleItemId]: {
          qty: nextQty,
          refundText: nextQty > 0 ? String(nextRefund) : '0',
        },
      };
    });
    if (submitError) {
      setSubmitError(null);
    }
  };

  const handleChangeRefundText = (saleItemId: string, text: string) => {
    setDrafts(prev => ({
      ...prev,
      [saleItemId]: {
        qty: prev[saleItemId]?.qty ?? 0,
        refundText: text,
      },
    }));
  };

  const selectedItems = useMemo(() => {
    const list: Array<{
      sale_item_id: string;
      qty: number;
      refund_amount: number;
    }> = [];

    for (const item of sale?.items ?? []) {
      const draft = drafts[item.id];
      if (!draft || draft.qty <= 0) {
        continue;
      }
      const parsedRefund = Number(draft.refundText.trim());
      list.push({
        sale_item_id: item.id,
        qty: draft.qty,
        refund_amount:
          Number.isFinite(parsedRefund) && parsedRefund >= 0 ? parsedRefund : 0,
      });
    }

    return list;
  }, [sale?.items, drafts]);

  const totalRefund = useMemo(
    () =>
      roundTwoDecimals(
        selectedItems.reduce((sum, item) => sum + item.refund_amount, 0),
      ),
    [selectedItems],
  );

  const openRefundPrompt = (proceedToExchange: boolean) => {
    if (submitLockRef.current || !sale) {
      return;
    }

    setSubmitError(null);

    if (selectedItems.length === 0) {
      setSubmitError('Select at least one item quantity to return.');
      return;
    }

    for (const item of sale.items ?? []) {
      const draft = drafts[item.id];
      if (!draft || draft.qty <= 0) {
        continue;
      }
      const parsed = Number(draft.refundText.trim());
      if (!Number.isFinite(parsed) || parsed < 0) {
        setSubmitError('Enter a valid non-negative refund amount.');
        return;
      }
    }

    if (!canRefundAsPoints) {
      setRefundMethod('cash');
    }
    setPendingExchange(proceedToExchange);
    setRefundModalVisible(true);
  };

  const handleConfirmSubmitReturn = async () => {
    if (submitLockRef.current || !sale) {
      return;
    }

    if (refundMethod === 'points' && !sale.customer_id) {
      setRefundModalVisible(false);
      setSubmitError(
        'Loyalty points refund requires a customer linked to this bill.',
      );
      return;
    }

    setRefundModalVisible(false);
    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      await createReturn(
        {
          store_id: storeId,
          staff_id: staffId,
          sale_id: sale.id,
          reason: resolvedReasonText,
          refund_method: refundMethod,
          items: selectedItems,
        },
        accessToken,
      );

      if (pendingExchange) {
        let latestCustomer = customer;
        if (sale.customer_id) {
          latestCustomer =
            (await fetchCustomerById(sale.customer_id, accessToken)) ??
            (customer
              ? {
                  ...customer,
                  points_balance:
                    customer.points_balance +
                    (refundMethod === 'points' ? Math.floor(totalRefund) : 0),
                }
              : null);
        }

        navigation.replace('CreateBill', {
          initialCustomer: latestCustomer,
          ...(refundMethod === 'points'
            ? { initialPointsToRedeem: Math.floor(totalRefund) }
            : {}),
          exchangeFromBillNo: sale.bill_no,
        });
        return;
      }

      Alert.alert(
        'Return Processed',
        refundMethod === 'points'
          ? `Credited ${Math.floor(totalRefund)} loyalty point(s) to customer.`
          : `Refunded ${formatMoney(totalRefund)} in cash.`,
      );
      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to process return. Please retry.',
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (loading && !sale?.items) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="return-loading">
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.mutedText}>Loading sale items...</Text>
      </SafeAreaView>
    );
  }

  if (loadError && !sale) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="return-load-error">
        <Text style={styles.errorText}>{loadError}</Text>
        <Pressable style={styles.primaryButton} onPress={loadReturnContext}>
          <Text style={styles.primaryButtonText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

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
          {submitError ? (
            <View style={styles.errorBox} testID="return-submit-error">
              <Text style={styles.errorText}>{submitError}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.title} testID="return-bill-title">
              Return Items — Bill #{sale?.bill_no}
            </Text>
            <Text style={styles.subtitle}>
              {customer
                ? `${customer.name || 'Customer'} (${customer.phone}) • Current Points: ${customer.points_balance}`
                : 'Walk-in Customer'}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Select Items to Return</Text>

            {(sale?.items ?? []).length === 0 ? (
              <Text style={styles.mutedText}>No items found on this bill.</Text>
            ) : (
              (sale?.items ?? []).map(item => {
                const returnedAlready =
                  returnedQtyBySaleItemId.get(item.id) ?? 0;
                const remainingQty = Math.max(0, item.qty - returnedAlready);
                const unitRefund =
                  item.qty > 0
                    ? roundTwoDecimals(Number(item.line_total) / item.qty)
                    : Number(item.unit_price);
                const draft = drafts[item.id] ?? { qty: 0, refundText: '0' };
                const info = variantLabels?.[item.variant_id];
                const label = info
                  ? `${info.productName} (${info.colour} / ${info.size})`
                  : `Variant ${item.variant_id.slice(0, 8)}`;

                return (
                  <View
                    key={item.id}
                    testID={`return-item-${item.id}`}
                    style={styles.itemCard}
                  >
                    <View style={styles.itemHeader}>
                      <View style={styles.flex}>
                        <Text style={styles.itemTitle}>{label}</Text>
                        <Text style={styles.metaText}>
                          Sold: {item.qty} • Returned: {returnedAlready} •
                          Returnable: {remainingQty} ({formatMoney(unitRefund)}
                          /pc)
                        </Text>
                      </View>
                      <View style={styles.stepper}>
                        <Pressable
                          testID={`return-dec-${item.id}`}
                          disabled={draft.qty <= 0 || isSubmitting}
                          onPress={() =>
                            handleAdjustReturnQty(
                              item.id,
                              -1,
                              remainingQty,
                              unitRefund,
                            )
                          }
                          style={styles.stepBtn}
                        >
                          <Text style={styles.stepBtnText}>-</Text>
                        </Pressable>
                        <Text
                          testID={`return-qty-${item.id}`}
                          style={styles.stepValue}
                        >
                          {draft.qty}
                        </Text>
                        <Pressable
                          testID={`return-inc-${item.id}`}
                          disabled={draft.qty >= remainingQty || isSubmitting}
                          onPress={() =>
                            handleAdjustReturnQty(
                              item.id,
                              1,
                              remainingQty,
                              unitRefund,
                            )
                          }
                          style={styles.stepBtn}
                        >
                          <Text style={styles.stepBtnText}>+</Text>
                        </Pressable>
                      </View>
                    </View>

                    {draft.qty > 0 ? (
                      <View style={styles.refundAmountRow}>
                        <Text style={styles.label}>Refund Amount (₹)</Text>
                        <TextInput
                          testID={`return-refund-input-${item.id}`}
                          style={styles.refundInput}
                          value={draft.refundText}
                          onChangeText={text =>
                            handleChangeRefundText(item.id, text)
                          }
                          keyboardType="decimal-pad"
                          editable={!isSubmitting}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Return Reason & Total</Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Reason</Text>
              <Pressable
                testID="return-reason-selector"
                disabled={isSubmitting}
                style={styles.dropdownButton}
                onPress={() => setReasonModalVisible(true)}
              >
                <Text
                  style={[
                    styles.dropdownText,
                    !selectedReasonOption && styles.dropdownPlaceholder,
                  ]}
                >
                  {selectedReasonOption
                    ? selectedReasonOption.label
                    : 'Select return reason'}
                </Text>
                <Text style={styles.dropdownChevron}>▾</Text>
              </Pressable>
            </View>

            {selectedReasonKey === 'other' ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Specify Reason</Text>
                <TextInput
                  testID="return-reason-custom-input"
                  style={styles.input}
                  value={customReason}
                  onChangeText={setCustomReason}
                  placeholder="Enter custom return reason"
                  placeholderTextColor="#94A3B8"
                  editable={!isSubmitting}
                />
              </View>
            ) : null}

            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>Total Return Value</Text>
              <Text style={styles.summaryValue} testID="return-total-refund">
                {formatMoney(totalRefund)}
              </Text>
            </View>
          </View>

          <Pressable
            testID="submit-return-button"
            disabled={isSubmitting || selectedItems.length === 0}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
              (isSubmitting || selectedItems.length === 0) && styles.disabled,
            ]}
            onPress={() => openRefundPrompt(false)}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>Process Return</Text>
            )}
          </Pressable>

          <Pressable
            testID="submit-return-and-exchange-button"
            disabled={isSubmitting || selectedItems.length === 0}
            style={({ pressed }) => [
              styles.exchangeButton,
              pressed && styles.pressed,
              (isSubmitting || selectedItems.length === 0) && styles.disabled,
            ]}
            onPress={() => openRefundPrompt(true)}
          >
            <Text style={styles.exchangeButtonText}>
              Return & Exchange (Create New Bill)
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Reason Dropdown Modal */}
      <Modal
        visible={reasonModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setReasonModalVisible(false)}
      >
        <View style={styles.modalOverlay} testID="return-reason-modal">
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Return Reason</Text>
              <Pressable
                testID="return-reason-close"
                style={styles.modalCloseBtn}
                onPress={() => setReasonModalVisible(false)}
              >
                <Text style={styles.modalCloseText}>Close</Text>
              </Pressable>
            </View>

            <FlatList
              data={RETURN_REASON_OPTIONS}
              keyExtractor={item => item.key}
              style={styles.reasonList}
              renderItem={({ item }) => {
                const isSelected = selectedReasonKey === item.key;
                return (
                  <Pressable
                    testID={`return-reason-option-${item.key}`}
                    style={[
                      styles.reasonOptionRow,
                      isSelected && styles.reasonOptionRowSelected,
                    ]}
                    onPress={() => {
                      setSelectedReasonKey(item.key);
                      if (item.key !== 'other') {
                        setCustomReason('');
                      }
                      setReasonModalVisible(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.reasonOptionText,
                        isSelected && styles.reasonOptionTextSelected,
                      ]}
                    >
                      {item.label}
                    </Text>
                    {isSelected ? <Text style={styles.checkMark}>✓</Text> : null}
                  </Pressable>
                );
              }}
            />

            {selectedReasonKey ? (
              <Pressable
                testID="return-reason-clear"
                style={styles.clearReasonBtn}
                onPress={() => {
                  setSelectedReasonKey(null);
                  setCustomReason('');
                  setReasonModalVisible(false);
                }}
              >
                <Text style={styles.clearReasonText}>Clear reason</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Refund Type Confirmation Modal */}
      <Modal
        visible={refundModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRefundModalVisible(false)}
      >
        <View style={styles.modalOverlay} testID="return-refund-modal">
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select Refund Type</Text>
            <Text style={styles.modalSubtitle}>
              {pendingExchange
                ? 'Choose how to credit this return before creating the exchange bill:'
                : 'Choose how to refund this return to the customer:'}
            </Text>

            <View style={styles.modalSummaryBox}>
              <Text style={styles.summaryLabel}>
                {refundMethod === 'points'
                  ? 'Points to Credit'
                  : 'Cash Refund Amount'}
              </Text>
              <Text style={styles.summaryValue}>
                {refundMethod === 'points'
                  ? `${Math.floor(totalRefund)} pts`
                  : formatMoney(totalRefund)}
              </Text>
            </View>

            <View style={styles.refundChoiceGroup}>
              <Pressable
                testID="return-method-cash"
                onPress={() => setRefundMethod('cash')}
                style={[
                  styles.refundChoiceCard,
                  refundMethod === 'cash' && styles.refundChoiceCardSelected,
                ]}
              >
                <View style={styles.flex}>
                  <Text
                    style={[
                      styles.refundChoiceTitle,
                      refundMethod === 'cash' &&
                        styles.refundChoiceTitleSelected,
                    ]}
                  >
                    Cash Refund
                  </Text>
                  <Text style={styles.metaText}>
                    Pay {formatMoney(totalRefund)} in cash to customer
                  </Text>
                </View>
                {refundMethod === 'cash' ? (
                  <Text style={styles.checkMark}>✓</Text>
                ) : null}
              </Pressable>

              <Pressable
                testID="return-method-points"
                disabled={!canRefundAsPoints}
                onPress={() => setRefundMethod('points')}
                style={[
                  styles.refundChoiceCard,
                  refundMethod === 'points' && styles.refundChoiceCardSelected,
                  !canRefundAsPoints && styles.disabled,
                ]}
              >
                <View style={styles.flex}>
                  <Text
                    style={[
                      styles.refundChoiceTitle,
                      refundMethod === 'points' &&
                        styles.refundChoiceTitleSelected,
                    ]}
                  >
                    Loyalty Points (1 pt = ₹1)
                  </Text>
                  <Text style={styles.metaText}>
                    {canRefundAsPoints
                      ? `Credit ${Math.floor(totalRefund)} pts to ${customer?.name || 'customer'}`
                      : 'Requires a customer linked to this bill'}
                  </Text>
                </View>
                {refundMethod === 'points' ? (
                  <Text style={styles.checkMark}>✓</Text>
                ) : null}
              </Pressable>
            </View>

            <View style={styles.modalActions}>
              <Pressable
                testID="return-refund-cancel"
                style={styles.modalCancelButton}
                onPress={() => setRefundModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                testID="return-refund-confirm"
                style={styles.modalConfirmButton}
                onPress={() => {
                  handleConfirmSubmitReturn();
                }}
              >
                <Text style={styles.modalConfirmText}>
                  {pendingExchange ? 'Confirm & Exchange' : 'Confirm Return'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    paddingBottom: 32,
    gap: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  itemCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  stepValue: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  refundAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
  },
  refundInput: {
    width: 110,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    textAlign: 'right',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  dropdownButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
    gap: 8,
  },
  dropdownText: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '500',
  },
  dropdownPlaceholder: {
    color: '#94A3B8',
    fontWeight: '400',
  },
  dropdownChevron: {
    fontSize: 13,
    color: '#64748B',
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
  summaryBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  summaryLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E40AF',
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  exchangeButton: {
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  exchangeButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F1F5F9',
    gap: 12,
  },
  mutedText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 18,
    gap: 12,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  modalCloseBtn: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  modalCloseText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  reasonList: {
    maxHeight: 280,
  },
  reasonOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    backgroundColor: '#FFFFFF',
  },
  reasonOptionRowSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  reasonOptionText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#0F172A',
  },
  reasonOptionTextSelected: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
  checkMark: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  clearReasonBtn: {
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  clearReasonText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
  },
  modalSummaryBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  refundChoiceGroup: {
    gap: 10,
  },
  refundChoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  refundChoiceCardSelected: {
    backgroundColor: '#EFF6FF',
    borderColor: '#2563EB',
  },
  refundChoiceTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  refundChoiceTitleSelected: {
    color: '#1D4ED8',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalCancelButton: {
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  modalCancelText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  modalConfirmButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  modalConfirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
