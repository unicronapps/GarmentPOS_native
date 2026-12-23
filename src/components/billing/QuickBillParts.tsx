import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Divider, Icon, IconButton, Text } from 'react-native-paper';
import { colors, radius, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { formatMoney } from '../../utils/format';
import { QuickBillTerm } from '../../utils/quickBill';

/** Gives a quick bump each time `value` changes, but not on first show. */
export function usePulse(value: unknown) {
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scale.setValue(1.12);
    Animated.spring(scale, {
      toValue: 1,
      speed: 24,
      bounciness: 12,
      useNativeDriver: true,
    }).start();
  }, [value, scale]);
  return scale;
}

const EXAMPLES: { typed: string; meaning: string }[] = [
  { typed: '312 × 2', meaning: 'Price × quantity: 2 pieces at ₹312' },
  { typed: '+ 150', meaning: 'Plus starts the next item' },
  { typed: '− 50', meaning: 'Minus takes ₹50 off the bill' },
  { typed: '− 10 %', meaning: 'Or a percentage off' },
];

/** Shown while nothing is typed, so the calculator explains itself. */
export function QuickBillHint() {
  return (
    <View style={styles.hint} testID="quick-bill-hint">
      <View style={layout.row}>
        <Icon source="calculator-variant" size={20} color={colors.primary} />
        <Text variant="titleSmall" style={styles.hintTitle}>
          Type the bill like a calculation
        </Text>
      </View>
      {EXAMPLES.map(example => (
        <View key={example.typed} style={styles.example}>
          <View style={styles.chip}>
            <Text variant="titleSmall" style={styles.chipText}>
              {example.typed}
            </Text>
          </View>
          <Text variant="bodySmall" style={[layout.flex, layout.secondary]}>
            {example.meaning}
          </Text>
        </View>
      ))}
      <Text variant="bodySmall" style={layout.muted}>
        Example: 312 × 2 + 150 − 10 % = ₹696.60
      </Text>
    </View>
  );
}

/** One line of the hint, kept visible above the keys. */
export function QuickBillFormatTip() {
  return (
    <View style={styles.tip}>
      <Icon source="information-outline" size={14} color={colors.onInkMuted} />
      <Text variant="labelMedium" style={styles.tipText} numberOfLines={1}>
        Price × Qty, then + for the next item · − for discount
      </Text>
    </View>
  );
}

interface LineProps {
  term: QuickBillTerm;
  index: number;
  /** Counts items only, so a discount does not skip a number. */
  itemNumber: number;
  name: string | undefined;
  disabled: boolean;
  removeDisabled: boolean;
  onRename: () => void;
  onRemove: () => void;
}

/** A bill line that slides in and glows once when it is added. */
export function QuickBillLine({
  term,
  index,
  itemNumber,
  name,
  disabled,
  removeDisabled,
  onRename,
  onRemove,
}: LineProps) {
  const isItem = term.kind === 'item';
  const enter = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(1)).current;
  const amountScale = usePulse(term.amount);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(enter, {
        toValue: 1,
        speed: 16,
        bounciness: 6,
        useNativeDriver: true,
      }),
      Animated.timing(glow, {
        toValue: 0,
        duration: 900,
        delay: 150,
        useNativeDriver: true,
      }),
    ]).start();
  }, [enter, glow]);

  const detail = isItem
    ? `${formatMoney(term.unitPrice)} × ${term.qty}`
    : term.percent !== null
      ? `${term.percent}% off`
      : 'Off the bill';

  return (
    <Animated.View
      style={{
        opacity: enter,
        transform: [
          {
            translateY: enter.interpolate({
              inputRange: [0, 1],
              outputRange: [-12, 0],
            }),
          },
        ],
      }}
    >
      {index > 0 ? <Divider /> : null}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.glow,
          !isItem && styles.glowDiscount,
          { opacity: glow },
        ]}
      />
      <View style={styles.line}>
        <View
          style={[styles.badge, !isItem && styles.badgeDiscount]}
          accessibilityElementsHidden
        >
          {isItem ? (
            <Text variant="labelMedium" style={styles.badgeText}>
              {itemNumber}
            </Text>
          ) : (
            <Icon source="tag-outline" size={14} color={colors.danger} />
          )}
        </View>
        <Pressable
          testID={`quick-line-${index}`}
          accessibilityRole={isItem ? 'button' : undefined}
          accessibilityHint={isItem ? 'Change the name' : undefined}
          disabled={!isItem || disabled}
          style={styles.lineName}
          onPress={onRename}
        >
          <Text
            variant="titleSmall"
            numberOfLines={1}
            style={name || !isItem ? layout.bold : styles.addName}
          >
            {isItem ? name || '+ Add name' : 'Discount'}
          </Text>
          <Text
            variant="bodySmall"
            style={[styles.detail, !isItem && styles.discount]}
          >
            {detail}
          </Text>
        </Pressable>
        <Animated.View style={{ transform: [{ scale: amountScale }] }}>
          <Text
            variant="titleSmall"
            style={[layout.amount, !isItem && styles.discount]}
          >
            {isItem ? '' : '-'}
            {formatMoney(term.amount)}
          </Text>
        </Animated.View>
        <IconButton
          testID={`quick-line-remove-${index}`}
          icon="close"
          size={18}
          iconColor={colors.textMuted}
          style={styles.remove}
          accessibilityLabel="Remove line"
          disabled={removeDisabled}
          onPress={onRemove}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hint: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  hintTitle: { fontWeight: '700', color: colors.text },
  example: { ...layout.row, gap: spacing.md },
  chip: {
    minWidth: 76,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.primaryContainer,
    alignItems: 'center',
  },
  chipText: {
    fontWeight: '700',
    color: colors.onPrimaryContainer,
    fontVariant: ['tabular-nums'],
  },
  tip: { ...layout.row, gap: spacing.xs },
  tipText: { flex: 1, color: colors.onInkMuted },
  glow: { backgroundColor: colors.primaryContainer },
  glowDiscount: { backgroundColor: colors.dangerContainer },
  line: {
    ...layout.row,
    minHeight: 52,
    paddingLeft: spacing.md,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryContainer,
  },
  badgeDiscount: { backgroundColor: colors.dangerContainer },
  badgeText: { fontWeight: '700', color: colors.onPrimaryContainer },
  lineName: { flex: 1, minHeight: 52, justifyContent: 'center' },
  addName: { color: colors.primary, fontWeight: '600' },
  detail: { color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  discount: { color: colors.danger },
  remove: { margin: 0, width: 44, height: 44 },
});
