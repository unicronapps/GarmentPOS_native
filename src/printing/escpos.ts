import {
  BillTemplate,
  DEFAULT_BILL_TEMPLATE,
  printedLines,
} from '../storage/billTemplateStorage';
import { PaperWidth } from '../types/printer';
import { PrintableVariantLabel } from '../types/product';
import { CustomerRecord, SaleRecord } from '../types/billing';
import { formatDate, formatMoney } from '../utils/format';
import { VariantLabelInfo } from '../utils/whatsappBill';
import { saleItemLabel, saleItemName } from '../utils/saleItem';
import { encodeCode128 } from './code128';
import { spread, toBytes, toPrintable, wrapText } from './text';

const ESC = 0x1b;
const GS = 0x1d;

/** Characters per line and printable dots of the two common roll widths. */
const PAPER: Record<PaperWidth, { columns: number; dots: number }> = {
  58: { columns: 32, dots: 384 },
  80: { columns: 48, dots: 576 },
};

class EscPosDocument {
  readonly columns: number;
  readonly dots: number;
  private readonly data: number[] = [ESC, 0x40];

  constructor(paperWidth: PaperWidth) {
    this.columns = PAPER[paperWidth].columns;
    this.dots = PAPER[paperWidth].dots;
  }

  center(on: boolean): this {
    return this.raw(ESC, 0x61, on ? 1 : 0);
  }

  bold(on: boolean): this {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }

  /** Double height keeps the number of characters per line. */
  tall(on: boolean): this {
    return this.raw(GS, 0x21, on ? 0x01 : 0x00);
  }

  text(value: string): this {
    return this.lines(wrapText(value, this.columns));
  }

  pair(left: string, right: string): this {
    return this.lines(spread(left, right, this.columns));
  }

  rule(): this {
    return this.lines(['-'.repeat(this.columns)]);
  }

  barcode(value: string): this {
    const { data, modules } = encodeCode128(value);
    const barWidth = 2;
    if (modules * barWidth > this.dots) {
      throw new Error(`Barcode "${value}" is too long for this paper.`);
    }
    return this.raw(GS, 0x68, 60)
      .raw(GS, 0x77, barWidth)
      .raw(GS, 0x48, 2)
      .raw(GS, 0x6b, 73, data.length, ...data)
      .raw(0x0a);
  }

  feed(count: number): this {
    return this.raw(ESC, 0x64, count);
  }

  /** Printers without a cutter ignore the cut. */
  finish(): number[] {
    this.feed(3).raw(GS, 0x56, 66, 0);
    return this.data;
  }

  private lines(values: string[]): this {
    for (const value of values) {
      this.raw(...toBytes(value), 0x0a);
    }
    return this;
  }

  private raw(...values: number[]): this {
    this.data.push(...values);
    return this;
  }
}

export interface BillPrintData {
  store: {
    name: string;
    address?: string | null;
    phone?: string | null;
    gstin?: string | null;
  };
  sale: SaleRecord;
  customer?: CustomerRecord | null;
  variantLabels: Record<string, VariantLabelInfo>;
  /** The shop's own header and footer lines; the default when left out. */
  template?: BillTemplate;
}

function amount(value: number | string | null | undefined): string {
  return formatMoney(value).replace('₹', '');
}

export function buildBill(
  data: BillPrintData,
  paperWidth: PaperWidth,
): number[] {
  const {
    store,
    sale,
    customer,
    variantLabels,
    template = DEFAULT_BILL_TEMPLATE,
  } = data;
  const doc = new EscPosDocument(paperWidth);

  doc.center(true).bold(true).tall(true).text(store.name);
  doc.tall(false).bold(false);
  if (store.address && template.showAddress) {
    doc.text(store.address);
  }
  if (store.phone && template.showPhone) {
    doc.text(`Phone: ${store.phone}`);
  }
  if (store.gstin && template.showGstin) {
    doc.text(`GSTIN: ${store.gstin}`);
  }
  for (const line of printedLines(template.headers)) {
    doc.text(line);
  }
  doc.center(false).rule();

  doc.bold(true).text(`Bill No: ${sale.bill_no}`).bold(false);
  doc.text(formatDate(sale.created_at));
  if (customer) {
    doc.text(
      `Customer: ${[customer.name, customer.phone].filter(Boolean).join(', ')}`,
    );
  }
  doc.rule();

  (sale.items ?? []).forEach((item, index) => {
    const info = saleItemLabel(item, variantLabels);
    doc
      .bold(true)
      .text(saleItemName(item, info, index))
      .bold(false);
    if (info) {
      doc.text(`${info.colour} / ${info.size}`);
    }
    doc.pair(
      `${item.qty} x ${amount(item.unit_price)}`,
      amount(item.line_total),
    );
  });
  doc.rule();

  const subtotal = Number(sale.subtotal ?? 0);
  const discount = Number(sale.discount ?? 0);
  const tax = Number(sale.tax ?? 0);
  const points = Number(sale.points_redeemed ?? 0);
  const total = Number(sale.total ?? 0);
  doc.pair('Subtotal', amount(subtotal));
  if (discount > 0) {
    doc.pair('Discount', `-${amount(discount)}`);
  }
  if (tax > 0) {
    const isIncluded = total + points <= subtotal - discount + 0.01;
    doc.pair(isIncluded ? 'GST (included)' : 'GST', amount(tax));
  }
  if (points > 0) {
    doc.pair('Points used', `${points}`);
  }
  doc.bold(true).tall(true).pair('TOTAL', formatMoney(total));
  doc.tall(false).bold(false);

  for (const payment of sale.payments ?? []) {
    doc.pair(
      `Paid by ${payment.method.replace(/_/g, ' ').toUpperCase()}`,
      amount(payment.amount),
    );
  }
  doc.rule().center(true);
  const earned = Number(sale.points_earned ?? 0);
  if (earned > 0) {
    doc.text(`You earned ${earned} points`);
  }
  for (const line of printedLines(template.footers)) {
    doc.text(line);
  }
  doc.center(false);
  return doc.finish();
}

/** Barcode labels printed one after another on a receipt roll. */
export function buildReceiptLabels(
  labels: Array<{ label: PrintableVariantLabel; copies: number }>,
  paperWidth: PaperWidth,
): number[] {
  const doc = new EscPosDocument(paperWidth).center(true);
  for (const { label, copies } of labels) {
    for (let copy = 0; copy < copies; copy += 1) {
      doc.bold(true).text(label.productName).bold(false);
      doc.text(
        `${label.colour} / ${label.size}   ${formatMoney(label.sellingPrice)}`,
      );
      doc.barcode(label.barcode).feed(2);
    }
  }
  return doc.finish();
}

export function buildReceiptTest(
  printerName: string,
  paperWidth: PaperWidth,
): number[] {
  const doc = new EscPosDocument(paperWidth);
  doc.center(true).bold(true).tall(true).text('Printer is ready');
  doc.tall(false).bold(false).text(toPrintable(printerName)).center(false);
  doc.rule().pair('Left edge', 'Right edge').rule();
  doc.center(true).text(`${paperWidth} mm paper`).barcode('1234567890');
  return doc.finish();
}
