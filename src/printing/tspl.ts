import { LabelSize } from '../types/printer';
import { PrintableVariantLabel } from '../types/product';
import { formatMoney } from '../utils/format';
import { encodeCode128 } from './code128';
import { toBytes, toPrintable } from './text';

/** 203 dpi, the resolution of nearly every small label printer. */
const DOTS_PER_MM = 8;
const MARGIN = 20;
/** Built-in fonts: width and height of one character in dots. */
const SMALL = { id: '2', width: 12, height: 20 };
const LARGE = { id: '3', width: 16, height: 24 };

function quote(text: string): string {
  return `"${toPrintable(text).replace(/"/g, "'")}"`;
}

function labelCommands(
  label: PrintableVariantLabel,
  copies: number,
  size: LabelSize,
): string[] {
  const width = size.widthMm * DOTS_PER_MM;
  const height = size.heightMm * DOTS_PER_MM;
  const usable = width - MARGIN * 2;

  const price = toPrintable(formatMoney(label.sellingPrice));
  const priceX = width - MARGIN - price.length * LARGE.width;
  const name = toPrintable(label.productName).slice(
    0,
    Math.floor(usable / SMALL.width),
  );
  const variant = toPrintable(`${label.colour} / ${label.size}`).slice(
    0,
    Math.max(0, Math.floor((priceX - MARGIN - SMALL.width) / SMALL.width)),
  );

  const { modules } = encodeCode128(label.barcode);
  const barWidth = Math.min(2, Math.floor(usable / modules));
  if (barWidth < 1) {
    throw new Error(
      `Barcode "${label.barcode}" is too long for a ${size.widthMm} mm label.`,
    );
  }
  const barcodeY = 12 + SMALL.height + 6 + LARGE.height + 8;
  // Leaves room for the number printed under the bars
  const barcodeHeight = Math.max(24, height - barcodeY - 34);

  return [
    'CLS',
    `TEXT ${MARGIN},12,"${SMALL.id}",0,1,1,${quote(name)}`,
    `TEXT ${MARGIN},${12 + SMALL.height + 8},"${SMALL.id}",0,1,1,${quote(
      variant,
    )}`,
    `TEXT ${Math.max(MARGIN, priceX)},${12 + SMALL.height + 6},"${
      LARGE.id
    }",0,1,1,${quote(price)}`,
    `BARCODE ${MARGIN},${barcodeY},"128",${barcodeHeight},1,0,${barWidth},${barWidth},"${label.barcode.replace(
      /"/g,
      '\\["]',
    )}"`,
    `PRINT 1,${copies}`,
  ];
}

export function buildStickerLabels(
  labels: Array<{ label: PrintableVariantLabel; copies: number }>,
  size: LabelSize,
): number[] {
  const commands = [
    `SIZE ${size.widthMm} mm,${size.heightMm} mm`,
    `GAP ${size.gapMm} mm,0 mm`,
    'DIRECTION 1',
    'CODEPAGE 437',
    ...labels.flatMap(({ label, copies }) =>
      labelCommands(label, copies, size),
    ),
  ];
  return toBytes(commands.map(command => `${command}\r\n`).join(''));
}

export function buildStickerTest(size: LabelSize): number[] {
  return buildStickerLabels(
    [
      {
        copies: 1,
        label: {
          variantId: 'test',
          productName: 'Printer is ready',
          colour: 'Blue',
          size: 'M',
          barcode: '1234567890',
          sellingPrice: 999,
          quantity: 1,
        },
      },
    ],
    size,
  );
}
