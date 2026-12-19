import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from 'react-native-paper';
import { printLabels } from '../../services/labelPrinterService';
import { layout } from '../../theme/layout';
import { PrintableVariantLabel } from '../../types/product';
import { notifySuccess } from '../../utils/feedback';
import { showPrintError } from '../../utils/printError';
import { sanitizeIntegerInput } from '../../utils/variantGrid';
import { FormField } from '../ui';

interface PrintLabelsFormProps {
  /** `quantity` is the suggested number of labels. */
  label: PrintableVariantLabel;
  buttonTestID: string;
  onOpenPrinters: () => void;
}

/** Number of labels plus the print button, so stock is never printed by surprise. */
export function PrintLabelsForm({
  label,
  buttonTestID,
  onOpenPrinters,
}: PrintLabelsFormProps) {
  const [copiesText, setCopiesText] = useState(
    String(Math.max(1, label.quantity)),
  );
  const [isPrinting, setIsPrinting] = useState(false);
  const copies = Number(copiesText) || 0;

  const handlePrint = async () => {
    if (isPrinting) {
      return;
    }
    setIsPrinting(true);
    try {
      const result = await printLabels([label], { [label.variantId]: copies });
      notifySuccess(
        `${result.totalLabels} ${
          result.totalLabels === 1 ? 'label' : 'labels'
        } sent to printer`,
        `${label.colour} / ${label.size}`,
      );
    } catch (error) {
      showPrintError(error, onOpenPrinters);
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <View style={layout.rowTop}>
      <FormField
        testID={`${buttonTestID}-copies`}
        label="Labels"
        style={styles.copies}
        value={copiesText}
        onChangeText={text => setCopiesText(sanitizeIntegerInput(text))}
        keyboardType="number-pad"
        maxLength={3}
        editable={!isPrinting}
      />
      <Button
        testID={buttonTestID}
        mode="contained"
        icon="printer-outline"
        style={styles.button}
        contentStyle={styles.buttonContent}
        loading={isPrinting}
        disabled={isPrinting || copies < 1}
        onPress={handlePrint}
      >
        Print labels
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  copies: { width: 100 },
  // Lines the button up with the outlined input, whose label adds top space
  button: { flex: 1, marginTop: 8 },
  buttonContent: { minHeight: 44 },
});
