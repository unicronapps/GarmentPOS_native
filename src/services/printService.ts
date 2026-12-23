import { buildBill, buildReceiptTest } from '../printing/escpos';
import { parseProperties, PROPERTY_QUERIES } from '../printing/properties';
import { buildStickerTest } from '../printing/tspl';
import { loadBillTemplate } from '../storage/billTemplateStorage';
import { loadPrinterSettings, printerFor } from '../storage/printerStorage';
import { StoreProfile, TenantAuthData } from '../types/auth';
import { CustomerRecord, SaleRecord } from '../types/billing';
import {
  PrinterProperties,
  PrintPurpose,
  SavedPrinter,
} from '../types/printer';
import { VariantLabelInfo } from '../utils/whatsappBill';
import { queryPrinter, sendToPrinter } from './bluetoothPrinterService';
import { fetchSaleById, loadVariantLabels } from './salesService';

export class NoPrinterError extends Error {
  constructor(readonly purpose: PrintPurpose) {
    super(
      purpose === 'bill'
        ? 'No bill printer is set up yet.'
        : 'No label printer is set up yet.',
    );
    this.name = 'NoPrinterError';
  }
}

export async function requirePrinter(
  purpose: PrintPurpose,
): Promise<SavedPrinter> {
  const printer = printerFor(await loadPrinterSettings(), purpose);
  if (!printer) {
    throw new NoPrinterError(purpose);
  }
  return printer;
}

export interface PrintBillParams {
  sale: SaleRecord;
  customer?: CustomerRecord | null;
  variantLabels: Record<string, VariantLabelInfo>;
  tenant: TenantAuthData | null;
  store: StoreProfile | null;
  accessToken?: string | null;
}

export async function printBill({
  sale,
  customer,
  variantLabels,
  tenant,
  store,
  accessToken,
}: PrintBillParams): Promise<SavedPrinter> {
  const printer = await requirePrinter('bill');

  // A bill opened from a list arrives without its items
  const fullSale = sale.items?.length
    ? sale
    : await fetchSaleById(sale.id, accessToken);
  if (!fullSale?.items?.length) {
    throw new Error('The items on this bill could not be loaded.');
  }

  let labels = variantLabels;
  if (fullSale.items.some(
      item => item.variant_id && !labels[item.variant_id],
    )) {
    labels = {
      ...(await loadVariantLabels(tenant?.storeId, accessToken)),
      ...variantLabels,
    };
  }

  await sendToPrinter(
    printer.address,
    buildBill(
      {
        store: {
          name: store?.name ?? tenant?.storeName ?? 'Garment POS',
          address: store?.address,
          phone: store?.phone ?? tenant?.phoneNumber,
          gstin: store?.gstin,
        },
        sale: fullSale,
        customer,
        variantLabels: labels,
        template: await loadBillTemplate(),
      },
      printer.paperWidth,
    ),
  );
  return printer;
}

export function printTestPage(printer: SavedPrinter): Promise<void> {
  return sendToPrinter(
    printer.address,
    printer.language === 'escpos'
      ? buildReceiptTest(printer.name, printer.paperWidth)
      : buildStickerTest(printer.labelSize),
  );
}

export async function readPrinterProperties(
  printer: SavedPrinter,
): Promise<PrinterProperties> {
  const replies = await queryPrinter(
    printer.address,
    PROPERTY_QUERIES[printer.language],
  );
  return parseProperties(printer.language, replies);
}
