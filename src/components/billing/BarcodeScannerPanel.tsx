import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Camera, CameraType, type CodeFormat } from 'react-native-camera-kit';

interface BarcodeScannerPanelProps {
  height: number;
  statusMessage?: string | null;
  statusIsError?: boolean;
  onCodeScanned: (barcode: string) => void;
  onClose: () => void;
}

type PermissionState = 'checking' | 'granted' | 'denied' | 'blocked';

const ALLOWED_BARCODE_TYPES: CodeFormat[] = [
  'code-128',
  'code-39',
  'ean-13',
  'ean-8',
  'upc-a',
  'upc-e',
  'qr',
];

export function BarcodeScannerPanel({
  height,
  statusMessage,
  statusIsError = false,
  onCodeScanned,
  onClose,
}: BarcodeScannerPanelProps) {
  const [permissionState, setPermissionState] = useState<PermissionState>(
    Platform.OS === 'android' ? 'checking' : 'granted',
  );
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const ensureCameraPermission = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setPermissionState('granted');
      return;
    }

    setPermissionState('checking');
    try {
      const alreadyGranted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      if (!mountedRef.current) {
        return;
      }
      if (alreadyGranted) {
        setPermissionState('granted');
        return;
      }

      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
        {
          title: 'Camera Permission',
          message:
            'Allow camera access to scan garment barcodes for billing.',
          buttonPositive: 'Allow',
          buttonNegative: 'Cancel',
        },
      );
      if (!mountedRef.current) {
        return;
      }
      if (result === PermissionsAndroid.RESULTS.GRANTED) {
        setPermissionState('granted');
      } else if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
        setPermissionState('blocked');
      } else {
        setPermissionState('denied');
      }
    } catch {
      if (mountedRef.current) {
        setPermissionState('denied');
      }
    }
  }, []);

  useEffect(() => {
    ensureCameraPermission();
  }, [ensureCameraPermission]);

  return (
    <View
      testID="bill-camera-scanner-container"
      style={[styles.container, { height }]}
    >
      {permissionState === 'checking' ? (
        <View style={styles.centerState} testID="bill-camera-checking">
          <ActivityIndicator color="#FFFFFF" size="small" />
          <Text style={styles.stateText}>Requesting camera permission...</Text>
        </View>
      ) : permissionState !== 'granted' ? (
        <View style={styles.centerState} testID="bill-camera-permission-denied">
          <Text style={styles.stateTitle}>Camera Permission Required</Text>
          <Text style={styles.stateText}>
            {permissionState === 'blocked'
              ? 'Camera access is blocked in Android settings.'
              : 'Allow camera access to scan garment barcodes.'}
          </Text>
          <View style={styles.permissionActions}>
            <Pressable
              testID="bill-camera-retry-permission"
              style={styles.actionPill}
              onPress={() => {
                if (permissionState === 'blocked') {
                  Linking.openSettings().catch(() => {});
                } else {
                  ensureCameraPermission();
                }
              }}
            >
              <Text style={styles.actionPillText}>
                {permissionState === 'blocked'
                  ? 'Open Settings'
                  : 'Grant Permission'}
              </Text>
            </Pressable>
            <Pressable
              testID="bill-close-camera-button"
              style={[styles.actionPill, styles.closePill]}
              onPress={onClose}
            >
              <Text style={styles.actionPillText}>Close</Text>
            </Pressable>
          </View>
        </View>
      ) : cameraError ? (
        <View style={styles.centerState} testID="bill-camera-error">
          <Text style={styles.stateTitle}>Camera Unavailable</Text>
          <Text style={styles.stateText}>{cameraError}</Text>
          <Pressable
            testID="bill-close-camera-button"
            style={[styles.actionPill, styles.closePill]}
            onPress={onClose}
          >
            <Text style={styles.actionPillText}>Close</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <Camera
            testID="bill-camera-scanner"
            style={StyleSheet.absoluteFill}
            cameraType={CameraType.Back}
            scanBarcode
            showFrame
            laserColor="#22C55E"
            frameColor="#38BDF8"
            torchMode={torchOn ? 'on' : 'off'}
            scanThrottleDelay={1500}
            allowedBarcodeTypes={ALLOWED_BARCODE_TYPES}
            onReadCode={event => {
              const value = event?.nativeEvent?.codeStringValue?.trim();
              if (value) {
                onCodeScanned(value);
              }
            }}
            onError={event => {
              setCameraError(
                event?.nativeEvent?.errorMessage ||
                  'Unable to initialize device camera.',
              );
            }}
          />

          <View style={styles.topBar}>
            <Pressable
              testID="bill-camera-torch-button"
              style={styles.overlayButton}
              onPress={() => setTorchOn(prev => !prev)}
            >
              <Text style={styles.overlayButtonText}>
                {torchOn ? 'Flash: ON' : 'Flash: OFF'}
              </Text>
            </Pressable>

            <Pressable
              testID="bill-close-camera-button"
              style={[styles.overlayButton, styles.closeButton]}
              onPress={onClose}
            >
              <Text style={styles.overlayButtonText}>✕ Close</Text>
            </Pressable>
          </View>

          <View
            testID="bill-camera-status"
            style={[
              styles.statusPill,
              statusIsError ? styles.statusPillError : null,
            ]}
          >
            <Text numberOfLines={1} style={styles.statusText}>
              {statusMessage || 'Point camera at garment barcode'}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#0F172A',
    overflow: 'hidden',
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  stateTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  stateText: {
    color: '#CBD5E1',
    fontSize: 13,
    textAlign: 'center',
  },
  permissionActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  actionPill: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  closePill: {
    backgroundColor: '#334155',
  },
  actionPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  topBar: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  overlayButton: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  closeButton: {
    backgroundColor: 'rgba(185, 28, 28, 0.85)',
    borderColor: 'rgba(254, 202, 202, 0.45)',
  },
  overlayButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  statusPill: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    maxWidth: '90%',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  statusPillError: {
    backgroundColor: 'rgba(185, 28, 28, 0.88)',
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
