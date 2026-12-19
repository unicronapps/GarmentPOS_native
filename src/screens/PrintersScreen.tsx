import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AddPrinterSheet } from '../components/printing/AddPrinterSheet';
import { PrinterFormSheet } from '../components/printing/PrinterFormSheet';
import { PrinterInfoSheet } from '../components/printing/PrinterInfoSheet';
import {
  IconBubble,
  InfoRow,
  Section,
  SelectChip,
  StateView,
} from '../components/ui';
import { printTestPage } from '../services/printService';
import {
  assignPrinter,
  canPrint,
  loadPrinterSettings,
  printerFor,
  removePrinter,
  savePrinterSettings,
  upsertPrinter,
} from '../storage/printerStorage';
import { radius, spacing } from '../theme';
import { layout } from '../theme/layout';
import {
  BluetoothDeviceInfo,
  PrinterSettings,
  PrintPurpose,
  SavedPrinter,
} from '../types/printer';
import { notifyError, notifySuccess } from '../utils/feedback';

type OpenSheet =
  | { kind: 'add' }
  | { kind: 'form'; printer: SavedPrinter; isNew: boolean }
  | { kind: 'info'; printer: SavedPrinter }
  | null;

/** Starting point for a new printer; the name often gives its type away. */
function printerFromDevice(device: BluetoothDeviceInfo): SavedPrinter {
  const name = device.name || 'Bluetooth printer';
  return {
    address: device.address,
    name,
    language: /label|sticker|barcode|tsc|tspl/i.test(name) ? 'tspl' : 'escpos',
    paperWidth: /80/.test(name) ? 80 : 58,
    labelSize: { widthMm: 50, heightMm: 25, gapMm: 2 },
  };
}

export function PrintersScreen() {
  const [settings, setSettings] = useState<PrinterSettings | null>(null);
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [testingAddress, setTestingAddress] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    loadPrinterSettings().then(loaded => {
      if (mountedRef.current) {
        setSettings(loaded);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  if (!settings) {
    return <StateView loading message="Loading printers..." />;
  }

  const update = (next: PrinterSettings) => {
    setSettings(next);
    savePrinterSettings(next).catch(() =>
      notifyError('Printer not saved', 'Please try again.'),
    );
  };

  const togglePurpose = (printer: SavedPrinter, purpose: PrintPurpose) => {
    const isSelected =
      printerFor(settings, purpose)?.address === printer.address;
    update(
      assignPrinter(settings, purpose, isSelected ? null : printer.address),
    );
  };

  const handleTest = async (printer: SavedPrinter) => {
    if (testingAddress) {
      return;
    }
    setTestingAddress(printer.address);
    try {
      await printTestPage(printer);
      notifySuccess('Test sent to printer', printer.name);
    } catch (error) {
      notifyError(
        'Test not printed',
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      if (mountedRef.current) {
        setTestingAddress(null);
      }
    }
  };

  const confirmRemove = (printer: SavedPrinter) => {
    Alert.alert(
      `Remove ${printer.name}?`,
      'It stays paired with this phone, so you can add it again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setSheet(null);
            update(removePrinter(settings, printer.address));
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      {settings.printers.length === 0 ? (
        <StateView
          testID="printers-empty"
          icon="printer-outline"
          title="No printers yet"
          message="Add a Bluetooth printer for bills, labels or both."
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Section>
            <InfoRow label="Bills print on" valueTestID="printers-bill-name">
              {printerFor(settings, 'bill')?.name ?? 'Not chosen'}
            </InfoRow>
            <InfoRow label="Labels print on" valueTestID="printers-label-name">
              {printerFor(settings, 'label')?.name ?? 'Not chosen'}
            </InfoRow>
          </Section>

          {settings.printers.map(printer => (
            <Section
              key={printer.address}
              testID={`printer-card-${printer.address}`}
            >
              <View style={styles.cardHeader}>
                <IconBubble
                  icon={
                    printer.language === 'escpos'
                      ? 'receipt-text-outline'
                      : 'barcode'
                  }
                />
                <View style={layout.flex}>
                  <Text
                    variant="titleMedium"
                    numberOfLines={1}
                    style={layout.bold}
                  >
                    {printer.name}
                  </Text>
                  <Text variant="bodySmall" style={layout.muted}>
                    {printer.language === 'escpos'
                      ? `Receipt roll, ${printer.paperWidth} mm`
                      : `Stickers, ${printer.labelSize.widthMm} x ${printer.labelSize.heightMm} mm`}
                  </Text>
                </View>
                <IconButton
                  testID={`printer-edit-${printer.address}`}
                  icon="pencil-outline"
                  style={styles.edit}
                  accessibilityLabel={`Edit ${printer.name}`}
                  onPress={() =>
                    setSheet({ kind: 'form', printer, isNew: false })
                  }
                />
              </View>

              <View style={styles.purposes}>
                <Text variant="titleSmall" style={layout.secondary}>
                  Use for
                </Text>
                {(['bill', 'label'] as const)
                  .filter(purpose => canPrint(printer, purpose))
                  .map(purpose => (
                    <SelectChip
                      key={purpose}
                      testID={`printer-use-${purpose}-${printer.address}`}
                      selected={
                        printerFor(settings, purpose)?.address ===
                        printer.address
                      }
                      onPress={() => togglePurpose(printer, purpose)}
                    >
                      {purpose === 'bill' ? 'Bills' : 'Labels'}
                    </SelectChip>
                  ))}
              </View>

              <View style={layout.row}>
                <Button
                  testID={`printer-test-${printer.address}`}
                  mode="contained-tonal"
                  icon="printer-outline"
                  compact
                  style={layout.flex}
                  contentStyle={styles.button}
                  loading={testingAddress === printer.address}
                  disabled={testingAddress !== null}
                  onPress={() => handleTest(printer)}
                >
                  Test print
                </Button>
                <Button
                  testID={`printer-info-${printer.address}`}
                  mode="outlined"
                  icon="information-outline"
                  compact
                  style={layout.flex}
                  contentStyle={styles.button}
                  disabled={testingAddress !== null}
                  onPress={() => setSheet({ kind: 'info', printer })}
                >
                  Details
                </Button>
              </View>
            </Section>
          ))}
        </ScrollView>
      )}

      <View style={styles.footer}>
        <Button
          testID="printers-add"
          mode="contained"
          icon="plus"
          style={styles.add}
          contentStyle={styles.addContent}
          onPress={() => setSheet({ kind: 'add' })}
        >
          Add printer
        </Button>
      </View>

      <AddPrinterSheet
        visible={sheet?.kind === 'add'}
        savedAddresses={settings.printers.map(printer => printer.address)}
        onSelect={device =>
          setSheet({
            kind: 'form',
            printer: printerFromDevice(device),
            isNew: true,
          })
        }
        onClose={() => setSheet(null)}
      />
      {sheet?.kind === 'form' ? (
        <PrinterFormSheet
          key={sheet.printer.address}
          printer={sheet.printer}
          isNew={sheet.isNew}
          onSave={printer => {
            update(upsertPrinter(settings, printer));
            setSheet(null);
            notifySuccess('Printer saved', printer.name);
          }}
          onRemove={() => confirmRemove(sheet.printer)}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet?.kind === 'info' ? (
        <PrinterInfoSheet
          printer={sheet.printer}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingTop: 0, gap: spacing.md },
  cardHeader: { ...layout.row, gap: spacing.md },
  edit: { margin: 0, width: 44, height: 44 },
  purposes: { ...layout.row, gap: spacing.md },
  button: { minHeight: 46 },
  footer: { padding: spacing.lg, paddingTop: spacing.sm },
  add: { borderRadius: radius.md },
  addContent: { minHeight: 50 },
});
