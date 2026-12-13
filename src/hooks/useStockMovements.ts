import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchStockMovements } from '../services/productService';
import { StockMovementItem } from '../types/product';

interface UseStockMovementsParams {
  productId: string;
  variantId?: string;
}

export interface UseStockMovementsResult {
  movements: StockMovementItem[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useStockMovements({
  productId,
  variantId,
}: UseStockMovementsParams): UseStockMovementsResult {
  const { tenant, accessToken, isRestoring } = useAuth();
  const storeId = tenant?.storeId;

  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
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

    fetchStockMovements({
      storeId,
      productId: variantId ? undefined : productId,
      variantId,
      accessToken,
    })
      .then(items => {
        if (!active || requestSeqRef.current !== currentRequestId) {
          return;
        }
        setMovements(items);
      })
      .catch(err => {
        if (!active || requestSeqRef.current !== currentRequestId) {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load stock movements.',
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
  }, [storeId, productId, variantId, accessToken, isRestoring, reloadNonce]);

  return {
    movements,
    loading,
    error,
    refetch,
  };
}
