import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Icon, Text } from 'react-native-paper';
import QRCode from 'react-native-qrcode-svg';
import { colors, radius, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { PaymentMethod } from '../../types/billing';
import { haptics } from '../../utils/feedback';
import { formatMoney } from '../../utils/format';
import { buildUpiPaymentUri, quickCashAmounts } from '../../utils/upi';
import { FormField, InfoRow, Notice, Section, SelectChip } from '../ui';

const METHODS: Array<{ key: PaymentMethod; label: string; icon: string }> = [
  { key: 'cash', label: 'Cash', icon: 'cash' },
  { key: 'upi', label: 'UPI', icon: 'qrcode' },
  { key: 'card', label: 'Card', icon: 'credit-card-outline' },
];

/** Compact choice that stays pinned above the Create bill button. */
export const PaymentMethodPicker = memo(function PaymentMethodPickerView({
  method,
  disabled,
  onChange,
}: {
  method: PaymentMethod;
  disabled: boolean;
  onChange: (method: PaymentMethod) => void;
}) {
  return (
    <View style={layout.row} accessibilityRole="radiogroup">
      {METHODS.map(option => {
        const selected = option.key === method;
        return (
          <Pressable
            key={option.key}
            testID={`payment-method-${option.key}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            style={[styles.method, selected && styles.methodSelected]}
            onPress={() => {
              haptics.tap();
              onChange(option.key);
            }}
          >
            <Icon
              source={option.icon}
              size={18}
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
  );
});

/** QR that asks the customer's UPI app for the exact amount. */
export const UpiQr = memo(function UpiQrView({
  upiId,
  storeName,
  total,
}: {
  upiId?: string | null;
  storeName: string;
  total: number;
}) {
  if (!upiId?.trim()) {
    return (
      <Notice tone="warning" testID="upi-missing">
        No UPI ID is saved for this store. Use your printed QR.
      </Notice>
    );
  }
  return (
    <View style={styles.qr} testID="upi-qr">
      <QRCode
        value={buildUpiPaymentUri({
          upiId,
          payeeName: storeName,
          amount: total,
        })}
        size={160}
        color={colors.ink}
        backgroundColor={colors.surface}
      />
      <Text variant="bodySmall" style={styles.qrHint}>
        {upiId} · Check that the money has arrived before you create the bill.
      </Text>
    </View>
  );
});

interface PaymentDetailsProps {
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
  disabled: boolean;
  onChangeDiscount: (text: string) => void;
  onChangePoints: (text: string) => void;
  onChangeReference: (text: string) => void;
  onChangeCashReceived: (text: string) => void;
}

/** Discount, points and what the chosen payment method needs. All optional. */
export const PaymentDetails = memo(function PaymentDetailsView({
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
  disabled,
  onChangeDiscount,
  onChangePoints,
  onChangeReference,
  onChangeCashReceived,
}: PaymentDetailsProps) {
  const maxPoints = Math.max(
    0,
    Math.min(pointsBalance, Math.floor(subtotal - discount)),
  );
  const change = cashReceived === null ? 0 : cashReceived - total;

  return (
    <Section style={styles.card}>
      <View style={layout.rowTop}>
        <FormField
          testID="bill-discount-input"
          label="Discount"
          prefix="₹"
          style={layout.flex}
          value={discountText}
          onChangeText={onChangeDiscount}
          keyboardType="decimal-pad"
          editable={!disabled}
        />
        {pointsBalance > 0 ? (
          <View style={layout.flex}>
            <FormField
              testID="bill-points-input"
              label={`Points (of ${pointsBalance})`}
              value={pointsText}
              onChangeText={onChangePoints}
              keyboardType="number-pad"
              editable={!disabled}
            />
            {maxPoints > 0 && points !== maxPoints ? (
              <Button
                testID="bill-points-max"
                compact
                disabled={disabled}
                onPress={() => onChangePoints(String(maxPoints))}
              >
                Use {maxPoints}
              </Button>
            ) : null}
          </View>
        ) : null}
        {method === 'cash' && total > 0 ? (
          <FormField
            testID="cash-received-input"
            label="Cash given"
            prefix="₹"
            style={layout.flex}
            value={cashReceivedText}
            onChangeText={onChangeCashReceived}
            keyboardType="decimal-pad"
            editable={!disabled}
          />
        ) : null}
      </View>

      {discount > 0 || points > 0 ? (
        <View style={styles.summary}>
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

      {method === 'cash' && total > 0 ? (
        <>
          <View style={layout.wrap}>
            {quickCashAmounts(total).map(amount => (
              <SelectChip
                key={amount}
                testID={`cash-quick-${amount}`}
                selected={cashReceived === amount}
                disabled={disabled}
                onPress={() => onChangeCashReceived(String(amount))}
              >
                {amount === total ? 'Exact' : formatMoney(amount)}
              </SelectChip>
            ))}
          </View>
          {change < 0 ? (
            <Notice tone="warning" textTestID="cash-short">
              {`${formatMoney(-change)} short`}
            </Notice>
          ) : change > 0 ? (
            <Notice tone="success" icon="cash-refund" textTestID="cash-change">
              {`Give ${formatMoney(change)} change`}
            </Notice>
          ) : null}
        </>
      ) : null}

      {method !== 'cash' && total > 0 ? (
        <>
          <FormField
            testID="payment-reference-input"
            label="Transaction number (optional)"
            value={reference}
            onChangeText={onChangeReference}
            editable={!disabled}
          />
          {method === 'upi' ? (
            <UpiQr upiId={upiId} storeName={storeName} total={total} />
          ) : null}
        </>
      ) : null}
    </Section>
  );
});

const styles = StyleSheet.create({
  card: { padding: spacing.md },
  summary: { gap: spacing.xs },
  method: {
    flex: 1,
    flexDirection: 'row',
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surfaceMuted,
  },
  methodSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryContainer,
  },
  methodLabel: { fontWeight: '700', color: colors.textSecondary },
  methodLabelSelected: { color: colors.onPrimaryContainer },
  qr: { alignItems: 'center', gap: spacing.sm },
  qrHint: { color: colors.textSecondary, textAlign: 'center' },
});
