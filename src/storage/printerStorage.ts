import AsyncStorage from '@react-native-async-storage/async-storage';
import { PrinterSettings, PrintPurpose, SavedPrinter } from '../types/printer';

/** Kept per phone, not per account: printers belong to the counter. */
export const PRINTER_STORAGE_KEY = '@garment_pos/printers';

export const EMPTY_PRINTER_SETTINGS: PrinterSettings = {
  printers: [],
  billPrinterAddress: null,
  labelPrinterAddress: null,
};

function isSavedPrinter(value: unknown): value is SavedPrinter {
  const printer = value as SavedPrinter | null;
  return (
    typeof printer?.address === 'string' &&
    typeof printer.name === 'string' &&
    (printer.language === 'escpos' || printer.language === 'tspl') &&
    (printer.paperWidth === 58 || printer.paperWidth === 80) &&
    [
      printer.labelSize?.widthMm,
      printer.labelSize?.heightMm,
      printer.labelSize?.gapMm,
    ].every(Number.isFinite)
  );
}

export async function loadPrinterSettings(): Promise<PrinterSettings> {
  try {
    const raw = await AsyncStorage.getItem(PRINTER_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<PrinterSettings>) : null;
    if (!parsed || !Array.isArray(parsed.printers)) {
      return EMPTY_PRINTER_SETTINGS;
    }
    return {
      printers: parsed.printers.filter(isSavedPrinter),
      billPrinterAddress: parsed.billPrinterAddress ?? null,
      labelPrinterAddress: parsed.labelPrinterAddress ?? null,
    };
  } catch {
    return EMPTY_PRINTER_SETTINGS;
  }
}

export async function savePrinterSettings(
  settings: PrinterSettings,
): Promise<void> {
  await AsyncStorage.setItem(PRINTER_STORAGE_KEY, JSON.stringify(settings));
}

/** Label printers cannot print a bill; receipt printers can do both. */
export function canPrint(
  printer: SavedPrinter,
  purpose: PrintPurpose,
): boolean {
  return purpose === 'label' || printer.language === 'escpos';
}

export function printerFor(
  settings: PrinterSettings,
  purpose: PrintPurpose,
): SavedPrinter | null {
  const address =
    purpose === 'bill'
      ? settings.billPrinterAddress
      : settings.labelPrinterAddress;
  const printer = settings.printers.find(item => item.address === address);
  return printer && canPrint(printer, purpose) ? printer : null;
}

export function assignPrinter(
  settings: PrinterSettings,
  purpose: PrintPurpose,
  address: string | null,
): PrinterSettings {
  return purpose === 'bill'
    ? { ...settings, billPrinterAddress: address }
    : { ...settings, labelPrinterAddress: address };
}

/** Adds or replaces a printer, and gives it any job nothing else does yet. */
export function upsertPrinter(
  settings: PrinterSettings,
  printer: SavedPrinter,
): PrinterSettings {
  const exists = settings.printers.some(p => p.address === printer.address);
  let next: PrinterSettings = {
    ...settings,
    printers: exists
      ? settings.printers.map(p =>
          p.address === printer.address ? printer : p,
        )
      : [...settings.printers, printer],
  };
  if (
    next.billPrinterAddress === printer.address &&
    !canPrint(printer, 'bill')
  ) {
    next = assignPrinter(next, 'bill', null);
  }
  if (!exists) {
    const purpose: PrintPurpose =
      printer.language === 'escpos' ? 'bill' : 'label';
    if (!printerFor(next, purpose)) {
      next = assignPrinter(next, purpose, printer.address);
    }
  }
  return next;
}

export function removePrinter(
  settings: PrinterSettings,
  address: string,
): PrinterSettings {
  const keep = (current: string | null) =>
    current === address ? null : current;
  return {
    printers: settings.printers.filter(p => p.address !== address),
    billPrinterAddress: keep(settings.billPrinterAddress),
    labelPrinterAddress: keep(settings.labelPrinterAddress),
  };
}
