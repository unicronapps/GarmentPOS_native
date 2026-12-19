import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BarcodeScannerPanel } from '../components/billing/BarcodeScannerPanel';
import { STATIC_STORE_ID } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { fetchVariantByBarcode } from '../services/productService';
import { notifyScanError, notifyScanSuccess } from '../utils/scanFeedback';

type Props = NativeStackScreenProps<RootStackParamList, 'SearchByBarcode'>;

export function SearchByBarcodeScreen({ navigation }: Props) {
  const { tenant, store, accessToken } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;

  const [barcodeInput, setBarcodeInput] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scannerStatus, setScannerStatus] = useState<{
    message: string;
    isError: boolean;
  } | null>(null);
  const [isScreenFocused, setIsScreenFocused] = useState(true);

  const lookupLockRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number } | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const unsubFocus = navigation.addListener('focus', () => {
      setIsScreenFocused(true);
      lastScanRef.current = null;
    });
    const unsubBlur = navigation.addListener('blur', () => {
      setIsScreenFocused(false);
    });
    return () => {
      unsubFocus();
      unsubBlur();
    };
  }, [navigation]);

  const lookupAndOpenProduct = useCallback(
    async (rawBarcode: string, fromCamera: boolean) => {
      const trimmed = rawBarcode.trim();
      if (!trimmed) {
        if (!fromCamera) {
          setErrorMessage('Enter or scan a barcode first.');
        }
        return;
      }

      if (lookupLockRef.current) {
        return;
      }

      if (fromCamera) {
        const now = Date.now();
        if (
          lastScanRef.current &&
          lastScanRef.current.code === trimmed &&
          now - lastScanRef.current.at < 2000
        ) {
          return;
        }
        lastScanRef.current = { code: trimmed, at: now };
      }

      lookupLockRef.current = true;
      setIsSearching(true);
      setErrorMessage(null);
      setScannerStatus({
        message: `Searching ${trimmed}...`,
        isError: false,
      });

      try {
        const variant = await fetchVariantByBarcode(
          trimmed,
          storeId,
          accessToken,
        );
        if (!mountedRef.current) {
          return;
        }

        if (!variant || !variant.product_id) {
          const msg = `No product found for barcode "${trimmed}".`;
          notifyScanError(msg, 'Barcode Not Found');
          setErrorMessage(msg);
          setScannerStatus({ message: msg, isError: true });
          return;
        }

        notifyScanSuccess({
          productName: variant.product_name,
          colour: variant.colour,
          size: variant.size,
          actionLabel: 'found',
        });
        setBarcodeInput('');
        setScannerStatus({
          message: `Opening ${variant.product_name}...`,
          isError: false,
        });
        navigation.navigate('BarcodeVariantDetails', {
          productId: variant.product_id,
          variantId: variant.id,
          initialVariant: variant,
        });
      } catch (err) {
        if (!mountedRef.current) {
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to look up barcode right now.';
        notifyScanError(msg, 'Search Failed');
        setErrorMessage(msg);
        setScannerStatus({ message: msg, isError: true });
      } finally {
        lookupLockRef.current = false;
        if (mountedRef.current) {
          setIsSearching(false);
        }
      }
    },
    [storeId, accessToken, navigation],
  );

  const handleManualSearch = () => {
    lookupAndOpenProduct(barcodeInput, false);
  };

  const handleCameraScanned = useCallback(
    (code: string) => {
      lookupAndOpenProduct(code, true);
    },
    [lookupAndOpenProduct],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 80}
      >
        <View style={styles.scannerArea}>
          <BarcodeScannerPanel
            testIDPrefix="search"
            showCloseButton={false}
            isActive={isScreenFocused}
            permissionRationale="Allow camera access to scan garment barcodes and view product details."
            statusMessage={
              scannerStatus?.message ??
              'Point camera at barcode to view product details'
            }
            statusIsError={scannerStatus?.isError}
            onCodeScanned={handleCameraScanned}
          />
        </View>

        <View style={styles.bottomCard}>
          <Text style={styles.label}>Or Enter Barcode Manually</Text>
          <View style={styles.inputRow}>
            <TextInput
              testID="barcode-search-input"
              style={[
                styles.input,
                styles.flex,
                errorMessage ? styles.inputError : null,
              ]}
              value={barcodeInput}
              onChangeText={text => {
                setBarcodeInput(text);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Enter barcode value"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={handleManualSearch}
              editable={!isSearching}
            />
            <Pressable
              testID="barcode-search-button"
              disabled={isSearching}
              style={({ pressed }) => [
                styles.searchButton,
                pressed && styles.pressed,
                isSearching && styles.disabled,
              ]}
              onPress={handleManualSearch}
            >
              {isSearching ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.searchButtonText}>Search</Text>
              )}
            </Pressable>
          </View>

          {errorMessage ? (
            <Text testID="barcode-search-error" style={styles.errorText}>
              {errorMessage}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  flex: {
    flex: 1,
  },
  scannerArea: {
    flex: 1,
  },
  bottomCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  searchButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '500',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.6,
  },
});
