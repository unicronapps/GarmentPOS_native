import React, { useEffect, useState } from 'react';
import { Button } from 'react-native-paper';
import { haptics } from '../../utils/feedback';
import { sanitizeIntegerInput } from '../../utils/variantGrid';
import { AppModal, FormField } from '../ui';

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
    haptics.success();
    onApply(cleaned);
  };

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title={`Fill Row: ${colour}`}
      subtitle={`Set one quantity for every enabled size of ${colour}.`}
      footer={
        <>
          <Button testID="row-fill-cancel" onPress={onClose}>
            Cancel
          </Button>
          <Button
            testID="row-fill-apply"
            mode="contained"
            disabled={!qtyText}
            onPress={handleApply}
          >
            Apply
          </Button>
        </>
      }
    >
      <FormField
        testID="row-fill-input"
        label="Quantity"
        value={qtyText}
        onChangeText={text => setQtyText(sanitizeIntegerInput(text))}
        keyboardType="number-pad"
        autoFocus
        onSubmitEditing={handleApply}
      />
    </AppModal>
  );
}
