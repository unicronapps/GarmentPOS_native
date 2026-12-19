import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Divider, Icon, Text } from 'react-native-paper';
import QRCode from 'react-native-qrcode-svg';
import { colors, radius, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { PaymentMethod } from '../../types/billing';
import { haptics } from '../../utils/feedback';
import { formatMoney } from '../../utils/format';
import { buildUpiPaymentUri, quickCashAmounts } from '../../utils/upi';
import {
  AppModal,
  FormField,
  InfoRow,
  Notice,
  SelectChip,
  SellButton,
} from '../ui';

const METHODS: Array<{ key: PaymentMethod; label: string; icon: string }> = [
  { key: 'cash', label: 'Cash', icon: 'cash' },
  { key: 'upi', label: 'UPI', icon: 'qrcode' },
  { key: 'card', label: 'Card', icon: 'credit-card-outline' },
];

interface PaymentSheetProps {
  visible: boolean;
  subtotal: number;
  discount: number;
  points: number;
  total: number;
  discountText: string;
  pointsText: string;
  /** Points the customer can use on this bill; 0 hides the field. */
  pointsBalance: number;
  method: PaymentMethod;
  reference: string;
  cashReceivedText: string;
  cashReceived: number | null;
  upiId?: string | null;
  storeName: string;
  error: string | null;
  isSubmitting: boolean;
  onChangeDiscount: (text: string) => void;
  onChangePoints: (text: string) => void;
  onChangeMethod: (method: PaymentMethod) => void;
  onChangeReference: (text: string) => void;
  onChangeCashReceived: (text: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function PaymentSheet({
  visible,
  subtotal,
  discount,
  points,
  total,
  discountText,
  pointsText,
  pointsBalance,
  method,
  reference,
  cashReceivedText,
  cashReceived,
  upiId,
  storeName,
  error,
  isSubmitting,
  onChangeDiscount,
  onChangePoints,
  onChangeMethod,
  onChangeReference,
  onChangeCashReceived,
  onConfirm,
  onClose,
}: PaymentSheetProps) {
  const maxPoints = Math.max(
    0,
    Math.min(pointsBalance, Math.floor(subtotal - discount)),
  );
  const change = cashReceived === null ? 0 : cashReceived - total;
  const isShort = method === 'cash' && change < 0;

  return (
    <AppModal
      visible={visible}
      variant="sheet"
      title="Take payment"
      testID="bill-payment-sheet"
      closeTestID="bill-payment-close"
      scrollable
      onClose={onClose}
      footer={
        <SellButton
          testID="bill-checkout-button"
          icon="check"
          style={layout.flex}
          loading={isSubmitting}
          disabled={isSubmitting || isShort}
          onPress={onConfirm}
        >
          {total > 0 ? `${formatMoney(total)} received` : 'Complete bill'}
        </SellButton>
      }
    >
      <Text
        variant="displaySmall"
        style={styles.total}
        testID="bill-payment-total"
      >
        {formatMoney(total)}
      </Text>

      {error ? (
        <Notice tone="danger" testID="bill-submit-error">
          {error}
        </Notice>
      ) : null}

      <View style={layout.rowTop}>
        <FormField
          testID="bill-discount-input"
          label="Discount"
          prefix="₹"
          style={layout.flex}
          value={discountText}
          onChangeText={onChangeDiscount}
          placeholder="0"
          keyboardType="decimal-pad"
          editable={!isSubmitting}
        />
        {pointsBalance > 0 ? (
          <View style={layout.flex}>
            <FormField
              testID="bill-points-input"
              label={`Points (${pointsBalance} available)`}
              value={pointsText}
              onChangeText={onChangePoints}
              placeholder="0"
              keyboardType="number-pad"
              editable={!isSubmitting}
            />
            {maxPoints > 0 && points !== maxPoints ? (
              <Button
                testID="bill-points-max"
                compact
                disabled={isSubmitting}
                onPress={() => onChangePoints(String(maxPoints))}
              >
                Use {maxPoints}
              </Button>
            ) : null}
          </View>
        ) : null}
      </View>

      {discount > 0 || points > 0 ? (
        <View style={layout.stack}>
          <InfoRow label="Subtotal" valueTestID="bill-subtotal">
            {formatMoney(subtotal)}
          </InfoRow>
          {discount > 0 ? (
            <InfoRow label="Discount">-{formatMoney(discount)}</InfoRow>
          ) : null}
          {points > 0 ? (
            <InfoRow label="Points used">-{formatMoney(points)}</InfoRow>
          ) : null}
        </View>
      ) : null}

      {total > 0 ? (
        <>
          <Divider />
          <View style={layout.row} accessibilityRole="radiogroup">
            {METHODS.map(option => {
              const selected = option.key === method;
              return (
                <Pressable
                  key={option.key}
                  testID={`payment-method-${option.key}`}
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: selected,
                    disabled: isSubmitting,
                  }}
                  disabled={isSubmitting}
                  style={[styles.method, selected && styles.methodSelected]}
                  onPress={() => {
                    haptics.tap();
                    onChangeMethod(option.key);
                  }}
                >
                  <Icon
                    source={option.icon}
                    size={28}
                    color={selected ? colors.primary : colors.textSecondary}
                  />
                  <Text
                    variant="titleSmall"
                    style={[
                      styles.methodLabel,
                      selected && styles.methodLabelSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {method === 'cash' ? (
            <>
              <View style={layout.wrap}>
                {quickCashAmounts(total).map(amount => (
                  <SelectChip
                    key={amount}
                    testID={`cash-quick-${amount}`}
                    selected={cashReceived === amount}
                    disabled={isSubmitting}
                    onPress={() => onChangeCashReceived(String(amount))}
                  >
                    {amount === total ? 'Exact' : formatMoney(amount)}
                  </SelectChip>
                ))}
              </View>
              <FormField
                testID="cash-received-input"
                label="Cash received (optional)"
                prefix="₹"
                value={cashReceivedText}
                onChangeText={onChangeCashReceived}
                keyboardType="decimal-pad"
                editable={!isSubmitting}
              />
              {isShort ? (
                <Notice tone="warning" textTestID="cash-short">
                  {`${formatMoney(-change)} short`}
                </Notice>
              ) : change > 0 ? (
                <Notice
                  tone="success"
                  icon="cash-refund"
                  textTestID="cash-change"
                >
                  {`Give ${formatMoney(change)} change`}
                </Notice>
              ) : null}
            </>
          ) : null}

          {method === 'upi' ? (
            upiId?.trim() ? (
              <View style={styles.qr} testID="upi-qr">
                <QRCode
                  value={buildUpiPaymentUri({
                    upiId,
                    payeeName: storeName,
                    amount: total,
                  })}
                  size={190}
                  color={colors.ink}
                  backgroundColor={colors.surface}
                />
                <Text variant="titleSmall">{upiId}</Text>
                <Text variant="bodySmall" style={styles.qrHint}>
                  Check that the money has arrived before you confirm.
                </Text>
              </View>
            ) : (
              <Notice tone="warning" testID="upi-missing">
                No UPI ID is saved for this store. Use your printed QR, then
                confirm here.
              </Notice>
            )
          ) : null}

          {method !== 'cash' ? (
            <FormField
              testID="payment-reference-input"
              label="Reference (optional)"
              value={reference}
              onChangeText={onChangeReference}
              placeholder="UPI / card transaction number"
              editable={!isSubmitting}
            />
          ) : null}
        </>
      ) : null}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  total: {
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  method: {
    flex: 1,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surfaceMuted,
  },
  methodSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryContainer,
  },
  methodLabel: { fontWeight: '700', color: colors.textSecondary },
  methodLabelSelected: { color: colors.onPrimaryContainer },
  qr: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  qrHint: { color: colors.textSecondary, textAlign: 'center' },
});
