export const DEFAULT_SIZE_PRESETS = [
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  '28',
  '30',
  '32',
  '34',
  '36',
  '38',
  '40',
] as const;

export const DEFAULT_COLOUR_PRESETS = [
  'Black',
  'White',
  'Blue',
  'Navy',
  'Red',
  'Green',
  'Grey',
  'Beige',
] as const;

export const FALLBACK_SIZE = 'Free size';
export const FALLBACK_COLOUR = 'Default';

export function getVariantCellKey(colour: string, size: string): string {
  return `${colour.trim().toLowerCase()}::${size.trim().toLowerCase()}`;
}

export function sanitizeIntegerInput(value: string): string {
  return value.replace(/[^0-9]/g, '');
}

export function parseNonNegativeInt(value: string): number {
  const cleaned = sanitizeIntegerInput(value);
  if (!cleaned) {
    return 0;
  }
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
