import { PrinterLanguage, PrinterProperties } from '../types/printer';
import { toBytes } from './text';

const DLE_EOT = [0x10, 0x04];
const GS_I = [0x1d, 0x49];

/** Each language has its own questions; the wrong ones would print garbage. */
export const PROPERTY_QUERIES: Record<PrinterLanguage, number[][]> = {
  escpos: [
    [...DLE_EOT, 2],
    [...DLE_EOT, 4],
    [...GS_I, 66],
    [...GS_I, 67],
    [...GS_I, 65],
    [...GS_I, 68],
  ],
  tspl: [[0x1b, ...toBytes('!?')], toBytes('~!T\r\n')],
};

function readText(reply: number[] | undefined): string | null {
  const text = String.fromCharCode(
    ...(reply ?? []).filter(byte => byte >= 0x20 && byte <= 0x7e),
  )
    // ESC/POS answers start with "_"
    .replace(/^_/, '')
    .trim();
  return text || null;
}

/** ESC/POS status bytes have fixed bits, which tells them from stray data. */
function readStatus(reply: number[] | undefined): number | null {
  // eslint-disable-next-line no-bitwise
  return reply?.find(byte => (byte & 0x93) === 0x12) ?? null;
}

/* eslint-disable no-bitwise */
function parseEscPos(replies: number[][]): PrinterProperties {
  const offline = readStatus(replies[0]);
  const paperByte = readStatus(replies[1]);

  let paper: string | null = null;
  if (paperByte !== null) {
    if (paperByte & 0x60) {
      paper = 'Out of paper';
    } else {
      paper = paperByte & 0x0c ? 'Running low' : 'Loaded';
    }
  }

  let status: string | null = null;
  if (offline !== null) {
    if (offline & 0x04) {
      status = 'Cover is open';
    } else if (offline & 0x20) {
      status = 'Out of paper';
    } else {
      status = offline & 0x40 ? 'Printer error' : 'Ready';
    }
  }

  return {
    status,
    statusOk: status === 'Ready' && paper !== 'Out of paper',
    paper,
    maker: readText(replies[2]),
    model: readText(replies[3]),
    firmware: readText(replies[4]),
    serial: readText(replies[5]),
  };
}

function parseTspl(replies: number[][]): PrinterProperties {
  const byte = replies[0]?.[0];
  let status: string | null = null;
  let paper: string | null = null;
  if (byte !== undefined) {
    paper = byte & 0x04 ? 'Out of labels' : 'Loaded';
    if (byte & 0x01) {
      status = 'Cover is open';
    } else if (byte & 0x02) {
      status = 'Labels are jammed';
    } else if (byte & 0x04) {
      status = 'Out of labels';
    } else if (byte & 0x08) {
      status = 'Out of ribbon';
    } else if (byte & 0x10) {
      status = 'Paused';
    } else if (byte & 0x20) {
      status = 'Printing';
    } else {
      status = byte & 0x80 ? 'Printer error' : 'Ready';
    }
  }
  return {
    status,
    statusOk: status === 'Ready' || status === 'Printing',
    paper,
    maker: null,
    model: readText(replies[1]),
    firmware: null,
    serial: null,
  };
}
/* eslint-enable no-bitwise */

export function parseProperties(
  language: PrinterLanguage,
  replies: number[][],
): PrinterProperties {
  return language === 'escpos' ? parseEscPos(replies) : parseTspl(replies);
}
