import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchBrands, fetchCategories } from '../services/catalogService';
import { BrandRecord, CategoryRecord } from '../types/catalog';

interface UseCatalogOptionsParams {
  storeId?: string | null;
  accessToken?: string | null;
  isRestoring?: boolean;
}

export function useCatalogOptions({
  storeId,
  accessToken,
  isRestoring = false,
}: UseCatalogOptionsParams) {
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [brands, setBrands] = useState<BrandRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reload = useCallback(async () => {
    if (isRestoring) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [categoryList, brandList] = await Promise.all([
        fetchCategories(storeId, accessToken),
        fetchBrands(storeId, accessToken),
      ]);
      if (!mountedRef.current) {
        return;
      }
      setCategories(categoryList);
      setBrands(brandList);
    } catch (err) {
      if (!mountedRef.current) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load categories and brands.',
      );
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [storeId, accessToken, isRestoring]);

  useEffect(() => {
    reload();
  }, [reload]);

  return {
    categories,
    brands,
    loading,
    error,
    reload,
  };
}
