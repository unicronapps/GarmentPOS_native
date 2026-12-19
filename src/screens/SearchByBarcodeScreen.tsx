import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Button, Surface } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BarcodeScannerPanel } from '../components/billing/BarcodeScannerPanel';
import { FormField, useHeaderOffset } from '../components/ui';
import { STATIC_STORE_ID } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { fetchVariantByBarcode } from '../services/productService';
import { colors } from '../theme';
import { layout } from '../theme/layout';
import { notifyScanError, notifyScanSuccess } from '../utils/scanFeedback';

type Props = NativeStackScreenProps<RootStackParamList, 'SearchByBarcode'>;

export function SearchByBarcodeScreen({ navigation }: Props) {
  const headerOffset = useHeaderOffset();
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
        style={layout.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={headerOffset}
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

        <Surface elevation={3} style={styles.bottomCard}>
          <View style={layout.rowTop}>
            <FormField
              testID="barcode-search-input"
              label="Or enter barcode manually"
              icon="barcode"
              style={layout.flex}
              error={errorMessage}
              errorTestID="barcode-search-error"
              value={barcodeInput}
              onChangeText={text => {
                setBarcodeInput(text);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Barcode value"
              autoCapitalize="none"
              returnKeyType="search"
              onSubmitEditing={handleManualSearch}
              editable={!isSearching}
            />
            <Button
              testID="barcode-search-button"
              mode="contained"
              loading={isSearching}
              disabled={isSearching}
              style={styles.searchButton}
              onPress={handleManualSearch}
            >
              Search
            </Button>
          </View>
        </Surface>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surface },
  scannerArea: { flex: 1, backgroundColor: colors.scannerBackground },
  bottomCard: {
    padding: 16,
    backgroundColor: colors.surface,
  },
  searchButton: { marginTop: 8 },
});
