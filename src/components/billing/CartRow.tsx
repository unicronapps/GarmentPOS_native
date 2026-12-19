import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { colors, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { BillCartItem } from '../../types/billing';
import { haptics } from '../../utils/feedback';
import { formatMoney } from '../../utils/format';
import { QtyStepper } from '../ui';
import { VariantLine } from './VariantLine';

interface CartRowProps {
  item: BillCartItem;
  onAdjustQty: (variantId: string, delta: number) => void;
  onRemove: (variantId: string) => void;
}

export const CartRow = memo(function CartRowView({
  item,
  onAdjustQty,
  onRemove,
}: CartRowProps) {
  const overStock = item.qty > item.stockQty;
  return (
    <View testID={`cart-item-${item.variantId}`} style={styles.row}>
      <View style={layout.rowTop}>
        <View style={styles.details}>
          <Text variant="titleSmall" numberOfLines={2} style={layout.bold}>
            {item.productName}
          </Text>
          <VariantLine colour={item.colour} size={item.size} />
        </View>
        <IconButton
          testID={`cart-remove-${item.variantId}`}
          icon="close"
          size={20}
          iconColor={colors.textMuted}
          style={styles.remove}
          accessibilityLabel={`Remove ${item.productName}`}
          onPress={() => {
            haptics.tap();
            onRemove(item.variantId);
          }}
        />
      </View>
      <View style={layout.rowBetween}>
        <QtyStepper
          value={item.qty}
          valueTestID={`cart-qty-${item.variantId}`}
          decrementTestID={`cart-dec-${item.variantId}`}
          incrementTestID={`cart-inc-${item.variantId}`}
          onDecrement={() => onAdjustQty(item.variantId, -1)}
          onIncrement={() => onAdjustQty(item.variantId, 1)}
        />
        <View style={styles.price}>
          <Text variant="titleMedium" style={styles.lineTotal}>
            {formatMoney(item.unitPrice * item.qty)}
          </Text>
          {item.qty > 1 ? (
            <Text variant="bodySmall" style={layout.muted}>
              {formatMoney(item.unitPrice)} each
            </Text>
          ) : null}
        </View>
      </View>
      {overStock ? (
        <Text variant="labelLarge" style={styles.stockWarning}>
          Only {item.stockQty} in stock
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    gap: spacing.xs,
    padding: spacing.md,
    paddingTop: spacing.xs,
    paddingRight: spacing.sm,
  },
  details: { flex: 1, gap: 2, paddingTop: 6 },
  remove: { margin: 0, width: 44, height: 44 },
  price: { alignItems: 'flex-end', paddingRight: spacing.xs },
  lineTotal: {
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  stockWarning: { color: colors.warning },
});
