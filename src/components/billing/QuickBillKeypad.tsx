import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';
import { colors, radius } from '../../theme';
import { haptics } from '../../utils/feedback';
import { QuickBillKey } from '../../utils/quickBill';

const FACES: Partial<
  Record<QuickBillKey, { icon?: string; text?: string; label: string }>
> = {
  back: { icon: 'backspace-outline', label: 'Delete last' },
  clear: { text: 'C', label: 'Clear all' },
  '*': { icon: 'close', label: 'Times' },
  '+': { icon: 'plus', label: 'Plus' },
  '-': { icon: 'minus', label: 'Minus' },
  '%': { text: '%', label: 'Percent' },
};

interface QuickBillKeypadProps {
  disabled: boolean;
  /** Keep it stable, so typing does not redraw the keys. */
  onKey: (key: QuickBillKey) => void;
}

/** Calculator keys. "+" is the largest because it follows every item. */
export const QuickBillKeypad = memo(function QuickBillKeypadView({
  disabled,
  onKey,
}: QuickBillKeypadProps) {
  const renderKey = (key: QuickBillKey) => {
    const face = FACES[key];
    return (
      <Pressable
        key={key}
        testID={`quick-key-${key}`}
        accessibilityRole="button"
        accessibilityLabel={face?.label ?? key}
        disabled={disabled}
        style={({ pressed }) => [
          styles.key,
          face && styles.actionKey,
          key === '+' && styles.plusKey,
          pressed && styles.pressed,
        ]}
        onPress={() => {
          haptics.tap();
          onKey(key);
        }}
      >
        {face?.icon ? (
          <Icon
            source={face.icon}
            size={22}
            color={key === '+' ? colors.onPrimary : colors.primary}
          />
        ) : (
          <Text
            variant="titleLarge"
            style={[styles.keyText, face && styles.actionText]}
          >
            {face?.text ?? key}
          </Text>
        )}
      </Pressable>
    );
  };
  const renderRow = (keys: QuickBillKey[]) => (
    <View key={keys.join()} style={styles.row}>
      {keys.map(renderKey)}
    </View>
  );

  return (
    <View style={styles.keypad}>
      {renderRow(['clear', '%', 'back', '*'])}
      {renderRow(['7', '8', '9', '-'])}
      <View style={styles.row}>
        <View style={styles.digits}>
          {renderRow(['4', '5', '6'])}
          {renderRow(['1', '2', '3'])}
          {renderRow(['0', '00', '.'])}
        </View>
        {renderKey('+')}
      </View>
    </View>
  );
});

const GAP = 6;

const styles = StyleSheet.create({
  keypad: { gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  // As wide as three keys and the two gaps between them
  digits: { flexGrow: 3, flexShrink: 1, flexBasis: GAP * 2, gap: GAP },
  key: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  actionKey: { backgroundColor: colors.primaryContainer },
  plusKey: { backgroundColor: colors.primary },
  pressed: { opacity: 0.55 },
  keyText: { fontWeight: '700', color: colors.text },
  actionText: { color: colors.primary },
});
