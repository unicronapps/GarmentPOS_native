import { buildReceiptLabels } from '../printing/escpos';
import { buildStickerLabels } from '../printing/tspl';
import { PrintableVariantLabel, PrintLabelsResult } from '../types/product';
import { sendToPrinter } from './bluetoothPrinterService';
import { requirePrinter } from './printService';

/**
 * Prints Code 128 labels on the selected label printer.
 * Defaults copies for each variant to its purchase quantity.
 */
export async function printLabels(
  variants: PrintableVariantLabel[],
  copies?: Record<string, number>,
): Promise<PrintLabelsResult> {
  const jobs = variants
    .map(label => ({
      label,
      copies: Math.max(
        0,
        Math.floor(copies?.[label.variantId] ?? label.quantity),
      ),
    }))
    .filter(job => job.copies > 0);

  if (jobs.length > 0) {
    const printer = await requirePrinter('label');
    await sendToPrinter(
      printer.address,
      printer.language === 'tspl'
        ? buildStickerLabels(jobs, printer.labelSize)
        : buildReceiptLabels(jobs, printer.paperWidth),
    );
  }

  return {
    queued: jobs.length > 0,
    totalLabels: jobs.reduce((sum, job) => sum + job.copies, 0),
    items: jobs.map(job => ({
      variantId: job.label.variantId,
      barcode: job.label.barcode,
      copies: job.copies,
    })),
  };
}
