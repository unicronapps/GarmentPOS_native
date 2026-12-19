import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { IconButton, Surface, Text } from 'react-native-paper';
import { colors, radius, spacing } from '../../theme';
import { AppToast } from './AppToast';

interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  testID?: string;
  closeTestID?: string;
  /** Rendered next to the title, e.g. a status pill. */
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  /** Wrap children in a ScrollView. Leave off when children include a list. */
  scrollable?: boolean;
  /** Close on backdrop tap. Leave off for forms so typed input is not lost. */
  dismissable?: boolean;
  children?: React.ReactNode;
}

/**
 * Dialog on top of the native Modal, so it also covers the header and tab bar.
 * It hosts its own toast because native modals render above the root one.
 */
export function AppModal({
  visible,
  onClose,
  title,
  subtitle,
  testID,
  closeTestID,
  headerRight,
  footer,
  scrollable = false,
  dismissable = false,
  children,
}: AppModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        testID={testID}
      >
        {dismissable ? (
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityLabel="Close dialog"
            onPress={onClose}
          />
        ) : null}
        <Surface elevation={3} style={styles.card}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text variant="titleLarge" style={styles.title}>
                {title}
              </Text>
              {subtitle ? (
                <Text variant="bodyMedium" style={styles.subtitle}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {headerRight}
            {closeTestID ? (
              <IconButton
                testID={closeTestID}
                icon="close"
                accessibilityLabel="Close"
                style={styles.close}
                onPress={onClose}
              />
            ) : null}
          </View>

          {scrollable ? (
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.body, styles.bodyContent]}>{children}</View>
          )}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Surface>
      </KeyboardAvoidingView>
      {visible ? <AppToast /> : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.scrim,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '86%',
    borderRadius: radius.lg + 4,
    padding: spacing.lg + 2,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerText: { flex: 1, gap: 2 },
  title: { fontWeight: '700', color: colors.text },
  subtitle: { color: colors.textSecondary },
  close: { margin: 0 },
  body: { flexGrow: 0, flexShrink: 1 },
  bodyContent: { gap: spacing.md },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
});
