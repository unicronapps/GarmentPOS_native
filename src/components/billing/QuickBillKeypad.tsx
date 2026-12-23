import React, { memo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import { colors, radius } from '../../theme';
import { haptics } from '../../utils/feedback';
import { QuickBillKey } from '../../utils/quickBill';

type KeyKind = 'digit' | 'operator' | 'clear' | 'plus';

const FACES: Partial<
  Record<
    QuickBillKey,
    { icon?: string; text?: string; label: string; kind: KeyKind }
  >
> = {
  back: { icon: 'backspace-outline', label: 'Delete last', kind: 'operator' },
  clear: { text: 'C', label: 'Clear all', kind: 'clear' },
  '*': { icon: 'close', label: 'Times', kind: 'operator' },
  '+': { icon: 'plus', label: 'Plus', kind: 'plus' },
  '-': { icon: 'minus', label: 'Minus', kind: 'operator' },
  '%': { text: '%', label: 'Percent', kind: 'operator' },
};

/** "×" is drawn thin, so it needs a larger size to look as big as the rest. */
const ICON_SIZES: Partial<Record<QuickBillKey, number>> = {
  '*': 28,
  '+': 24,
};

const KEY_COLORS: Record<
  KeyKind,
  { background: string; foreground: string; border: string }
> = {
  digit: {
    background: colors.surface,
    foreground: colors.text,
    border: colors.border,
  },
  operator: {
    background: colors.primaryContainer,
    foreground: colors.primary,
    border: colors.primaryContainer,
  },
  clear: {
    background: colors.dangerContainer,
    foreground: colors.danger,
    border: colors.dangerContainer,
  },
  plus: {
    background: colors.primary,
    foreground: colors.onPrimary,
    border: colors.primary,
  },
};

interface KeyProps {
  value: QuickBillKey;
  disabled: boolean;
  onKey: (key: QuickBillKey) => void;
  /** Share of the space it takes in its column: 2 makes it two rows tall. */
  grow?: number;
}

/** One key that sinks a little while pressed. */
function CalculatorKey({ value, disabled, onKey, grow = 1 }: KeyProps) {
  const face = FACES[value];
  const kind = face?.kind ?? 'digit';
  const tint = KEY_COLORS[kind];
  const scale = useRef(new Animated.Value(1)).current;

  const springTo = (toValue: number) =>
    Animated.spring(scale, {
      toValue,
      speed: 40,
      bounciness: toValue === 1 ? 8 : 0,
      useNativeDriver: true,
    }).start();

  return (
    <Animated.View
      style={[styles.keyWrap, { flexGrow: grow, transform: [{ scale }] }]}
    >
      <Pressable
        testID={`quick-key-${value}`}
        accessibilityRole="button"
        accessibilityLabel={face?.label ?? value}
        disabled={disabled}
        onPressIn={() => springTo(0.92)}
        onPressOut={() => springTo(1)}
        style={({ pressed }) => [
          styles.key,
          {
            backgroundColor: tint.background,
            borderColor: tint.border,
          },
          kind === 'digit' && styles.digitKey,
          kind === 'plus' && styles.plusKey,
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}
        onPress={() => {
          haptics.tap();
          onKey(value);
        }}
      >
        {face?.icon ? (
          <Icon
            source={face.icon}
            size={ICON_SIZES[value] ?? 22}
            color={tint.foreground}
          />
        ) : (
          <Text
            variant={kind === 'digit' ? 'headlineMedium' : 'titleLarge'}
            style={[styles.keyText, { color: tint.foreground }]}
          >
            {face?.text ?? value}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

interface QuickBillKeypadProps {
  disabled: boolean;
  /** Keep it stable, so typing does not redraw the keys. */
  onKey: (key: QuickBillKey) => void;
}

/** Calculator keys. "×" and "+" are tall, since every item uses them. */
export const QuickBillKeypad = memo(function QuickBillKeypadView({
  disabled,
  onKey,
}: QuickBillKeypadProps) {
  const renderRow = (keys: QuickBillKey[]) => (
    <View key={keys.join()} style={styles.row}>
      {keys.map(key => (
        <CalculatorKey
          key={key}
          value={key}
          disabled={disabled}
          onKey={onKey}
        />
      ))}
    </View>
  );

  const renderTall = (key: QuickBillKey, rows: number) => (
    <CalculatorKey
      key={key}
      value={key}
      disabled={disabled}
      onKey={onKey}
      grow={rows}
    />
  );

  return (
    <View style={styles.row}>
      <View style={styles.digits}>
        {renderRow(['clear', '%', 'back'])}
        {renderRow(['7', '8', '9'])}
        {renderRow(['4', '5', '6'])}
        {renderRow(['1', '2', '3'])}
        {renderRow(['0', '00', '.'])}
      </View>
      {/* "×" and "+" are two rows tall, "−" one, between them */}
      <View style={styles.operators}>
        {renderTall('*', 2)}
        {renderTall('-', 1)}
        {renderTall('+', 2)}
      </View>
    </View>
  );
});

const GAP = 8;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GAP },
  // As wide as three keys and the two gaps between them
  digits: { flexGrow: 3, flexShrink: 1, flexBasis: GAP * 2, gap: GAP },
  operators: { flexGrow: 1, flexShrink: 1, flexBasis: 0, gap: GAP },
  keyWrap: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  key: {
    flexGrow: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
  },
  // A soft lip under the number keys, like a real calculator
  digitKey: {
    borderBottomWidth: 3,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  plusKey: {
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  keyText: { fontWeight: '700', fontVariant: ['tabular-nums'] },
});
