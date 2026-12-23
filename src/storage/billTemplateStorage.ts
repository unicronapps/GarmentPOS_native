import AsyncStorage from '@react-native-async-storage/async-storage';

/** Kept per phone, like printers: the bill layout belongs to the counter. */
export const BILL_TEMPLATE_STORAGE_KEY = '@garment_pos/bill_template';

export const MAX_TEMPLATE_LINES = 10;
export const MAX_TEMPLATE_LINE_LENGTH = 64;

export interface BillTemplateLine {
  id: string;
  text: string;
  /** A hidden line stays in the template but is left off the bill. */
  visible: boolean;
}

export interface BillTemplate {
  /** Printed under the store details, e.g. "Exchange within 7 days". */
  headers: BillTemplateLine[];
  /** Printed at the end of the bill. */
  footers: BillTemplateLine[];
  showAddress: boolean;
  showPhone: boolean;
  showGstin: boolean;
}

export const DEFAULT_BILL_TEMPLATE: BillTemplate = {
  headers: [],
  footers: [
    { id: 'thanks', text: 'Thank you for shopping with us!', visible: true },
  ],
  showAddress: true,
  showPhone: true,
  showGstin: true,
};

export function newTemplateLine(text = ''): BillTemplateLine {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    visible: true,
  };
}

/** The lines that go on the bill: shown and not blank. */
export function printedLines(lines: BillTemplateLine[]): string[] {
  return lines
    .filter(line => line.visible && line.text.trim())
    .map(line => line.text.trim());
}

function readLines(value: unknown): BillTemplateLine[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return value
    .filter(
      (line): line is BillTemplateLine =>
        typeof line?.id === 'string' &&
        typeof line.text === 'string' &&
        typeof line.visible === 'boolean',
    )
    .slice(0, MAX_TEMPLATE_LINES)
    .map(line => ({
      ...line,
      text: line.text.slice(0, MAX_TEMPLATE_LINE_LENGTH),
    }));
}

function readFlag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export async function loadBillTemplate(): Promise<BillTemplate> {
  try {
    const raw = await AsyncStorage.getItem(BILL_TEMPLATE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<BillTemplate>) : null;
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_BILL_TEMPLATE;
    }
    const d = DEFAULT_BILL_TEMPLATE;
    return {
      headers: readLines(parsed.headers) ?? d.headers,
      footers: readLines(parsed.footers) ?? d.footers,
      showAddress: readFlag(parsed.showAddress, d.showAddress),
      showPhone: readFlag(parsed.showPhone, d.showPhone),
      showGstin: readFlag(parsed.showGstin, d.showGstin),
    };
  } catch {
    return DEFAULT_BILL_TEMPLATE;
  }
}

export async function saveBillTemplate(template: BillTemplate): Promise<void> {
  await AsyncStorage.setItem(
    BILL_TEMPLATE_STORAGE_KEY,
    JSON.stringify(template),
  );
}
