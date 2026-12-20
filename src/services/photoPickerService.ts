import { Alert, PermissionsAndroid, Platform } from 'react-native';
import {
  ImagePickerResponse,
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import { notifyError } from '../utils/feedback';

type PhotoSource = 'camera' | 'gallery';

// The server crops to a 1200px square, so a 4:3 photo needs a 1600px long side
const PHOTO_OPTIONS = {
  mediaType: 'photo',
  maxWidth: 1600,
  maxHeight: 1600,
  quality: 0.9,
} as const;

function choosePhotoSource(colour: string): Promise<PhotoSource | null> {
  return new Promise(resolve => {
    Alert.alert(
      `${colour} photo`,
      'Where should the photo come from?',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Gallery', onPress: () => resolve('gallery') },
        { text: 'Take Photo', onPress: () => resolve('camera') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}

/** Android refuses to open the camera app until this is granted. */
async function hasCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.CAMERA,
    {
      title: 'Camera Permission',
      message: 'Allow the camera to take product photos.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    },
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

function describePickerError(response: ImagePickerResponse): string {
  switch (response.errorCode) {
    case 'camera_unavailable':
      return 'The camera is not available on this device.';
    case 'permission':
      return 'Allow photo and camera access in the phone settings.';
    default:
      return response.errorMessage || 'The photo could not be opened.';
  }
}

/**
 * Lets the user take or choose a photo. Returns its address on this phone, or
 * null when nothing was picked. Nothing is uploaded here.
 */
export async function pickColourPhoto(colour: string): Promise<string | null> {
  const source = await choosePhotoSource(colour);
  if (!source) {
    return null;
  }

  try {
    if (source === 'camera' && !(await hasCameraPermission())) {
      notifyError(
        'Camera not allowed',
        'Allow camera access in the phone settings, or choose from the gallery.',
      );
      return null;
    }

    const response =
      source === 'camera'
        ? await launchCamera(PHOTO_OPTIONS)
        : await launchImageLibrary({ ...PHOTO_OPTIONS, selectionLimit: 1 });

    if (response.didCancel) {
      return null;
    }
    if (response.errorCode) {
      notifyError('Photo not added', describePickerError(response));
      return null;
    }
    return response.assets?.[0]?.uri ?? null;
  } catch (error) {
    notifyError(
      'Photo not added',
      error instanceof Error ? error.message : 'The photo could not be opened.',
    );
    return null;
  }
}
