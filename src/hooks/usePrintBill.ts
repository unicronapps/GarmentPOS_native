import { useCallback, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { printBill, PrintBillParams } from '../services/printService';
import { notifySuccess } from '../utils/feedback';
import { showPrintError } from '../utils/printError';

/** Prints a bill on the selected printer, or offers to set one up. */
export function usePrintBill(openPrinters: () => void) {
  const { tenant, store, accessToken } = useAuth();
  const [isPrinting, setIsPrinting] = useState(false);
  const lockRef = useRef(false);

  const print = useCallback(
    async (
      bill: Pick<PrintBillParams, 'sale' | 'customer' | 'variantLabels'>,
    ) => {
      if (lockRef.current) {
        return;
      }
      lockRef.current = true;
      setIsPrinting(true);
      try {
        const printer = await printBill({
          ...bill,
          tenant,
          store,
          accessToken,
        });
        notifySuccess('Bill sent to printer', printer.name);
      } catch (error) {
        showPrintError(error, openPrinters);
      } finally {
        lockRef.current = false;
        setIsPrinting(false);
      }
    },
    [tenant, store, accessToken, openPrinters],
  );

  return { isPrinting, print };
}
