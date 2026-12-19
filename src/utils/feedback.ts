import { Platform, Vibration } from 'react-native';
import Toast from 'react-native-toast-message';

/**
 * Toasts are shown on the top-most mounted host. Waiting briefly lets a dialog
 * that is closing unmount its own host first, so the toast is not lost with it.
 */
const TOAST_DELAY_MS = 100;

function vibrate(pattern: number | number[]): void {
  try {
    Vibration.vibrate(pattern);
  } catch {
    // Feedback must never break the action it belongs to
  }
}

export const haptics = {
  /** Light tick for steppers, chips and tabs. iOS only has a long buzz, so skip it. */
  tap(): void {
    if (Platform.OS === 'android') {
      vibrate(12);
    }
  },
  success(): void {
    vibrate(45);
  },
  error(): void {
    vibrate([0, 60, 50, 60]);
  },
};

function showToast(
  type: 'success' | 'error',
  title: string,
  message: string | undefined,
  visibilityTime: number,
): void {
  setTimeout(() => {
    Toast.show({
      type,
      text1: title,
      text2: message,
      position: 'top',
      visibilityTime,
    });
  }, TOAST_DELAY_MS);
}

export function notifySuccess(title: string, message?: string): void {
  haptics.success();
  showToast('success', title, message, 2500);
}

export function notifyError(title: string, message?: string): void {
  haptics.error();
  showToast('error', title, message, 4000);
}
