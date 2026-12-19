import { colors } from '../theme';

const SWATCH_COLORS: Record<string, string> = {
  navy: '#1E3A8A',
  white: '#FFFFFF',
  olive: '#4D7C0F',
  black: '#0F172A',
  blue: '#2563EB',
  red: '#DC2626',
  green: '#16A34A',
  grey: '#64748B',
  gray: '#64748B',
  beige: '#D6D3D1',
  maroon: '#7F1D1D',
  pink: '#EC4899',
  yellow: '#FACC15',
  orange: '#F97316',
  purple: '#7E22CE',
  brown: '#78350F',
  cream: '#FEF3C7',
};

/** Closest known dot colour for a garment colour name. */
export function swatchColor(colour: string): string {
  return SWATCH_COLORS[colour.trim().toLowerCase()] ?? colors.outline;
}
