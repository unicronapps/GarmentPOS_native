function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const cryptoApi = (
    globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => void } }
  ).crypto;

  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
    return bytes;
  }

  for (let i = 0; i < length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

export function generateUuid(): string {
  const bytes = getRandomBytes(16);
  // RFC 4122 version 4 UUID bits
  // eslint-disable-next-line no-bitwise
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  // eslint-disable-next-line no-bitwise
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(
    12,
    16,
  )}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    // eslint-disable-next-line no-bitwise
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // eslint-disable-next-line no-bitwise
  return hash >>> 0;
}

/**
 * Generates a 12-digit numeric barcode (Code 128B/128C compatible and compact
 * enough to print cleanly on 50 x 25 mm garment hang tags).
 */
export function generateStoreBarcode(
  storeId: string,
  variantId: string,
  existingBarcodes: Set<string>,
): string {
  const storePrefix = String((fnv1a32(storeId) % 90) + 10); // 2 digits: 10..99
  const hashA = fnv1a32(`${storeId}:${variantId}`);
  const hashB = fnv1a32(`${variantId}:${storeId}:b`);
  // 9-digit body stays well below Number.MAX_SAFE_INTEGER
  const baseBodyNum = ((hashA % 100000) * 10000 + (hashB % 10000)) % 1000000000;

  for (let attempt = 0; attempt < 10000; attempt += 1) {
    const body = String((baseBodyNum + attempt) % 1000000000).padStart(9, '0');
    const candidate = `2${storePrefix}${body}`;
    if (!existingBarcodes.has(candidate)) {
      existingBarcodes.add(candidate);
      return candidate;
    }
  }

  throw new Error('Unable to allocate a unique store barcode.');
}

export function isCompactCode128Barcode(barcode: string): boolean {
  // Code 128 supports printable ASCII 32..126; 50x25mm labels comfortably fit <= 16 chars
  return /^[A-Za-z0-9-]{6,16}$/.test(barcode);
}
