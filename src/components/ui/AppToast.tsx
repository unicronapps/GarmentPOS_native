import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast, { ToastConfig } from 'react-native-toast-message';
import { colors, radius, Tone, tones } from '../../theme';

function ToastCard({
  tone,
  icon,
  title,
  message,
}: {
  tone: Tone;
  icon: string;
  title?: string;
  message?: string;
}) {
  return (
    <Surface
      elevation={4}
      style={[styles.card, { borderLeftColor: tones[tone].accent }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Icon source={icon} size={24} color={tones[tone].accent} />
      <View style={styles.body}>
        {title ? (
          <Text variant="titleSmall" style={styles.title}>
            {title}
          </Text>
        ) : null}
        {message ? (
          <Text variant="bodySmall" numberOfLines={3} style={styles.message}>
            {message}
          </Text>
        ) : null}
      </View>
    </Surface>
  );
}

const toastConfig: ToastConfig = {
  success: ({ text1, text2 }) => (
    <ToastCard
      tone="success"
      icon="check-circle"
      title={text1}
      message={text2}
    />
  ),
  error: ({ text1, text2 }) => (
    <ToastCard
      tone="danger"
      icon="alert-circle"
      title={text1}
      message={text2}
    />
  ),
};

/** Toast host. Mounted once at the app root and once inside each open dialog. */
export function AppToast() {
  const insets = useSafeAreaInsets();
  return <Toast config={toastConfig} topOffset={insets.top + 12} />;
}

const styles = StyleSheet.create({
  card: {
    width: '92%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderLeftWidth: 5,
    backgroundColor: colors.surface,
  },
  body: { flex: 1 },
  title: { fontWeight: '700', color: colors.text },
  message: { color: colors.textSecondary },
});
