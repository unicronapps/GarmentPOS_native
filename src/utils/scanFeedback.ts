import { NativeModules, Vibration } from 'react-native';
import Toast from 'react-native-toast-message';

interface ScanFeedbackNativeModule {
  playBeep?: (isError: boolean) => void;
}

function playScanBeep(isError: boolean): void {
  try {
    const nativeModule = NativeModules.ScanFeedback as
      | ScanFeedbackNativeModule
      | undefined;
    nativeModule?.playBeep?.(isError);
  } catch {
    // Ignore native audio issues so scanning keeps working
  }
}

function triggerScanVibration(isError: boolean): void {
  try {
    if (isError) {
      Vibration.vibrate([0, 90, 60, 90]);
    } else {
      Vibration.vibrate(70);
    }
  } catch {
    // Ignore vibration errors on unsupported environments
  }
}

export function playScanFeedback(isError: boolean): void {
  playScanBeep(isError);
  triggerScanVibration(isError);
}

export function notifyScanSuccess(item: {
  productName: string;
  colour: string;
  size: string;
  actionLabel?: string;
}): void {
  playScanFeedback(false);
  Toast.show({
    type: 'success',
    text1: 'Scanned',
    text2: `${item.productName} (${item.colour}/${item.size}) ${item.actionLabel ?? 'added to bill'}`,
    position: 'top',
    visibilityTime: 2000,
  });
}

export function notifyScanError(
  message: string,
  title = 'Scan Error',
): void {
  playScanFeedback(true);
  Toast.show({
    type: 'error',
    text1: title,
    text2: message,
    position: 'top',
    visibilityTime: 2500,
  });
}
