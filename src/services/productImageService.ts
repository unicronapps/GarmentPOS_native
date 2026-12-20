import { API_BASE_URL } from '../config/api';
import { buildApiHeaders, extractApiErrorMessage } from './apiHelpers';

/** True for a photo that is still only on this phone. */
export function isLocalPhoto(uri: string): boolean {
  return /^(file|content):\/\//.test(uri);
}

/** Uploads one photo and returns the URL to send when saving the product. */
export async function uploadProductImage(
  localUri: string,
  accessToken?: string | null,
): Promise<string> {
  const form = new FormData();
  // React Native reads the file from this shape; it is not a web Blob
  form.append('image', {
    uri: localUri,
    name: 'photo.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);

  let response: Response;
  try {
    // Content-Type is left out so fetch can add the multipart boundary
    response = await fetch(`${API_BASE_URL}/products/images`, {
      method: 'POST',
      headers: buildApiHeaders(accessToken, false),
      body: form,
    });
  } catch {
    throw new Error(
      'Photo could not be uploaded. Check the internet connection and try again.',
    );
  }

  if (!response.ok) {
    throw new Error(
      `Photo could not be uploaded: ${await extractApiErrorMessage(response)}`,
    );
  }

  const { url } = (await response.json()) as { url?: string };
  if (!url) {
    throw new Error('Photo could not be uploaded: the server sent no URL.');
  }
  return url;
}
