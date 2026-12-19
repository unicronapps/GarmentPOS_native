import React from 'react';
import {
  StyleProp,
  StyleSheet,
  TextInputProps as NativeTextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { HelperText, TextInput } from 'react-native-paper';
import { colors } from '../../theme';

interface FormFieldProps {
  label: string;
  value: string;
  onChangeText?: (text: string) => void;
  testID?: string;
  placeholder?: string;
  /** Message shown below the input; also switches it to the error colour. */
  error?: string | null;
  errorTestID?: string;
  icon?: string;
  prefix?: string;
  suffix?: string;
  editable?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
  keyboardType?: NativeTextInputProps['keyboardType'];
  autoCapitalize?: NativeTextInputProps['autoCapitalize'];
  returnKeyType?: NativeTextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function FormField({
  label,
  error,
  errorTestID,
  icon,
  prefix,
  suffix,
  editable = true,
  style,
  ...inputProps
}: FormFieldProps) {
  return (
    <View style={style}>
      <TextInput
        {...inputProps}
        mode="outlined"
        dense
        label={label}
        error={Boolean(error)}
        disabled={!editable}
        style={styles.input}
        outlineStyle={styles.outline}
        left={
          icon ? (
            <TextInput.Icon icon={icon} color={colors.textMuted} />
          ) : prefix ? (
            <TextInput.Affix text={prefix} />
          ) : undefined
        }
        right={suffix ? <TextInput.Affix text={suffix} /> : undefined}
      />
      {error ? (
        <HelperText
          type="error"
          visible
          padding="none"
          testID={errorTestID}
          accessibilityLiveRegion="polite"
        >
          {error}
        </HelperText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { backgroundColor: colors.surface, fontSize: 15 },
  outline: { borderRadius: 10 },
});
