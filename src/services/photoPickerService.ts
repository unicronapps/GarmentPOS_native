/**
 * Stub photo picker for per-colour product images.
 * Swap this implementation with react-native-image-picker when native media permissions are added.
 */
export async function pickColourPhoto(colour: string): Promise<string | null> {
  const slug = colour
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const safeSlug = slug || 'default';
  return `mock://garment-photos/${safeSlug}-${Date.now().toString(36)}.jpg`;
}
