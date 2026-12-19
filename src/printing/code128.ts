/**
 * Code 128 data for ESC/POS printers, packing digits in pairs so that long
 * numeric barcodes still fit the paper.
 */
export function encodeCode128(barcode: string): {
  data: number[];
  /** Bar widths needed, without the blank margins. */
  modules: number;
} {
  if (!/^[\x20-\x7e]+$/.test(barcode)) {
    throw new Error(`Barcode "${barcode}" has letters a printer cannot print.`);
  }
  const bytes = (text: string) => Array.from(text, c => c.charCodeAt(0));
  // Start, check and stop symbols
  const overhead = 35;

  if (/^\d{4,}$/.test(barcode)) {
    const pairs = barcode.match(/\d\d/g) ?? [];
    const last = barcode.length % 2 ? barcode.slice(-1) : '';
    return {
      data: [
        ...bytes('{C'),
        ...pairs.map(Number),
        ...(last ? bytes(`{B${last}`) : []),
      ],
      modules: overhead + 11 * (pairs.length + (last ? 2 : 0)),
    };
  }
  return {
    // "{" introduces a command, so a real one is sent twice
    data: bytes(`{B${barcode.replace(/\{/g, '{{')}`),
    modules: overhead + 11 * barcode.length,
  };
}
