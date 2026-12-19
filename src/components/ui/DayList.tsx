import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { colors, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { DATE_RANGES, DateRange } from '../../utils/dates';
import { SelectChip } from './primitives';

export function DateRangeChips({
  value,
  onChange,
  testIDPrefix,
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
  testIDPrefix: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={layout.row}>
        {DATE_RANGES.map(range => (
          <SelectChip
            key={range.key}
            testID={`${testIDPrefix}-range-${range.key}`}
            selected={value === range.key}
            onPress={() => onChange(range.key)}
          >
            {range.label}
          </SelectChip>
        ))}
      </View>
    </ScrollView>
  );
}

export function DayHeader({ title, total }: { title: string; total?: string }) {
  return (
    <View style={styles.header} accessibilityRole="header">
      <Text variant="titleSmall" style={styles.title}>
        {title}
      </Text>
      {total ? (
        <Text variant="titleSmall" style={styles.total}>
          {total}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    ...layout.rowBetween,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  title: { fontWeight: '700', color: colors.textSecondary },
  total: { ...layout.amount, color: colors.textSecondary },
});
