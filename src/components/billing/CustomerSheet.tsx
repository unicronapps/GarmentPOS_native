import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { colors, radius, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { CustomerRecord } from '../../types/billing';
import { AppModal, FormField, IconBubble, Notice } from '../ui';

interface CustomerSheetProps {
  visible: boolean;
  phone: string;
  name: string;
  customer: CustomerRecord | null;
  isNew: boolean;
  error: string | null;
  isLookingUp: boolean;
  isCreating: boolean;
  onChangePhone: (text: string) => void;
  onChangeName: (text: string) => void;
  onLookup: () => void;
  onCreate: () => void;
  onRemove: () => void;
  onClose: () => void;
}

export function CustomerSheet({
  visible,
  phone,
  name,
  customer,
  isNew,
  error,
  isLookingUp,
  isCreating,
  onChangePhone,
  onChangeName,
  onLookup,
  onCreate,
  onRemove,
  onClose,
}: CustomerSheetProps) {
  return (
    <AppModal
      visible={visible}
      variant="sheet"
      title="Customer"
      subtitle="Add a phone number to earn and use points."
      testID="bill-customer-sheet"
      closeTestID="bill-customer-close"
      dismissable
      scrollable
      onClose={onClose}
    >
      {customer ? (
        <View style={styles.current}>
          <IconBubble icon="account-check-outline" tone="success" />
          <View style={layout.flex}>
            <Text variant="titleSmall" style={layout.bold}>
              {customer.name || 'Customer'}
            </Text>
            <Text variant="bodySmall" style={layout.secondary}>
              {customer.points_balance} points available
            </Text>
          </View>
          <Button
            testID="bill-customer-remove"
            textColor={colors.danger}
            onPress={onRemove}
          >
            Remove
          </Button>
        </View>
      ) : null}

      <FormField
        testID="bill-customer-phone-input"
        label="Customer phone"
        icon="phone-outline"
        error={error}
        errorTestID="bill-customer-error"
        value={phone}
        onChangeText={onChangePhone}
        keyboardType="phone-pad"
        returnKeyType="search"
        autoFocus={!customer}
        onSubmitEditing={onLookup}
        editable={!isLookingUp && !isCreating}
      />

      {isNew ? (
        <View style={styles.form} testID="bill-new-customer-form">
          <Notice tone="primary" icon="account-plus-outline">
            New customer. Add a name if they want to share it.
          </Notice>
          <FormField
            testID="bill-customer-name-input"
            label="Customer name (optional)"
            value={name}
            onChangeText={onChangeName}
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={onCreate}
            editable={!isCreating}
          />
          <Button
            testID="bill-create-customer-button"
            mode="contained"
            contentStyle={styles.button}
            loading={isCreating}
            disabled={isCreating}
            onPress={onCreate}
          >
            Save customer
          </Button>
        </View>
      ) : customer ? null : (
        <Button
          testID="bill-customer-lookup-button"
          mode="contained"
          contentStyle={styles.button}
          loading={isLookingUp}
          disabled={isLookingUp}
          onPress={onLookup}
        >
          Find customer
        </Button>
      )}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  current: {
    ...layout.row,
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  form: { gap: spacing.md },
  button: { minHeight: 50 },
});
