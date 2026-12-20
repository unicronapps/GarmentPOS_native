/** "*" is times; the calculator text uses only digits, "." and these signs. */
export type QuickBillKey =
  | '0'
  | '00'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | '*'
  | '+'
  | '-'
  | '%'
  | 'back'
  | 'clear';

export interface QuickBillTerm {
  /** `item` is sold, `discount` comes off the bill. */
  kind: 'item' | 'discount';
  unitPrice: number;
  qty: number;
  amount: number;
  /** Set for a discount such as "-10%". */
  percent: number | null;
  /** Where the term sits in the text, including the sign before it. */
  start: number;
  end: number;
}

export interface QuickBill {
  terms: QuickBillTerm[];
  subtotal: number;
  discount: number;
  total: number;
  error: string | null;
}

const MAX_DIGITS = 7;
const MAX_LENGTH = 400;
/** Largest unit price the sale_items table can hold, in paise. */
const MAX_PAISE = 9_999_999_999;

/** Applies one key, ignoring any that would make the text invalid. */
export function pressQuickBillKey(text: string, key: QuickBillKey): string {
  if (key === 'clear') {
    return '';
  }
  if (key === 'back') {
    return text.slice(0, -1);
  }
  if (text.length >= MAX_LENGTH) {
    return text;
  }
  if (key === '+' || key === '-' || key === '*') {
    const base = text.replace(/[+\-*.]+$/, '');
    return !base || (key === '*' && base.endsWith('%')) ? text : base + key;
  }
  if (key === '%') {
    // Only as a plain discount: "-10%"
    return /-\d+(\.\d+)?$/.test(text) ? `${text}%` : text;
  }
  if (text.endsWith('%')) {
    return text;
  }

  const current = text.match(/[\d.]*$/)?.[0] ?? '';
  if (key === '.') {
    return current.includes('.') ? text : `${text}${current ? '' : '0'}.`;
  }
  const [whole, decimals] = current.split('.');
  if (decimals !== undefined) {
    return decimals.length + key.length > 2 ? text : text + key;
  }
  if (current === '' || current === '0') {
    // No leading zeros, so "0" then "5" becomes "5"
    const digit = key === '00' ? '0' : key;
    return text.slice(0, text.length - current.length) + digit;
  }
  return whole.length + key.length > MAX_DIGITS ? text : text + key;
}

/**
 * Splits "312*2+150-10%" into bill lines. Reads "price * quantity": the last
 * whole number is the quantity, and the rest multiply into the price.
 * Works in paise, because 0.1 + 0.2 is not 0.3 in JavaScript.
 */
export function parseQuickBill(text: string): QuickBill {
  const terms: QuickBillTerm[] = [];
  let subtotal = 0;
  let discount = 0;
  let tooLarge = false;

  for (const match of text.matchAll(/([+-]?)([\d.*]+)(%?)/g)) {
    const factors = match[2]
      .split('*')
      .filter(Boolean)
      .map(factor => Math.round(Number(factor) * 100));
    const isDiscount = match[1] === '-';
    const percent = match[3] ? factors[0] / 100 : null;

    let qty = 1;
    let pricePaise: number;
    if (percent !== null) {
      pricePaise = Math.round(((subtotal - discount) * percent) / 100);
    } else {
      if (factors.length > 1) {
        const qtyIndex = factors.reduce(
          (found, factor, index) =>
            factor > 0 && factor % 100 === 0 ? index : found,
          -1,
        );
        if (qtyIndex >= 0) {
          qty = factors.splice(qtyIndex, 1)[0] / 100;
        }
      }
      pricePaise = factors.reduce((price, factor) =>
        Math.round((price * factor) / 100),
      );
    }

    const amount = pricePaise * qty;
    tooLarge = tooLarge || amount > MAX_PAISE;
    if (isDiscount) {
      discount += amount;
    } else {
      subtotal += amount;
    }
    terms.push({
      kind: isDiscount ? 'discount' : 'item',
      unitPrice: pricePaise / 100,
      qty,
      amount: amount / 100,
      percent,
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  const total = subtotal - discount;
  let error: string | null = null;
  if (tooLarge || subtotal > MAX_PAISE) {
    error = 'This amount is too large for a bill.';
  } else if (total < 0) {
    error = 'The discount is more than the bill.';
  }
  return {
    terms,
    subtotal: subtotal / 100,
    discount: discount / 100,
    total: Math.max(0, total) / 100,
    error,
  };
}

/** Takes one line out of the calculation. */
export function removeQuickBillTerm(text: string, term: QuickBillTerm): string {
  const rest = text.slice(0, term.start) + text.slice(term.end);
  return rest.startsWith('+') ? rest.slice(1) : rest;
}

/** "312*2+150" as people write it: "312 × 2 + 150". */
export function formatQuickBillText(text: string): string {
  return text
    .replace(/\*/g, ' × ')
    .replace(/\+/g, ' + ')
    .replace(/-/g, ' − ');
}
