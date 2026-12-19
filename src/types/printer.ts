/**
 * The command language a printer understands. Receipt printers speak ESC/POS;
 * most sticker label printers speak TSPL.
 */
export type PrinterLanguage = 'escpos' | 'tspl';
export type PrintPurpose = 'bill' | 'label';
export type PaperWidth = 58 | 80;

export interface LabelSize {
  widthMm: number;
  heightMm: number;
  gapMm: number;
}

export interface SavedPrinter {
  address: string;
  name: string;
  language: PrinterLanguage;
  /** Roll width of a receipt printer. */
  paperWidth: PaperWidth;
  /** Sticker size of a label printer. */
  labelSize: LabelSize;
}

export interface PrinterSettings {
  printers: SavedPrinter[];
  billPrinterAddress: string | null;
  labelPrinterAddress: string | null;
}

export interface BluetoothDeviceInfo {
  address: string;
  name: string | null;
  paired: boolean;
  deviceClass: number;
  /** Bluetooth Low Energy only; these cannot take print jobs from this app. */
  lowEnergyOnly: boolean;
}

/** What a printer says about itself. Null means it did not answer. */
export interface PrinterProperties {
  status: string | null;
  statusOk: boolean;
  paper: string | null;
  maker: string | null;
  model: string | null;
  firmware: string | null;
  serial: string | null;
}
