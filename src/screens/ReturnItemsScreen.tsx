import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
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
  const { tenant, accessToken, isRestoring } = useAuth();
  const storeId = tenant?.storeId ?? STATIC_STORE_ID;

  const submitLockRef = useRef(false);

  const [sale, setSale] = useState<SaleRecord | null>(initialSale ?? null);
  const [customer, setCustomer] = useState<CustomerRecord | null>(
    initialCustomer ?? null,
  );
  const [pastReturns, setPastReturns] = useState<ReturnRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ItemReturnDraft>>({});
  const [reason, setReason] = useState('');
  const [refundMethod, setRefundMethod] = useState<ReturnRefundMethod>(
    initialCustomer || initialSale?.customer_id ? 'points' : 'cash',
  );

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

  const handleSubmitReturn = async (proceedToExchange: boolean) => {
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

    if (refundMethod === 'points' && !sale.customer_id) {
      setSubmitError(
        'Loyalty points refund requires a customer linked to this bill.',
      );
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      await createReturn(
        {
          store_id: storeId,
          staff_id: STATIC_STAFF_ID,
          sale_id: sale.id,
          reason: reason.trim() || null,
          refund_method: refundMethod,
          items: selectedItems,
        },
        accessToken,
      );

      if (proceedToExchange) {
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
            <Text style={styles.sectionTitle}>Refund Method & Reason</Text>

            <View style={styles.methodRow}>
              <Pressable
                testID="return-method-cash"
                disabled={isSubmitting}
                onPress={() => setRefundMethod('cash')}
                style={[
                  styles.methodChip,
                  refundMethod === 'cash' && styles.methodChipSelected,
                ]}
              >
                <Text
                  style={[
                    styles.methodChipText,
                    refundMethod === 'cash' && styles.methodChipTextSelected,
                  ]}
                >
                  Cash Refund
                </Text>
              </Pressable>

              <Pressable
                testID="return-method-points"
                disabled={!canRefundAsPoints || isSubmitting}
                onPress={() => setRefundMethod('points')}
                style={[
                  styles.methodChip,
                  refundMethod === 'points' && styles.methodChipSelected,
                  !canRefundAsPoints && styles.disabled,
                ]}
              >
                <Text
                  style={[
                    styles.methodChipText,
                    refundMethod === 'points' && styles.methodChipTextSelected,
                  ]}
                >
                  Loyalty Points (1 pt = ₹1)
                </Text>
              </Pressable>
            </View>

            {!canRefundAsPoints ? (
              <Text style={styles.hintText}>
                Loyalty points refund requires a customer on this bill.
              </Text>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Reason (Optional)</Text>
              <TextInput
                testID="return-reason-input"
                style={styles.input}
                value={reason}
                onChangeText={setReason}
                placeholder="e.g. Size issue, colour mismatch"
                placeholderTextColor="#94A3B8"
                editable={!isSubmitting}
              />
            </View>

            <View style={styles.summaryBox}>
              <Text style={styles.summaryLabel}>
                {refundMethod === 'points'
                  ? 'Total Points to Credit'
                  : 'Total Cash Refund'}
              </Text>
              <Text style={styles.summaryValue} testID="return-total-refund">
                {refundMethod === 'points'
                  ? `${Math.floor(totalRefund)} pts`
                  : formatMoney(totalRefund)}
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
            onPress={() => handleSubmitReturn(false)}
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
            onPress={() => handleSubmitReturn(true)}
          >
            <Text style={styles.exchangeButtonText}>
              Return & Exchange (Create New Bill)
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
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
  methodRow: {
    flexDirection: 'row',
    gap: 8,
  },
  methodChip: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  methodChipSelected: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  methodChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  methodChipTextSelected: {
    color: '#FFFFFF',
  },
  hintText: {
    fontSize: 12,
    color: '#92400E',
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
});
