import { StyleSheet } from 'react-native';
import { colors, spacing } from './index';

/** Layout and text primitives shared by every screen. */
export const layout = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.background },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: 10,
    flexGrow: 1,
  },
  header: {
    padding: spacing.lg,
    paddingBottom: 0,
    gap: spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stack: { gap: spacing.sm },
  muted: { color: colors.textMuted },
  secondary: { color: colors.textSecondary },
  bold: { fontWeight: '700' },
  amount: { fontWeight: '700', fontVariant: ['tabular-nums'] },
});
