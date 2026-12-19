import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Linking,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { Camera, CameraType, type CodeFormat } from 'react-native-camera-kit';
import {
  ActivityIndicator,
  Button,
  Icon,
  IconButton,
  Text,
} from 'react-native-paper';
import { colors, radius } from '../../theme';
import { haptics } from '../../utils/feedback';

interface BarcodeScannerPanelProps {
  height?: number;
  isActive?: boolean;
  showCloseButton?: boolean;
  testIDPrefix?: string;
  permissionRationale?: string;
  statusMessage?: string | null;
  statusIsError?: boolean;
  onCodeScanned: (barcode: string) => void;
  onClose?: () => void;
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

/** Memoised: redrawing the camera on every tap would slow billing down. */
export const BarcodeScannerPanel = memo(function BarcodeScannerPanelView({
  height,
  isActive = true,
  showCloseButton = true,
  testIDPrefix = 'bill',
  permissionRationale = 'Allow camera access to scan garment barcodes for billing.',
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
          message: permissionRationale,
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
  }, [permissionRationale]);

  useEffect(() => {
    ensureCameraPermission();
  }, [ensureCameraPermission]);

  const closeButton =
    showCloseButton && onClose ? (
      <Button
        testID={`${testIDPrefix}-close-camera-button`}
        mode="outlined"
        textColor="#FFFFFF"
        onPress={onClose}
      >
        Close
      </Button>
    ) : null;

  return (
    <View
      testID={`${testIDPrefix}-camera-scanner-container`}
      style={[
        styles.container,
        height !== undefined ? { height } : styles.containerFlex,
      ]}
    >
      {permissionState === 'checking' ? (
        <View
          style={styles.centerState}
          testID={`${testIDPrefix}-camera-checking`}
        >
          <ActivityIndicator color="#FFFFFF" />
          <Text variant="bodyMedium" style={styles.stateText}>
            Requesting camera permission...
          </Text>
        </View>
      ) : permissionState !== 'granted' ? (
        <View
          style={styles.centerState}
          testID={`${testIDPrefix}-camera-permission-denied`}
        >
          <Icon source="camera-lock-outline" size={36} color="#FFFFFF" />
          <Text variant="titleMedium" style={styles.stateTitle}>
            Camera Permission Required
          </Text>
          <Text variant="bodyMedium" style={styles.stateText}>
            {permissionState === 'blocked'
              ? 'Camera access is blocked in Android settings.'
              : 'Allow camera access to scan garment barcodes.'}
          </Text>
          <View style={styles.permissionActions}>
            <Button
              testID={`${testIDPrefix}-camera-retry-permission`}
              mode="contained"
              onPress={() => {
                if (permissionState === 'blocked') {
                  Linking.openSettings().catch(() => {});
                } else {
                  ensureCameraPermission();
                }
              }}
            >
              {permissionState === 'blocked'
                ? 'Open Settings'
                : 'Grant Permission'}
            </Button>
            {closeButton}
          </View>
        </View>
      ) : cameraError ? (
        <View
          style={styles.centerState}
          testID={`${testIDPrefix}-camera-error`}
        >
          <Icon source="camera-off-outline" size={36} color="#FFFFFF" />
          <Text variant="titleMedium" style={styles.stateTitle}>
            Camera Unavailable
          </Text>
          <Text variant="bodyMedium" style={styles.stateText}>
            {cameraError}
          </Text>
          {closeButton}
        </View>
      ) : !isActive ? (
        <View
          style={styles.centerState}
          testID={`${testIDPrefix}-camera-paused`}
        >
          <ActivityIndicator color="#FFFFFF" />
          <Text variant="bodyMedium" style={styles.stateText}>
            Starting camera...
          </Text>
        </View>
      ) : (
        <>
          <Camera
            testID={`${testIDPrefix}-camera-scanner`}
            style={StyleSheet.absoluteFill}
            cameraType={CameraType.Back}
            scanBarcode
            showFrame
            laserColor="#22C55E"
            frameColor="#FFFFFF"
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

          <View style={styles.topBar} pointerEvents="box-none">
            <IconButton
              testID={`${testIDPrefix}-camera-torch-button`}
              icon={torchOn ? 'flashlight' : 'flashlight-off'}
              accessibilityLabel={torchOn ? 'Turn flash off' : 'Turn flash on'}
              iconColor={torchOn ? colors.text : '#FFFFFF'}
              containerColor={torchOn ? '#FDE68A' : colors.scannerOverlay}
              style={styles.overlayButton}
              onPress={() => {
                haptics.tap();
                setTorchOn(prev => !prev);
              }}
            />

            {showCloseButton && onClose ? (
              <IconButton
                testID={`${testIDPrefix}-close-camera-button`}
                icon="close"
                accessibilityLabel="Close camera"
                iconColor="#FFFFFF"
                containerColor={colors.scannerOverlay}
                style={styles.overlayButton}
                onPress={onClose}
              />
            ) : null}
          </View>

          <View
            testID={`${testIDPrefix}-camera-status`}
            accessibilityLiveRegion="polite"
            style={[
              styles.statusPill,
              statusIsError ? styles.statusPillError : null,
            ]}
          >
            <Icon
              source={statusIsError ? 'alert-circle-outline' : 'barcode-scan'}
              size={16}
              color="#FFFFFF"
            />
            <Text
              variant="labelLarge"
              numberOfLines={1}
              style={styles.statusText}
            >
              {statusMessage || 'Point camera at garment barcode'}
            </Text>
          </View>
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: colors.scannerBackground,
    overflow: 'hidden',
  },
  containerFlex: {
    flex: 1,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 8,
  },
  stateTitle: { color: '#FFFFFF', fontWeight: '700' },
  stateText: { color: '#CBD5E1', textAlign: 'center' },
  permissionActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  topBar: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  overlayButton: { margin: 0 },
  statusPill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    maxWidth: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.scannerOverlay,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  statusPillError: {
    backgroundColor: 'rgba(185, 28, 28, 0.92)',
  },
  statusText: { color: '#FFFFFF', flexShrink: 1 },
});
