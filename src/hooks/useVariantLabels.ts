import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadVariantLabels } from '../services/salesService';
import { VariantLabelInfo } from '../utils/whatsappBill';

/** Product names by variant id, looked up only for ids missing from `known`. */
export function useVariantLabels(
  variantIds: string[],
  known?: Record<string, VariantLabelInfo>,
): Record<string, VariantLabelInfo> {
  const { tenant, accessToken } = useAuth();
  const [loaded, setLoaded] = useState<Record<string, VariantLabelInfo>>({});
  const isMissing = variantIds.some(id => !known?.[id]);

  useEffect(() => {
    if (!isMissing) {
      return;
    }
    let active = true;
    loadVariantLabels(tenant?.storeId, accessToken)
      .then(labels => {
        if (active) {
          setLoaded(labels);
        }
      })
      // Names are a nicety: the screen still works with the fallback text
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isMissing, tenant?.storeId, accessToken]);

  return { ...loaded, ...known };
}
