import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Icon, IconButton, Text } from 'react-native-paper';
import { colors, radius, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { CustomerRecord } from '../../types/billing';
import { FormField, Pill } from '../ui';

interface CustomerFieldsProps {
  phone: string;
  name: string;
  customer: CustomerRecord | null;
  isNew: boolean;
  error: string | null;
  isLookingUp: boolean;
  disabled: boolean;
  onChangePhone: (text: string) => void;
  onChangeName: (text: string) => void;
  onLookup: () => void;
  onRemove: () => void;
}

/** Optional customer on the bill. New ones are saved together with the bill. */
export const CustomerFields = memo(function CustomerFieldsView({
  phone,
  name,
  customer,
  isNew,
  error,
  isLookingUp,
  disabled,
  onChangePhone,
  onChangeName,
  onLookup,
  onRemove,
}: CustomerFieldsProps) {
  if (customer) {
    return (
      <View style={styles.current}>
        <Icon source="account-check" size={20} color={colors.success} />
        <Text
          variant="titleSmall"
          numberOfLines={1}
          style={styles.name}
          testID="bill-existing-customer-name"
        >
          {customer.name || customer.phone}
        </Text>
        <Pill tone="success">{customer.points_balance} pts</Pill>
        <IconButton
          testID="bill-customer-remove"
          icon="close"
          size={18}
          iconColor={colors.textMuted}
          style={styles.remove}
          accessibilityLabel="Remove customer"
          disabled={disabled}
          onPress={onRemove}
        />
      </View>
    );
  }

  return (
    <View style={layout.stack}>
      <View>
        <FormField
          testID="bill-customer-phone-input"
          label="Customer phone (optional)"
          icon="phone-outline"
          error={error}
          errorTestID="bill-customer-error"
          value={phone}
          onChangeText={onChangePhone}
          keyboardType="phone-pad"
          returnKeyType="search"
          onSubmitEditing={onLookup}
          editable={!disabled}
        />
        {isLookingUp ? (
          <ActivityIndicator size={18} style={styles.busy} />
        ) : null}
      </View>
      {isNew ? (
        <FormField
          testID="bill-customer-name-input"
          label="New customer's name (optional)"
          value={name}
          onChangeText={onChangeName}
          autoCapitalize="words"
          returnKeyType="done"
          editable={!disabled}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  current: {
    ...layout.row,
    minHeight: 48,
    paddingLeft: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  name: { flex: 1, fontWeight: '700', color: colors.text },
  remove: { margin: 0, width: 44, height: 44 },
  busy: { position: 'absolute', right: spacing.md, top: 19 },
});
