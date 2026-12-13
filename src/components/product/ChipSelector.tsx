import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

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
      setErrorMessage(
        `"${trimmed}" already exists as "${existingMatch}". Tap its chip above.`,
      );
      return;
    }

    setErrorMessage(null);
    onAddCustom(trimmed);
    setCustomValue('');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chipsWrap}>
        {options.map(option => {
          const isSelected = selectedLower.has(option.trim().toLowerCase());
          return (
            <Pressable
              key={option}
              testID={`${testIDPrefix}-chip-${option}`}
              disabled={disabled}
              onPress={() => onToggle(option)}
              style={({ pressed }) => [
                styles.chip,
                isSelected && styles.chipSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[styles.chipText, isSelected && styles.chipTextSelected]}
              >
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.customRow}>
        <TextInput
          testID={`${testIDPrefix}-custom-input`}
          style={[styles.input, errorMessage ? styles.inputError : null]}
          value={customValue}
          onChangeText={text => {
            setCustomValue(text);
            if (errorMessage) {
              setErrorMessage(null);
            }
          }}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          editable={!disabled}
          returnKeyType="done"
          onSubmitEditing={handleAdd}
        />
        <Pressable
          testID={`${testIDPrefix}-add-button`}
          disabled={disabled}
          onPress={handleAdd}
          style={({ pressed }) => [
            styles.addButton,
            pressed && styles.pressed,
            disabled && styles.disabled,
          ]}
        >
          <Text style={styles.addButtonText}>Add</Text>
        </Pressable>
      </View>

      {errorMessage ? (
        <Text testID={`${testIDPrefix}-error`} style={styles.errorText}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  chipSelected: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  addButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  addButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.5,
  },
});
