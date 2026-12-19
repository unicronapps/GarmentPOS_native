import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { layout } from '../../theme/layout';
import { haptics } from '../../utils/feedback';
import { FormField, SelectChip } from '../ui';

interface ChipSelectorProps {
  label: string;
  options: string[];
  selected: string[];
  placeholder: string;
  testIDPrefix: string;
  disabled?: boolean;
  onToggle: (value: string) => void;
  onAddCustom: (value: string) => void;
}

export function ChipSelector({
  label,
  options,
  selected,
  placeholder,
  testIDPrefix,
  disabled = false,
  onToggle,
  onAddCustom,
}: ChipSelectorProps) {
  const [customValue, setCustomValue] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedLower = new Set(selected.map(item => item.trim().toLowerCase()));

  const handleAdd = () => {
    const trimmed = customValue.trim();
    if (!trimmed) {
      setErrorMessage(`Enter a ${label.toLowerCase()} value first.`);
      return;
    }

    const existingMatch = options.find(
      option => option.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (existingMatch) {
      haptics.error();
      setErrorMessage(
        `"${trimmed}" already exists as "${existingMatch}". Tap its chip above.`,
      );
      return;
    }

    setErrorMessage(null);
    haptics.success();
    onAddCustom(trimmed);
    setCustomValue('');
  };

  return (
    <View style={styles.container}>
      <Text variant="titleSmall">{label}</Text>
      <View style={layout.wrap}>
        {options.map(option => (
          <SelectChip
            key={option}
            testID={`${testIDPrefix}-chip-${option}`}
            selected={selectedLower.has(option.trim().toLowerCase())}
            disabled={disabled}
            onPress={() => onToggle(option)}
          >
            {option}
          </SelectChip>
        ))}
      </View>

      <View style={layout.rowTop}>
        <FormField
          testID={`${testIDPrefix}-custom-input`}
          label={placeholder}
          style={layout.flex}
          error={errorMessage}
          errorTestID={`${testIDPrefix}-error`}
          value={customValue}
          onChangeText={text => {
            setCustomValue(text);
            if (errorMessage) {
              setErrorMessage(null);
            }
          }}
          editable={!disabled}
          returnKeyType="done"
          onSubmitEditing={handleAdd}
        />
        <Button
          testID={`${testIDPrefix}-add-button`}
          mode="contained-tonal"
          style={styles.addButton}
          disabled={disabled}
          onPress={handleAdd}
        >
          Add
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  addButton: { marginTop: 8 },
});
