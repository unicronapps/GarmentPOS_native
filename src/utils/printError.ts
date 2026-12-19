import { Alert } from 'react-native';
import { NoPrinterError } from '../services/printService';
import { notifyError } from './feedback';

export function showPrintError(error: unknown, openPrinters: () => void): void {
  if (error instanceof NoPrinterError) {
    Alert.alert(error.message, 'Add a Bluetooth printer to start printing.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Add printer', onPress: openPrinters },
    ]);
    return;
  }
  notifyError(
    'Not printed',
    error instanceof Error ? error.message : 'The printer could not be used.',
  );
}
