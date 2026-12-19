import {
  DeviceEventEmitter,
  NativeModules,
  Permission,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import { BluetoothDeviceInfo } from '../types/printer';

type BluetoothState = 'on' | 'off' | 'unsupported';

/** Implemented in BluetoothPrinterModule.kt. */
interface BluetoothPrinterNativeModule {
  getState(): Promise<BluetoothState>;
  requestEnable(): Promise<void>;
  getPairedDevices(): Promise<BluetoothDeviceInfo[]>;
  startScan(): Promise<void>;
  stopScan(): Promise<void>;
  pair(address: string): Promise<void>;
  print(address: string, data: number[]): Promise<void>;
  query(
    address: string,
    commands: number[][],
    timeoutMs: number,
  ): Promise<number[][]>;
}

const MESSAGES: Record<string, string> = {
  BLUETOOTH_OFF: 'Bluetooth is off. Turn it on and try again.',
  NO_PERMISSION: 'Allow Bluetooth access for this app to use the printer.',
  CONNECT_FAILED:
    'Could not reach the printer. Check that it is on, close by and not in use by another phone.',
  CONNECTION_LOST: 'The printer disconnected. Check it and print again.',
  PAIR_FAILED: 'Pairing did not finish. The PIN is usually 0000 or 1234.',
  UNSUPPORTED: 'Bluetooth printing is not available on this phone.',
};

export class PrinterError extends Error {
  constructor(readonly code: string, message?: string) {
    super(MESSAGES[code] ?? message ?? 'The printer could not be used.');
    this.name = 'PrinterError';
  }
}

function getModule(): BluetoothPrinterNativeModule {
  const module = NativeModules.BluetoothPrinter as
    | BluetoothPrinterNativeModule
    | undefined;
  if (Platform.OS !== 'android' || !module) {
    throw new PrinterError('UNSUPPORTED');
  }
  return module;
}

async function call<T>(
  action: (module: BluetoothPrinterNativeModule) => Promise<T>,
): Promise<T> {
  try {
    return await action(getModule());
  } catch (error) {
    if (error instanceof PrinterError) {
      throw error;
    }
    const { code = '', message } = error as { code?: string; message?: string };
    throw new PrinterError(code, message);
  }
}

/** Asks only for what this Android version needs. Throws when refused. */
async function ensurePermission(forSearch: boolean): Promise<void> {
  const { PERMISSIONS, RESULTS } = PermissionsAndroid;
  const needed: Permission[] =
    Number(Platform.Version) >= 31
      ? [PERMISSIONS.BLUETOOTH_CONNECT, PERMISSIONS.BLUETOOTH_SCAN]
      : forSearch
      ? [PERMISSIONS.ACCESS_FINE_LOCATION]
      : [];
  if (needed.length === 0) {
    return;
  }
  const results = await PermissionsAndroid.requestMultiple(needed);
  if (needed.some(permission => results[permission] !== RESULTS.GRANTED)) {
    throw new PrinterError('NO_PERMISSION');
  }
}

export function getBluetoothState(): Promise<BluetoothState> {
  return call(module => module.getState());
}

export async function requestBluetoothOn(): Promise<void> {
  await call(async module => {
    await ensurePermission(false);
    await module.requestEnable();
  });
}

export function getPairedDevices(): Promise<BluetoothDeviceInfo[]> {
  return call(async module => {
    await ensurePermission(false);
    return module.getPairedDevices();
  });
}

/** Searches for about 12 seconds. Returns a function that stops listening. */
export async function scanForDevices(
  onFound: (device: BluetoothDeviceInfo) => void,
  onFinished: () => void,
): Promise<() => void> {
  return call(async module => {
    await ensurePermission(true);
    const found = DeviceEventEmitter.addListener(
      'BluetoothPrinterFound',
      onFound,
    );
    const finished = DeviceEventEmitter.addListener(
      'BluetoothPrinterScanFinished',
      onFinished,
    );
    const removeListeners = () => {
      found.remove();
      finished.remove();
    };
    try {
      await module.startScan();
    } catch (error) {
      removeListeners();
      throw error;
    }
    return () => {
      removeListeners();
      module.stopScan().catch(() => {});
    };
  });
}

export function pairDevice(address: string): Promise<void> {
  return call(module => module.pair(address));
}

export function sendToPrinter(address: string, data: number[]): Promise<void> {
  return call(async module => {
    await ensurePermission(false);
    await module.print(address, data);
  });
}

export function queryPrinter(
  address: string,
  commands: number[][],
): Promise<number[][]> {
  return call(async module => {
    await ensurePermission(false);
    return module.query(address, commands, 600);
  });
}
