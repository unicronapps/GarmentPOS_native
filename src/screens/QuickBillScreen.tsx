import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Divider, IconButton, Text } from 'react-native-paper';
import { CustomerFields } from '../components/billing/CustomerFields';
import {
  PaymentMethodPicker,
  UpiQr,
} from '../components/billing/PaymentDetails';
import { QuickBillKeypad } from '../components/billing/QuickBillKeypad';
import {
  AppModal,
  FormField,
  KeyboardScreen,
  Notice,
  Section,
  SellButton,
} from '../components/ui';
import { STATIC_STAFF_ID, STATIC_STORE_ID } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useBillCustomer } from '../hooks/useBillCustomer';
import { useDiscardWarning } from '../hooks/useDiscardWarning';
import { useKeyboardVisible } from '../hooks/useKeyboardVisible';
import { RootStackParamList } from '../navigation/types';
import { createSale } from '../services/salesService';
import { colors, spacing } from '../theme';
import { layout } from '../theme/layout';
import { CustomSaleItemRequest, PaymentMethod } from '../types/billing';
import { notifyError } from '../utils/feedback';
import { formatMoney } from '../utils/format';
import {
  formatQuickBillText,
  parseQuickBill,
  pressQuickBillKey,
  QuickBillKey,
  removeQuickBillTerm,
} from '../utils/quickBill';
import { playSaleFeedback } from '../utils/scanFeedback';

type Props = NativeStackScreenProps<RootStackParamList, 'QuickBill'>;

/** Bill typed like a calculation, without picking any products. */
export function QuickBillScreen({ navigation }: Props) {
  const { tenant, staff, store, accessToken } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;
  const staffId = staff?.id ?? STATIC_STAFF_ID;

  const submitLockRef = useRef(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const keyboardVisible = useKeyboardVisible();

  const [text, setText] = useState('');
  /** Optional item names, by position in the calculation. */
  const [names, setNames] = useState<Record<number, string>>({});
  const [naming, setNaming] = useState<{ index: number; text: string } | null>(
    null,
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const bill = useMemo(() => parseQuickBill(text), [text]);
  const clearError = useCallback(() => setSubmitError(null), []);
  const { resolveCustomer, fields: customerFields } = useBillCustomer({
    storeId,
    accessToken,
    submitLockRef,
    onChange: clearError,
  });
  const allowLeave = useDiscardWarning(navigation, text !== '', submitLockRef);

  const changeText = useCallback((update: (prev: string) => string) => {
    if (submitLockRef.current) {
      return;
    }
    setSubmitError(null);
    setText(update);
  }, []);

  const handleKey = useCallback(
    (key: QuickBillKey) => changeText(prev => pressQuickBillKey(prev, key)),
    [changeText],
  );

  // A deleted line must not pass its name on to the next one typed there
  const termCount = bill.terms.length;
  const [lastTermCount, setLastTermCount] = useState(0);
  if (termCount !== lastTermCount) {
    setLastTermCount(termCount);
    if (termCount < lastTermCount) {
      setNames(prev =>
        Object.fromEntries(
          Object.entries(prev).filter(([index]) => Number(index) < termCount),
        ),
      );
    }
  }

  const handleRemove = (index: number) => {
    changeText(prev => removeQuickBillTerm(prev, bill.terms[index]));
    setNames(prev => {
      const next: Record<number, string> = {};
      for (const [key, name] of Object.entries(prev)) {
        const position = Number(key);
        if (position !== index) {
          next[position > index ? position - 1 : position] = name;
        }
      }
      return next;
    });
  };

  const handleSaveName = () => {
    if (naming) {
      setNames(prev => ({ ...prev, [naming.index]: naming.text.trim() }));
      setNaming(null);
    }
  };

  const items: CustomSaleItemRequest[] = bill.terms.flatMap((term, index) =>
    term.kind === 'item' && term.amount > 0
      ? [
          {
            is_custom: true,
            ...(names[index] ? { item_name: names[index] } : {}),
            qty: term.qty,
            unit_price: term.unitPrice,
          },
        ]
      : [],
  );
  const canSubmit = items.length > 0 && bill.total > 0 && !bill.error;

  const handleCheckout = async () => {
    if (submitLockRef.current || !canSubmit) {
      return;
    }
    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const customer = await resolveCustomer();
      const sale = await createSale(
        {
          store_id: storeId,
          staff_id: staffId,
          ...(customer ? { customer_id: customer.id } : {}),
          items,
          discount: bill.discount,
          payments: [{ method: paymentMethod, amount: bill.total }],
        },
        accessToken,
      );
      playSaleFeedback();
      allowLeave();
      navigation.replace('BillSuccess', { sale, customer, variantLabels: {} });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to create bill. Please retry.';
      setSubmitError(message);
      notifyError('Bill not created', message);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const message = bill.error ?? submitError;
  // Keeps the line being typed, or the QR, in view
  const scrollToEnd = () => scrollRef.current?.scrollToEnd({ animated: false });

  return (
    <KeyboardScreen
      scrollRef={scrollRef}
      footer={
        <View style={styles.footer}>
          {message ? (
            <Notice tone="danger" textTestID="quick-bill-error">
              {message}
            </Notice>
          ) : null}
          {!keyboardVisible ? (
            <>
              <Text
                variant="titleLarge"
                numberOfLines={1}
                ellipsizeMode="head"
                style={[styles.calculation, !text && styles.placeholder]}
                testID="quick-bill-text"
              >
                {text ? formatQuickBillText(text) : 'Price × quantity'}
              </Text>
              <QuickBillKeypad disabled={isSubmitting} onKey={handleKey} />
              <PaymentMethodPicker
                method={paymentMethod}
                disabled={isSubmitting}
                onChange={setPaymentMethod}
              />
            </>
          ) : null}
          <View style={styles.footerRow}>
            <View style={layout.flex}>
              <Text variant="bodySmall" style={layout.muted}>
                Total
              </Text>
              <Text
                variant="headlineSmall"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.total}
                testID="quick-bill-total"
              >
                {formatMoney(bill.total)}
              </Text>
            </View>
            <SellButton
              testID="quick-bill-create"
              icon="check"
              style={styles.create}
              loading={isSubmitting}
              disabled={!canSubmit || isSubmitting}
              onPress={handleCheckout}
            >
              Create bill
            </SellButton>
          </View>
        </View>
      }
      modals={
        <AppModal
          visible={naming !== null}
          title="Item name"
          closeTestID="quick-name-close"
          onClose={() => setNaming(null)}
          footer={
            <Button
              testID="quick-name-save"
              mode="contained"
              onPress={handleSaveName}
            >
              Save
            </Button>
          }
        >
          <FormField
            testID="quick-name-input"
            label="Name on the bill (optional)"
            value={naming?.text ?? ''}
            onChangeText={value =>
              setNaming(prev => prev && { ...prev, text: value })
            }
            autoFocus
            autoCapitalize="sentences"
            maxLength={60}
            returnKeyType="done"
            onSubmitEditing={handleSaveName}
          />
        </AppModal>
      }
    >
      <CustomerFields {...customerFields} disabled={isSubmitting} />

      {bill.terms.length > 0 ? (
        <Section style={styles.lines}>
          <View onLayout={scrollToEnd}>
            {bill.terms.map((term, index) => {
              const isItem = term.kind === 'item';
              const name = names[index];
              return (
                <View key={index}>
                  {index > 0 ? <Divider /> : null}
                  <View style={styles.line}>
                    <Pressable
                      testID={`quick-line-${index}`}
                      accessibilityRole={isItem ? 'button' : undefined}
                      accessibilityHint={isItem ? 'Change the name' : undefined}
                      disabled={!isItem || isSubmitting}
                      style={styles.lineName}
                      onPress={() => setNaming({ index, text: name ?? '' })}
                    >
                      <Text
                        variant="titleSmall"
                        numberOfLines={1}
                        style={name || !isItem ? layout.bold : styles.addName}
                      >
                        {isItem ? name || 'Add name' : 'Discount'}
                      </Text>
                      {isItem || term.percent !== null ? (
                        <Text variant="bodySmall" style={layout.muted}>
                          {isItem
                            ? `${term.qty} × ${formatMoney(term.unitPrice)}`
                            : `${term.percent}% off`}
                        </Text>
                      ) : null}
                    </Pressable>
                    <Text
                      variant="titleSmall"
                      style={[layout.amount, !isItem && styles.discount]}
                    >
                      {isItem ? '' : '-'}
                      {formatMoney(term.amount)}
                    </Text>
                    <IconButton
                      testID={`quick-line-remove-${index}`}
                      icon="close"
                      size={18}
                      iconColor={colors.textMuted}
                      style={styles.remove}
                      accessibilityLabel="Remove line"
                      disabled={
                        isSubmitting ||
                        // A calculation cannot start with a discount
                        (index === 0 && bill.terms[1]?.kind === 'discount')
                      }
                      onPress={() => handleRemove(index)}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </Section>
      ) : null}

      {paymentMethod === 'upi' && canSubmit ? (
        <View onLayout={scrollToEnd}>
          <UpiQr
            upiId={store?.upi_id}
            storeName={store?.name ?? tenant?.storeName ?? ''}
            total={bill.total}
          />
        </View>
      ) : null}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  footer: { flex: 1, gap: spacing.sm },
  footerRow: { ...layout.row, gap: spacing.md },
  calculation: {
    textAlign: 'right',
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  placeholder: { color: colors.textMuted, fontWeight: '500' },
  total: {
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  create: { minWidth: 160 },
  lines: { padding: 0, gap: 0 },
  line: { ...layout.row, minHeight: 48, paddingLeft: spacing.md },
  lineName: { flex: 1, minHeight: 48, justifyContent: 'center' },
  addName: { color: colors.primary },
  discount: { color: colors.danger },
  remove: { margin: 0, width: 44, height: 44 },
});
