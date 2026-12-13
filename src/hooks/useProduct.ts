import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchProduct } from '../services/productService';
import { ProductDetail } from '../types/product';

export interface UseProductResult {
  product: ProductDetail | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  refetch: () => void;
}

export function useProduct(productId: string): UseProductResult {
  const { tenant, accessToken, isRestoring } = useAuth();
  const storeId = tenant?.storeId;

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const requestSeqRef = useRef(0);

  const refetch = useCallback(() => {
    setReloadNonce(prev => prev + 1);
  }, []);

  useEffect(() => {
    if (isRestoring) {
      return;
    }

    let active = true;
    requestSeqRef.current += 1;
    const currentRequestId = requestSeqRef.current;

    setLoading(true);
    setError(null);
    setNotFound(false);

    fetchProduct(productId, storeId, accessToken)
      .then(result => {
        if (!active || requestSeqRef.current !== currentRequestId) {
          return;
        }
        if (!result) {
          setProduct(null);
          setNotFound(true);
        } else {
          setProduct(result);
          setNotFound(false);
        }
      })
      .catch(err => {
        if (!active || requestSeqRef.current !== currentRequestId) {
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Unable to load product.',
        );
      })
      .finally(() => {
        if (!active || requestSeqRef.current !== currentRequestId) {
          return;
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productId, storeId, accessToken, isRestoring, reloadNonce]);

  return {
    product,
    loading,
    error,
    notFound,
    refetch,
  };
}
