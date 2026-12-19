import React, { useEffect, useRef } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { IconButton, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  /** `sheet` slides up from the bottom edge, within thumb reach. */
  variant?: 'dialog' | 'sheet';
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
  variant = 'dialog',
  children,
}: AppModalProps) {
  const insets = useSafeAreaInsets();
  const isSheet = variant === 'sheet';
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isSheet || !visible) {
      return;
    }
    slide.setValue(SHEET_TRAVEL);
    const animation = Animated.timing(slide, {
      toValue: 0,
      duration: 220,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [isSheet, visible, slide]);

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
        style={[styles.backdrop, isSheet && styles.sheetBackdrop]}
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
        <Animated.View
          style={[
            styles.frame,
            isSheet && styles.sheetFrame,
            { transform: [{ translateY: slide }] },
          ]}
        >
          <Surface
            elevation={3}
            style={[
              styles.card,
              isSheet && styles.sheet,
              isSheet && { paddingBottom: Math.max(insets.bottom, spacing.lg) },
            ]}
          >
            {isSheet ? <View style={styles.handle} /> : null}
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
        </Animated.View>
      </KeyboardAvoidingView>
      {visible ? <AppToast /> : null}
    </Modal>
  );
}

/** Enough to start the sheet visibly lower; the fade hides the rest. */
const SHEET_TRAVEL = 320;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: colors.scrim,
  },
  sheetBackdrop: { justifyContent: 'flex-end', padding: 0 },
  frame: { width: '100%', maxWidth: 480, maxHeight: '86%' },
  sheetFrame: { maxWidth: 600, maxHeight: '92%' },
  sheet: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  card: {
    flexShrink: 1,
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
