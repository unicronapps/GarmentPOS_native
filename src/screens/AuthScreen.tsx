import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Button, Icon, Surface, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FormField, Notice } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { colors, radius, spacing } from '../theme';
import { layout } from '../theme/layout';
import { haptics, notifySuccess } from '../utils/feedback';

export function AuthScreen() {
  const { requestOtp, verifyOtpAndSignIn, isSendingOtp, isSigningIn } =
    useAuth();
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isBusy = isSendingOtp || isSigningIn;

  const handleSendOtp = async () => {
    if (isBusy) {
      return;
    }
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const result = await requestOtp(phoneNumber);
      setOtpSent(true);
      const trimmedPhone = phoneNumber.trim();
      setInfoMessage(
        result.message
          ? `${result.message} to ${trimmedPhone}`
          : `OTP sent to ${trimmedPhone}`,
      );
      haptics.success();
    } catch (error) {
      haptics.error();
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to send OTP. Please try again.',
      );
    }
  };

  const handleVerifyOtp = async () => {
    if (isBusy) {
      return;
    }
    setErrorMessage(null);
    try {
      const session = await verifyOtpAndSignIn(phoneNumber, otp);
      notifySuccess('Signed in', session.storeName);
    } catch (error) {
      haptics.error();
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Unable to verify OTP. Please try again.',
      );
    }
  };

  const handleChangePhone = () => {
    if (isBusy) {
      return;
    }
    setOtpSent(false);
    setOtp('');
    setInfoMessage(null);
    setErrorMessage(null);
  };

  return (
    <SafeAreaView style={layout.screen}>
      <KeyboardAvoidingView
        style={layout.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Icon source="hanger" size={38} color={colors.onPrimary} />
            </View>
            <Text variant="titleMedium" style={styles.brandName}>
              Garment POS
            </Text>
          </View>

          <Surface elevation={1} style={styles.card}>
            <View style={styles.heading}>
              <Text variant="headlineSmall" style={layout.bold}>
                Staff Sign In
              </Text>
              <Text variant="bodyMedium" style={layout.secondary}>
                {otpSent
                  ? 'Enter the OTP sent to your registered staff phone number.'
                  : 'Enter your registered staff phone number to receive a one-time OTP.'}
              </Text>
            </View>

            {errorMessage ? (
              <View testID="auth-error-banner">
                <Notice tone="danger">{errorMessage}</Notice>
              </View>
            ) : null}

            {infoMessage ? (
              <Notice tone="primary" testID="auth-info-banner">
                {infoMessage}
              </Notice>
            ) : null}

            <View style={layout.row}>
              <FormField
                testID="phone-number-input"
                label="Phone Number"
                icon="phone-outline"
                style={layout.flex}
                value={phoneNumber}
                onChangeText={text => {
                  setPhoneNumber(text);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                placeholder="10-digit staff phone"
                keyboardType="phone-pad"
                autoCapitalize="none"
                editable={!isBusy && !otpSent}
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (!otpSent) {
                    handleSendOtp();
                  }
                }}
              />
              {otpSent ? (
                <Button
                  testID="change-phone-button"
                  compact
                  disabled={isBusy}
                  onPress={handleChangePhone}
                >
                  Change
                </Button>
              ) : null}
            </View>

            {otpSent ? (
              <>
                <FormField
                  testID="otp-input"
                  label="OTP Code"
                  icon="lock-outline"
                  value={otp}
                  onChangeText={text => {
                    setOtp(text);
                    if (errorMessage) {
                      setErrorMessage(null);
                    }
                  }}
                  placeholder="Enter 4-digit OTP"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  maxLength={8}
                  editable={!isBusy}
                  returnKeyType="done"
                  onSubmitEditing={handleVerifyOtp}
                />
                <Button
                  testID="verify-otp-button"
                  mode="contained"
                  contentStyle={styles.buttonContent}
                  loading={isSigningIn}
                  disabled={isBusy}
                  onPress={handleVerifyOtp}
                >
                  Verify & Sign In
                </Button>
                <Button
                  testID="resend-otp-button"
                  mode="text"
                  icon="refresh"
                  loading={isSendingOtp}
                  disabled={isBusy}
                  onPress={handleSendOtp}
                >
                  {isSendingOtp ? 'Sending OTP...' : 'Resend OTP'}
                </Button>
              </>
            ) : (
              <Button
                testID="send-otp-button"
                mode="contained"
                contentStyle={styles.buttonContent}
                loading={isSendingOtp}
                disabled={isBusy}
                onPress={handleSendOtp}
              >
                Send OTP
              </Button>
            )}

            <Text variant="bodySmall" style={styles.helperText}>
              You stay signed in on this device until you sign out.
            </Text>
          </Surface>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    gap: spacing.xl,
  },
  brand: { alignItems: 'center', gap: spacing.md },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  brandName: { fontWeight: '700', color: colors.text },
  card: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    borderRadius: radius.lg + 4,
    padding: 20,
    gap: spacing.lg,
    backgroundColor: colors.surface,
  },
  heading: { gap: 6 },
  buttonContent: { height: 48 },
  helperText: { textAlign: 'center', color: colors.textMuted },
});
