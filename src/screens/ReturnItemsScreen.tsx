import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Divider, Text } from 'react-native-paper';
import { VariantLine } from '../components/billing/VariantLine';
import {
  AppModal,
  FormField,
  KeyboardScreen,
  Notice,
  OptionRow,
  QtyStepper,
  Section,
  SelectChip,
  StateView,
  StatTile,
} from '../components/ui';
import { STATIC_STAFF_ID, STATIC_STORE_ID } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useVariantLabels } from '../hooks/useVariantLabels';
import { RootStackParamList } from '../navigation/types';
import { fetchCustomerById } from '../services/customerService';
import { createReturn, fetchReturns } from '../services/returnsService';
import { fetchSaleById } from '../services/salesService';
import { saleItemLabel, saleItemName } from '../utils/saleItem';
import { layout } from '../theme/layout';
import { notifyError, notifySuccess } from '../utils/feedback';
import { formatMoney } from '../utils/format';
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

  const labels = useVariantLabels(
    (sale?.items ?? []).map(item => item.variant_id),
    variantLabels,
  );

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

  // The actions are pinned, so the inline error may be scrolled out of view
  const failSubmit = (message: string) => {
    setSubmitError(message);
    notifyError('Return not processed', message);
  };

  const openRefundPrompt = (proceedToExchange: boolean) => {
    if (submitLockRef.current || !sale) {
      return;
    }

    setSubmitError(null);

    if (selectedItems.length === 0) {
      failSubmit('Select at least one item quantity to return.');
      return;
    }

    for (const item of sale.items ?? []) {
      const draft = drafts[item.id];
      if (!draft || draft.qty <= 0) {
        continue;
      }
      const parsed = Number(draft.refundText.trim());
      if (!Number.isFinite(parsed) || parsed < 0) {
        failSubmit('Enter a valid non-negative refund amount.');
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
      failSubmit(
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

      notifySuccess(
        'Return Processed',
        refundMethod === 'points'
          ? `Credited ${Math.floor(totalRefund)} loyalty point(s) to customer.`
          : `Refunded ${formatMoney(totalRefund)} in cash.`,
      );

      if (pendingExchange) {
        let latestCustomer = customer;
        if (sale.customer_id) {
          latestCustomer =
            // The return is already saved: failing here would invite a second one
            (await fetchCustomerById(sale.customer_id, accessToken).catch(
              () => null,
            )) ??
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

      if (navigation.canGoBack()) {
        navigation.goBack();
      }
    } catch (err) {
      failSubmit(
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
      <StateView
        loading
        testID="return-loading"
        message="Loading sale items..."
      />
    );
  }

  if (loadError && !sale) {
    return (
      <StateView
        testID="return-load-error"
        tone="danger"
        icon="cloud-alert-outline"
        message={loadError}
        onRetry={loadReturnContext}
      />
    );
  }

  const isSubmitDisabled = isSubmitting || selectedItems.length === 0;
  const items = sale?.items ?? [];

  return (
    <KeyboardScreen
      footer={
        <View style={styles.footer}>
          <View style={layout.rowBetween}>
            <Text variant="bodyMedium" style={layout.secondary}>
              Total Return Value
            </Text>
            <Text
              variant="titleLarge"
              style={layout.amount}
              testID="return-total-refund"
            >
              {formatMoney(totalRefund)}
            </Text>
          </View>
          <View style={layout.row}>
            <Button
              testID="submit-return-button"
              mode="contained"
              compact
              style={layout.flex}
              contentStyle={styles.button}
              loading={isSubmitting}
              disabled={isSubmitDisabled}
              onPress={() => openRefundPrompt(false)}
            >
              Return
            </Button>
            <Button
              testID="submit-return-and-exchange-button"
              mode="contained-tonal"
              icon="swap-horizontal"
              compact
              style={layout.flex}
              contentStyle={styles.button}
              disabled={isSubmitDisabled}
              onPress={() => openRefundPrompt(true)}
            >
              Exchange
            </Button>
          </View>
        </View>
      }
      modals={
        <>
          {/* Refund Type Confirmation Modal */}
          <AppModal
            visible={refundModalVisible}
            onClose={() => setRefundModalVisible(false)}
            variant="sheet"
            title="How to refund?"
            subtitle={
              pendingExchange
                ? 'Choose how to credit this return before creating the exchange bill.'
                : 'Choose how to refund this return to the customer.'
            }
            testID="return-refund-modal"
            scrollable
            footer={
              <>
                <Button
                  testID="return-refund-cancel"
                  onPress={() => setRefundModalVisible(false)}
                >
                  Cancel
                </Button>
                <Button
                  testID="return-refund-confirm"
                  mode="contained"
                  onPress={() => {
                    handleConfirmSubmitReturn();
                  }}
                >
                  {pendingExchange ? 'Confirm & Exchange' : 'Confirm Return'}
                </Button>
              </>
            }
          >
            <View style={layout.row}>
              <StatTile
                label={
                  refundMethod === 'points'
                    ? 'Points to Credit'
                    : 'Cash Refund Amount'
                }
                tone={refundMethod === 'points' ? 'success' : 'warning'}
              >
                {refundMethod === 'points'
                  ? `${Math.floor(totalRefund)} pts`
                  : formatMoney(totalRefund)}
              </StatTile>
            </View>
            <OptionRow
              testID="return-method-cash"
              icon="cash-refund"
              title="Cash Refund"
              description={`Pay ${formatMoney(
                totalRefund,
              )} in cash to customer`}
              selected={refundMethod === 'cash'}
              onPress={() => setRefundMethod('cash')}
            />
            <OptionRow
              testID="return-method-points"
              icon="star-circle-outline"
              title="Loyalty Points (1 pt = ₹1)"
              description={
                canRefundAsPoints
                  ? `Credit ${Math.floor(totalRefund)} pts to ${
                      customer?.name || 'customer'
                    }`
                  : 'Requires a customer linked to this bill'
              }
              selected={refundMethod === 'points'}
              disabled={!canRefundAsPoints}
              onPress={() => setRefundMethod('points')}
            />
          </AppModal>
        </>
      }
    >
      {submitError ? (
        <Notice tone="danger" testID="return-submit-error">
          {submitError}
        </Notice>
      ) : null}

      <Section>
        <View>
          <Text
            variant="titleLarge"
            style={layout.bold}
            testID="return-bill-title"
          >
            Bill #{sale?.bill_no}
          </Text>
          <Text variant="bodyMedium" style={layout.secondary}>
            {customer
              ? `${customer.name || 'Customer'} (${
                  customer.phone
                }) • Current Points: ${customer.points_balance}`
              : 'Walk-in Customer'}
          </Text>
        </View>
      </Section>

      <Section title="What is coming back?" icon="tshirt-crew-outline">
        {items.length === 0 ? (
          <Text variant="bodyMedium" style={layout.muted}>
            No items found on this bill.
          </Text>
        ) : (
          items.map((item, index) => {
            const returnedAlready = returnedQtyBySaleItemId.get(item.id) ?? 0;
            const remainingQty = Math.max(0, item.qty - returnedAlready);
            const unitRefund =
              item.qty > 0
                ? roundTwoDecimals(Number(item.line_total) / item.qty)
                : Number(item.unit_price);
            const draft = drafts[item.id] ?? { qty: 0, refundText: '0' };
            const info = saleItemLabel(item, labels);

            return (
              <View
                key={item.id}
                testID={`return-item-${item.id}`}
                style={styles.item}
              >
                {index > 0 ? <Divider /> : null}
                <View style={layout.row}>
                  <View style={layout.flex}>
                    <Text variant="titleSmall" style={layout.bold}>
                      {saleItemName(item, info, index)}
                    </Text>
                    {info ? (
                      <VariantLine colour={info.colour} size={info.size} />
                    ) : null}
                    <Text variant="bodySmall" style={layout.muted}>
                      {remainingQty > 0
                        ? `${remainingQty} of ${
                            item.qty
                          } can be returned · ${formatMoney(unitRefund)} each`
                        : 'Already returned'}
                    </Text>
                  </View>
                  <QtyStepper
                    value={draft.qty}
                    valueTestID={`return-qty-${item.id}`}
                    decrementTestID={`return-dec-${item.id}`}
                    incrementTestID={`return-inc-${item.id}`}
                    decrementDisabled={draft.qty <= 0 || isSubmitting}
                    incrementDisabled={
                      draft.qty >= remainingQty || isSubmitting
                    }
                    onDecrement={() =>
                      handleAdjustReturnQty(
                        item.id,
                        -1,
                        remainingQty,
                        unitRefund,
                      )
                    }
                    onIncrement={() =>
                      handleAdjustReturnQty(
                        item.id,
                        1,
                        remainingQty,
                        unitRefund,
                      )
                    }
                  />
                </View>

                {draft.qty > 0 ? (
                  <FormField
                    testID={`return-refund-input-${item.id}`}
                    label="Refund Amount"
                    prefix="₹"
                    value={draft.refundText}
                    onChangeText={text => handleChangeRefundText(item.id, text)}
                    keyboardType="decimal-pad"
                    editable={!isSubmitting}
                  />
                ) : null}
              </View>
            );
          })
        )}
      </Section>

      <Section title="Why? (optional)" icon="comment-question-outline">
        <View style={layout.wrap}>
          {RETURN_REASON_OPTIONS.map(option => (
            <SelectChip
              key={option.key}
              testID={`return-reason-option-${option.key}`}
              selected={selectedReasonKey === option.key}
              disabled={isSubmitting}
              onPress={() =>
                setSelectedReasonKey(prev =>
                  prev === option.key ? null : option.key,
                )
              }
            >
              {option.label}
            </SelectChip>
          ))}
        </View>

        {selectedReasonKey === 'other' ? (
          <FormField
            testID="return-reason-custom-input"
            label="Specify Reason"
            value={customReason}
            onChangeText={setCustomReason}
            placeholder="Enter custom return reason"
            editable={!isSubmitting}
          />
        ) : null}
      </Section>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  footer: { flex: 1, gap: 10 },
  item: { gap: 10 },
  button: { minHeight: 50 },
});
