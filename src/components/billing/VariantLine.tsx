import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { colors } from '../../theme';
import { layout } from '../../theme/layout';
import { swatchColor } from '../../utils/swatch';

/** Colour dot with the colour and size of a garment. */
export function VariantLine({
  colour,
  size,
  detail,
}: {
  colour: string;
  size: string;
  detail?: string;
}) {
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: swatchColor(colour) }]} />
      <Text variant="bodyMedium" numberOfLines={1} style={styles.text}>
        {[colour, size, detail].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { ...layout.row, gap: 6 },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: { flexShrink: 1, color: colors.textSecondary },
});
