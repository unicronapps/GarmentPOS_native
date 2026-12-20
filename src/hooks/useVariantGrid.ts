import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pickColourPhoto } from '../services/photoPickerService';
import { isLocalPhoto, uploadProductImage } from '../services/productImageService';
import { getKnownStoreBarcodes } from '../services/productService';
import { ProductDetail, VariantCellState } from '../types/product';
import { generateStoreBarcode, generateUuid } from '../utils/idAndBarcode';
import {
  DEFAULT_COLOUR_PRESETS,
  DEFAULT_SIZE_PRESETS,
  FALLBACK_COLOUR,
  FALLBACK_SIZE,
  getVariantCellKey,
  parseNonNegativeInt,
} from '../utils/variantGrid';

interface UseVariantGridOptions {
  storeId: string;
  mode?: 'add' | 'edit';
}

function createNewCellState(
  storeId: string,
  knownBarcodes: Set<string>,
  disabled = false,
): VariantCellState {
  const variantId = generateUuid();
  return {
    variantId,
    stockMovementId: generateUuid(),
    barcode: generateStoreBarcode(storeId, variantId, knownBarcodes),
    quantityText: '0',
    disabled,
    mrpOverride: '',
    sellingPriceOverride: '',
    isExisting: false,
  };
}

export function useVariantGrid({
  storeId,
  mode = 'add',
}: UseVariantGridOptions) {
  const imageIdsByColourRef = useRef<Record<string, string>>({});
  // Keyed by the photo's address on this phone
  const photoUploadsRef = useRef(new Map<string, Promise<string>>());
  const knownBarcodesRef = useRef<Set<string>>(new Set());
  const hydratedRef = useRef(mode === 'add');

  const [sizeOptions, setSizeOptions] = useState<string[]>([
    ...DEFAULT_SIZE_PRESETS,
  ]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);

  const [colourOptions, setColourOptions] = useState<string[]>([
    ...DEFAULT_COLOUR_PRESETS,
  ]);
  const [selectedColours, setSelectedColours] = useState<string[]>([]);
  const [photosByColour, setPhotosByColour] = useState<Record<string, string>>(
    {},
  );

  // Keyed by normalized "colour::size"; never pruned on chip removal so quantities survive
  const [cells, setCells] = useState<Record<string, VariantCellState>>({});

  useEffect(() => {
    let mounted = true;
    getKnownStoreBarcodes(storeId).then(existingBarcodes => {
      if (!mounted) {
        return;
      }
      existingBarcodes.forEach(code => knownBarcodesRef.current.add(code));
    });
    return () => {
      mounted = false;
    };
  }, [storeId]);

  const effectiveSizes = useMemo(
    () => (selectedSizes.length > 0 ? selectedSizes : [FALLBACK_SIZE]),
    [selectedSizes],
  );

  const effectiveColours = useMemo(
    () => (selectedColours.length > 0 ? selectedColours : [FALLBACK_COLOUR]),
    [selectedColours],
  );

  // Lazily populate missing active combinations without removing previously edited ones
  useEffect(() => {
    if (mode === 'edit' && !hydratedRef.current) {
      return;
    }

    setCells(prev => {
      let changed = false;
      const next = { ...prev };

      for (const colour of effectiveColours) {
        for (const size of effectiveSizes) {
          const key = getVariantCellKey(colour, size);
          if (!next[key]) {
            next[key] = createNewCellState(storeId, knownBarcodesRef.current);
            changed = true;
          }
        }
      }

      return changed ? next : prev;
    });
  }, [effectiveColours, effectiveSizes, storeId, mode]);

  const hydrateFromProduct = useCallback(
    (detail: ProductDetail) => {
      const nextSizes: string[] = [];
      const seenSizes = new Set<string>();
      const nextColours: string[] = [];
      const seenColours = new Set<string>();

      for (const variant of detail.variants) {
        knownBarcodesRef.current.add(variant.barcode);
        const sizeKey = variant.size.trim().toLowerCase();
        if (!seenSizes.has(sizeKey)) {
          seenSizes.add(sizeKey);
          nextSizes.push(variant.size);
        }
        const colourKey = variant.colour.trim().toLowerCase();
        if (!seenColours.has(colourKey)) {
          seenColours.add(colourKey);
          nextColours.push(variant.colour);
        }
      }

      setSizeOptions(() => {
        const merged = [...DEFAULT_SIZE_PRESETS] as string[];
        const mergedLower = new Set(merged.map(s => s.toLowerCase()));
        for (const size of nextSizes) {
          if (
            size.toLowerCase() !== FALLBACK_SIZE.toLowerCase() &&
            !mergedLower.has(size.toLowerCase())
          ) {
            merged.push(size);
            mergedLower.add(size.toLowerCase());
          }
        }
        return merged;
      });

      setColourOptions(() => {
        const merged = [...DEFAULT_COLOUR_PRESETS] as string[];
        const mergedLower = new Set(merged.map(c => c.toLowerCase()));
        for (const colour of nextColours) {
          if (
            colour.toLowerCase() !== FALLBACK_COLOUR.toLowerCase() &&
            !mergedLower.has(colour.toLowerCase())
          ) {
            merged.push(colour);
            mergedLower.add(colour.toLowerCase());
          }
        }
        return merged;
      });

      setSelectedSizes(
        nextSizes.filter(
          s => s.toLowerCase() !== FALLBACK_SIZE.toLowerCase(),
        ),
      );
      setSelectedColours(
        nextColours.filter(
          c => c.toLowerCase() !== FALLBACK_COLOUR.toLowerCase(),
        ),
      );

      const nextPhotos: Record<string, string> = {};
      const nextImageIds: Record<string, string> = {};
      for (const img of detail.product_images) {
        const key = img.colour.trim().toLowerCase();
        nextPhotos[key] = img.image_uri;
        nextImageIds[key] = img.id;
      }
      imageIdsByColourRef.current = nextImageIds;
      setPhotosByColour(nextPhotos);

      const nextCells: Record<string, VariantCellState> = {};
      for (const variant of detail.variants) {
        const key = getVariantCellKey(variant.colour, variant.size);
        const hasMrpOverride =
          variant.mrp !== detail.product.mrp && variant.mrp !== null;
        const hasSellingOverride =
          variant.selling_price !== detail.product.selling_price;

        nextCells[key] = {
          variantId: variant.id,
          stockMovementId: generateUuid(),
          barcode: variant.barcode,
          quantityText: String(variant.stock_qty),
          disabled: !variant.is_active,
          mrpOverride: hasMrpOverride ? String(variant.mrp) : '',
          sellingPriceOverride: hasSellingOverride
            ? String(variant.selling_price)
            : '',
          isExisting: true,
          existingStockQty: variant.stock_qty,
        };
      }

      // Missing initial combinations (e.g. Olive / XL) start disabled so no unintended new variants are sent
      const activeSizes =
        nextSizes.length > 0 ? nextSizes : [FALLBACK_SIZE];
      const activeColours =
        nextColours.length > 0 ? nextColours : [FALLBACK_COLOUR];
      for (const colour of activeColours) {
        for (const size of activeSizes) {
          const key = getVariantCellKey(colour, size);
          if (!nextCells[key]) {
            nextCells[key] = createNewCellState(
              storeId,
              knownBarcodesRef.current,
              true,
            );
          }
        }
      }

      hydratedRef.current = true;
      setCells(nextCells);
    },
    [storeId],
  );

  const { totalVariants, totalPieces } = useMemo(() => {
    let variantsCount = 0;
    let piecesCount = 0;

    for (const colour of effectiveColours) {
      for (const size of effectiveSizes) {
        const key = getVariantCellKey(colour, size);
        const cell = cells[key];
        if (cell?.disabled) {
          continue;
        }
        variantsCount += 1;
        piecesCount += cell?.isExisting
          ? cell.existingStockQty ?? 0
          : parseNonNegativeInt(cell?.quantityText ?? '0');
      }
    }

    return {
      totalVariants: variantsCount,
      totalPieces: piecesCount,
    };
  }, [effectiveColours, effectiveSizes, cells]);

  const toggleSize = useCallback((value: string) => {
    const normalized = value.trim().toLowerCase();
    setSelectedSizes(prev => {
      const exists = prev.some(
        item => item.trim().toLowerCase() === normalized,
      );
      if (exists) {
        return prev.filter(item => item.trim().toLowerCase() !== normalized);
      }
      return [...prev, value.trim()];
    });
  }, []);

  const toggleColour = useCallback((value: string) => {
    const normalized = value.trim().toLowerCase();
    setSelectedColours(prev => {
      const exists = prev.some(
        item => item.trim().toLowerCase() === normalized,
      );
      if (exists) {
        return prev.filter(item => item.trim().toLowerCase() !== normalized);
      }
      return [...prev, value.trim()];
    });
  }, []);

  const addCustomSize = useCallback((value: string) => {
    setSizeOptions(prev => [...prev, value]);
    setSelectedSizes(prev => [...prev, value]);
  }, []);

  const addCustomColour = useCallback((value: string) => {
    setColourOptions(prev => [...prev, value]);
    setSelectedColours(prev => [...prev, value]);
  }, []);

  const pickPhoto = useCallback(async (colour: string) => {
    const uri = await pickColourPhoto(colour);
    if (!uri) {
      return;
    }
    const key = colour.trim().toLowerCase();
    setPhotosByColour(prev => ({
      ...prev,
      [key]: uri,
    }));
  }, []);

  const removePhoto = useCallback((colour: string) => {
    const key = colour.trim().toLowerCase();
    setPhotosByColour(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  /**
   * Server URL of a photo, uploading it if it is still on this phone. Uploads
   * are remembered so saving again after an error does not repeat them.
   */
  const getUploadedPhotoUrl = useCallback(
    (uri: string, accessToken?: string | null): Promise<string> => {
      if (!isLocalPhoto(uri)) {
        return Promise.resolve(uri);
      }
      const uploads = photoUploadsRef.current;
      const existing = uploads.get(uri);
      if (existing) {
        return existing;
      }
      const upload = uploadProductImage(uri, accessToken);
      uploads.set(uri, upload);
      upload.catch(() => uploads.delete(uri));
      return upload;
    },
    [],
  );

  const changeQuantity = useCallback(
    (colour: string, size: string, qtyText: string) => {
      const key = getVariantCellKey(colour, size);
      setCells(prev => {
        const current =
          prev[key] ?? createNewCellState(storeId, knownBarcodesRef.current);
        if (current.isExisting) {
          return prev;
        }
        return {
          ...prev,
          [key]: {
            ...current,
            quantityText: qtyText,
          },
        };
      });
    },
    [storeId],
  );

  const fillAll = useCallback(
    (qtyText: string) => {
      setCells(prev => {
        const next = { ...prev };
        for (const colour of effectiveColours) {
          for (const size of effectiveSizes) {
            const key = getVariantCellKey(colour, size);
            const current =
              next[key] ?? createNewCellState(storeId, knownBarcodesRef.current);
            if (!current.disabled && !current.isExisting) {
              next[key] = {
                ...current,
                quantityText: qtyText,
              };
            }
          }
        }
        return next;
      });
    },
    [effectiveColours, effectiveSizes, storeId],
  );

  const applyRowFill = useCallback(
    (colour: string, qtyText: string) => {
      setCells(prev => {
        const next = { ...prev };
        for (const size of effectiveSizes) {
          const key = getVariantCellKey(colour, size);
          const current =
            next[key] ?? createNewCellState(storeId, knownBarcodesRef.current);
          if (!current.disabled && !current.isExisting) {
            next[key] = {
              ...current,
              quantityText: qtyText,
            };
          }
        }
        return next;
      });
    },
    [effectiveSizes, storeId],
  );

  const updateCellMore = useCallback(
    (
      colour: string,
      size: string,
      updates: {
        disabled: boolean;
        mrpOverride: string;
        sellingPriceOverride: string;
      },
    ) => {
      const key = getVariantCellKey(colour, size);
      setCells(prev => {
        const current =
          prev[key] ?? createNewCellState(storeId, knownBarcodesRef.current);
        return {
          ...prev,
          [key]: {
            ...current,
            disabled: updates.disabled,
            mrpOverride: updates.mrpOverride,
            sellingPriceOverride: updates.sellingPriceOverride,
          },
        };
      });
    },
    [storeId],
  );

  const setExistingVariantsActiveForDimension = useCallback(
    (dimension: 'size' | 'colour', value: string, active: boolean) => {
      const normalized = value.trim().toLowerCase();
      setCells(prev => {
        let changed = false;
        const next = { ...prev };
        for (const [key, cell] of Object.entries(next)) {
          if (!cell.isExisting) {
            continue;
          }
          const [cellColour, cellSize] = key.split('::');
          const matches =
            dimension === 'colour'
              ? cellColour === normalized
              : cellSize === normalized;
          if (matches && cell.disabled !== !active) {
            next[key] = {
              ...cell,
              disabled: !active,
            };
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    },
    [],
  );

  const getOrCreateImageId = useCallback((colourKey: string) => {
    if (!imageIdsByColourRef.current[colourKey]) {
      imageIdsByColourRef.current[colourKey] = generateUuid();
    }
    return imageIdsByColourRef.current[colourKey];
  }, []);

  const ensureCell = useCallback(
    (colour: string, size: string): VariantCellState => {
      const key = getVariantCellKey(colour, size);
      return (
        cells[key] ?? createNewCellState(storeId, knownBarcodesRef.current)
      );
    },
    [cells, storeId],
  );

  return {
    sizeOptions,
    selectedSizes,
    colourOptions,
    selectedColours,
    photosByColour,
    effectiveSizes,
    effectiveColours,
    cells,
    totalVariants,
    totalPieces,
    toggleSize,
    toggleColour,
    addCustomSize,
    addCustomColour,
    pickPhoto,
    removePhoto,
    getUploadedPhotoUrl,
    changeQuantity,
    fillAll,
    applyRowFill,
    updateCellMore,
    setExistingVariantsActiveForDimension,
    hydrateFromProduct,
    getOrCreateImageId,
    ensureCell,
  };
}
