import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Surface } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '../../theme';
import { layout } from '../../theme/layout';
import { useHeaderOffset } from './AppHeader';

interface KeyboardScreenProps {
  /** Fixed content above the scroll area, e.g. the camera. */
  top?: React.ReactNode;
  /** Actions pinned to the bottom, always within thumb reach. */
  footer?: React.ReactNode;
  /** Dialogs, rendered outside the scroll area. */
  modals?: React.ReactNode;
  scrollRef?: React.Ref<React.ComponentRef<typeof ScrollView>>;
  children: React.ReactNode;
}

/** Scrollable form screen that keeps its inputs and footer above the keyboard. */
export function KeyboardScreen({
  top,
  footer,
  modals,
  scrollRef,
  children,
}: KeyboardScreenProps) {
  const headerOffset = useHeaderOffset();
  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      {top}
      <KeyboardAvoidingView
        style={layout.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={headerOffset}
      >
        <ScrollView
          ref={scrollRef}
          style={layout.flex}
          contentContainerStyle={layout.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
        {footer ? (
          <Surface elevation={2} style={styles.footer}>
            {footer}
          </Surface>
        ) : null}
      </KeyboardAvoidingView>
      {modals}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surface },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
