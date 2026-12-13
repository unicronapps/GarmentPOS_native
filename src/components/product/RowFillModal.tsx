import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { sanitizeIntegerInput } from '../../utils/variantGrid';

interface RowFillModalProps {
  visible: boolean;
  colour: string;
  onClose: () => void;
  onApply: (qtyText: string) => void;
}

export function RowFillModal({
  visible,
  colour,
  onClose,
  onApply,
}: RowFillModalProps) {
  const [qtyText, setQtyText] = useState('');

  useEffect(() => {
    if (visible) {
      setQtyText('');
    }
  }, [visible]);

  const handleApply = () => {
    const cleaned = sanitizeIntegerInput(qtyText);
    if (!cleaned) {
      return;
    }
    onApply(cleaned);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.card}>
          <Text style={styles.title}>Fill Row: {colour}</Text>
          <Text style={styles.subtitle}>
            Set one quantity for every enabled size of {colour}.
          </Text>
          <TextInput
            testID="row-fill-input"
            style={styles.input}
            value={qtyText}
            onChangeText={text => setQtyText(sanitizeIntegerInput(text))}
            placeholder="Enter quantity"
            placeholderTextColor="#94A3B8"
            keyboardType="number-pad"
            autoFocus
            onSubmitEditing={handleApply}
          />
          <View style={styles.actions}>
            <Pressable
              testID="row-fill-cancel"
              onPress={onClose}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              testID="row-fill-apply"
              disabled={!qtyText}
              onPress={handleApply}
              style={[styles.applyButton, !qtyText && styles.disabled]}
            >
              <Text style={styles.applyText}>Apply</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  applyButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1D4ED8',
  },
  applyText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  disabled: {
    opacity: 0.5,
  },
});
