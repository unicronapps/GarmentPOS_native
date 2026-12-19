import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Icon, Text } from 'react-native-paper';
import {
  getBluetoothState,
  getPairedDevices,
  pairDevice,
  PrinterError,
  requestBluetoothOn,
  scanForDevices,
} from '../../services/bluetoothPrinterService';
import { colors, radius, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { BluetoothDeviceInfo } from '../../types/printer';
import { AppModal, Notice } from '../ui';

interface AddPrinterSheetProps {
  visible: boolean;
  savedAddresses: string[];
  onSelect: (device: BluetoothDeviceInfo) => void;
  onClose: () => void;
}

/** Bluetooth class of printers, scanners and cameras. */
function looksLikePrinter(device: BluetoothDeviceInfo): boolean {
  // eslint-disable-next-line no-bitwise
  return (device.deviceClass & 0x1f00) === 0x0600;
}

function printersFirst(devices: BluetoothDeviceInfo[]): BluetoothDeviceInfo[] {
  return [...devices].sort(
    (a, b) => Number(looksLikePrinter(b)) - Number(looksLikePrinter(a)),
  );
}

export function AddPrinterSheet({
  visible,
  savedAddresses,
  onSelect,
  onClose,
}: AddPrinterSheetProps) {
  const [paired, setPaired] = useState<BluetoothDeviceInfo[]>([]);
  const [found, setFound] = useState<BluetoothDeviceInfo[]>([]);
  const [error, setError] = useState<{ code: string; message: string } | null>(
    null,
  );
  const [isScanning, setIsScanning] = useState(false);
  const [pairingAddress, setPairingAddress] = useState<string | null>(null);
  const stopScanRef = useRef<(() => void) | null>(null);

  const showError = useCallback((err: unknown) => {
    setError({
      code: err instanceof PrinterError ? err.code : '',
      message:
        err instanceof Error ? err.message : 'Bluetooth could not be used.',
    });
  }, []);

  const stopScan = useCallback(() => {
    stopScanRef.current?.();
    stopScanRef.current = null;
    setIsScanning(false);
  }, []);

  const loadPaired = useCallback(async () => {
    try {
      const state = await getBluetoothState();
      if (state !== 'on') {
        throw new PrinterError(
          state === 'off' ? 'BLUETOOTH_OFF' : 'UNSUPPORTED',
        );
      }
      setPaired(printersFirst(await getPairedDevices()));
      setError(null);
    } catch (err) {
      showError(err);
    }
  }, [showError]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setFound([]);
    setError(null);
    loadPaired();
    return stopScan;
  }, [visible, loadPaired, stopScan]);

  // Picks up Bluetooth or the permission being turned on outside the app
  const errorCode = error?.code;
  useEffect(() => {
    if (
      !visible ||
      (errorCode !== 'BLUETOOTH_OFF' && errorCode !== 'NO_PERMISSION')
    ) {
      return;
    }
    const subscription = AppState.addEventListener('change', state => {
      // Asking again after a refusal would loop, so only re-check Bluetooth
      if (state === 'active' && errorCode === 'BLUETOOTH_OFF') {
        loadPaired();
      }
    });
    return () => subscription.remove();
  }, [visible, errorCode, loadPaired]);

  const handleScan = async () => {
    stopScan();
    setFound([]);
    setError(null);
    setIsScanning(true);
    try {
      stopScanRef.current = await scanForDevices(
        device =>
          setFound(prev => [
            ...prev.filter(item => item.address !== device.address),
            device,
          ]),
        stopScan,
      );
    } catch (err) {
      setIsScanning(false);
      showError(err);
    }
  };

  const handleSelect = async (device: BluetoothDeviceInfo) => {
    if (pairingAddress) {
      return;
    }
    stopScan();
    setError(null);
    if (device.paired) {
      onSelect(device);
      return;
    }
    setPairingAddress(device.address);
    try {
      await pairDevice(device.address);
      onSelect({ ...device, paired: true });
    } catch (err) {
      showError(err);
    } finally {
      setPairingAddress(null);
    }
  };

  const renderDevice = (device: BluetoothDeviceInfo) => {
    const isSaved = savedAddresses.includes(device.address);
    const disabled = isSaved || device.lowEnergyOnly || pairingAddress !== null;
    return (
      <Pressable
        key={device.address}
        testID={`printer-device-${device.address}`}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        android_ripple={{ color: colors.primaryContainer }}
        style={[styles.device, disabled && styles.deviceDisabled]}
        onPress={() => handleSelect(device)}
      >
        <Icon
          source={looksLikePrinter(device) ? 'printer' : 'bluetooth'}
          size={24}
          color={colors.primary}
        />
        <View style={layout.flex}>
          <Text variant="titleSmall" numberOfLines={1} style={layout.bold}>
            {device.name || 'Unnamed device'}
          </Text>
          <Text variant="bodySmall" style={layout.muted}>
            {isSaved
              ? 'Already added'
              : device.lowEnergyOnly
              ? 'Not supported (Bluetooth LE only)'
              : device.address}
          </Text>
        </View>
        {pairingAddress === device.address ? (
          <ActivityIndicator size={20} />
        ) : null}
      </Pressable>
    );
  };

  const pairedAddresses = paired.map(device => device.address);
  const newDevices = printersFirst(
    found.filter(device => !pairedAddresses.includes(device.address)),
  );
  const isBlocked =
    errorCode === 'BLUETOOTH_OFF' ||
    errorCode === 'NO_PERMISSION' ||
    errorCode === 'UNSUPPORTED';

  return (
    <AppModal
      visible={visible}
      variant="sheet"
      title="Add printer"
      subtitle="Turn the printer on and keep it close."
      testID="add-printer-sheet"
      closeTestID="add-printer-close"
      scrollable
      onClose={onClose}
    >
      {error ? (
        <Notice tone="danger" textTestID="add-printer-error">
          {error.message}
        </Notice>
      ) : null}

      {errorCode === 'BLUETOOTH_OFF' ? (
        <Button
          testID="add-printer-turn-on"
          mode="contained"
          contentStyle={styles.button}
          onPress={() => requestBluetoothOn().catch(showError)}
        >
          Turn on Bluetooth
        </Button>
      ) : null}
      {errorCode === 'NO_PERMISSION' ? (
        <View style={layout.stack}>
          <Button
            mode="contained"
            contentStyle={styles.button}
            onPress={loadPaired}
          >
            Try again
          </Button>
          <Button onPress={() => Linking.openSettings().catch(() => {})}>
            Open app settings
          </Button>
        </View>
      ) : null}

      {!isBlocked ? (
        <>
          {paired.length > 0 ? (
            <View style={layout.stack}>
              <Text variant="titleSmall" style={styles.heading}>
                Paired with this phone
              </Text>
              {paired.map(renderDevice)}
            </View>
          ) : null}

          {newDevices.length > 0 ? (
            <View style={layout.stack}>
              <Text variant="titleSmall" style={styles.heading}>
                Found nearby
              </Text>
              {newDevices.map(renderDevice)}
            </View>
          ) : null}

          <Button
            testID="add-printer-scan"
            mode="contained-tonal"
            icon="magnify"
            contentStyle={styles.button}
            loading={isScanning}
            disabled={isScanning || pairingAddress !== null}
            onPress={handleScan}
          >
            {isScanning ? 'Searching...' : 'Search for printers'}
          </Button>
          <Text variant="bodySmall" style={styles.hint}>
            If the phone asks for a PIN, try 0000 or 1234.
          </Text>
        </>
      ) : null}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  heading: { fontWeight: '700', color: colors.textSecondary },
  device: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  deviceDisabled: { opacity: 0.55 },
  button: { minHeight: 50 },
  hint: { textAlign: 'center', color: colors.textMuted },
});
