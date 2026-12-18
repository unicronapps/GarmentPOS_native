import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';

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
    } catch (error) {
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
      await verifyOtpAndSignIn(phoneNumber, otp);
    } catch (error) {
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
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <View style={styles.header}>
              <Text style={styles.badge}>GARMENT POS</Text>
              <Text style={styles.title}>Staff Sign In</Text>
              <Text style={styles.subtitle}>
                {otpSent
                  ? 'Enter the OTP sent to your registered staff phone number.'
                  : 'Enter your registered staff phone number to receive a one-time OTP.'}
              </Text>
            </View>

            {errorMessage ? (
              <View style={styles.errorBox} testID="auth-error-banner">
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {infoMessage ? (
              <View style={styles.infoBox} testID="auth-info-banner">
                <Text style={styles.infoText}>{infoMessage}</Text>
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Phone Number</Text>
                {otpSent ? (
                  <Pressable
                    testID="change-phone-button"
                    onPress={handleChangePhone}
                    disabled={isBusy}
                  >
                    <Text style={styles.linkText}>Change</Text>
                  </Pressable>
                ) : null}
              </View>
              <TextInput
                testID="phone-number-input"
                style={[styles.input, otpSent && styles.inputReadonly]}
                value={phoneNumber}
                onChangeText={text => {
                  setPhoneNumber(text);
                  if (errorMessage) {
                    setErrorMessage(null);
                  }
                }}
                placeholder="Enter 10-digit staff phone number"
                placeholderTextColor="#94A3B8"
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
            </View>

            {otpSent ? (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>OTP Code</Text>
                  <TextInput
                    testID="otp-input"
                    style={styles.input}
                    value={otp}
                    onChangeText={text => {
                      setOtp(text);
                      if (errorMessage) {
                        setErrorMessage(null);
                      }
                    }}
                    placeholder="Enter 4-digit OTP (e.g. 1234)"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    autoCapitalize="none"
                    maxLength={8}
                    editable={!isBusy}
                    returnKeyType="done"
                    onSubmitEditing={handleVerifyOtp}
                  />
                </View>

                <Pressable
                  testID="verify-otp-button"
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.buttonPressed,
                    isBusy && styles.buttonDisabled,
                  ]}
                  onPress={handleVerifyOtp}
                  disabled={isBusy}
                >
                  {isSigningIn ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      Verify &amp; Sign In
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  testID="resend-otp-button"
                  style={({ pressed }) => [
                    styles.secondaryButton,
                    pressed && styles.buttonPressed,
                    isBusy && styles.buttonDisabled,
                  ]}
                  onPress={handleSendOtp}
                  disabled={isBusy}
                >
                  <Text style={styles.secondaryButtonText}>
                    {isSendingOtp ? 'Sending OTP...' : 'Resend OTP'}
                  </Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                testID="send-otp-button"
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.buttonPressed,
                  isBusy && styles.buttonDisabled,
                ]}
                onPress={handleSendOtp}
                disabled={isBusy}
              >
                {isSendingOtp ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryButtonText}>Send OTP</Text>
                )}
              </Pressable>
            )}

            <Text style={styles.helperText}>
              Your JWT session token, staff profile, and store details remain
              stored securely on this device until you sign out.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    gap: 16,
  },
  header: {
    gap: 6,
    marginBottom: 4,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DBEAFE',
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
  },
  infoBox: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  infoText: {
    color: '#1D4ED8',
    fontSize: 13,
    fontWeight: '500',
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  inputReadonly: {
    backgroundColor: '#E2E8F0',
    color: '#475569',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
    textAlign: 'center',
  },
});
