import { formatDay, formatTime } from './dates';

/** Indian digit grouping (1,23,456). Done by hand: Hermes may lack en-IN data. */
function groupDigits(digits: string): string {
  if (digits.length <= 3) {
    return digits;
  }
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return `${head},${digits.slice(-3)}`;
}

export function formatMoney(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) {
    return '₹0';
  }
  const [whole, decimals] = Math.abs(num)
    .toFixed(num % 1 === 0 ? 0 : 2)
    .split('.');
  return `${num < 0 ? '-' : ''}₹${groupDigits(whole)}${
    decimals ? `.${decimals}` : ''
  }`;
}

/** Like formatMoney, but shows a dash when no price has been set. */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return formatMoney(value);
}

export function formatDate(iso: string): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return `${formatDay(iso)}, ${formatTime(iso)}`;
}
