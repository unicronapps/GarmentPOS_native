import { RefObject, useCallback, useRef, useState } from 'react';
import {
  createCustomer,
  findCustomerByExactPhone,
} from '../services/customerService';
import { CustomerRecord } from '../types/billing';
import { haptics } from '../utils/feedback';

/** A full Indian mobile number, with or without the country code. */
function isFullPhone(text: string): boolean {
  return /^(91)?\d{10}$/.test(text.replace(/\D/g, ''));
}

interface BillCustomerOptions {
  storeId: string;
  accessToken?: string | null;
  initialCustomer?: CustomerRecord | null;
  /** True while the bill is being saved. */
  submitLockRef: RefObject<boolean>;
  /** Called when the phone number changes. Keep it stable. */
  onChange: () => void;
}

/** Optional customer on a bill: looked up while typing, saved at checkout. */
export function useBillCustomer({
  storeId,
  accessToken,
  initialCustomer = null,
  submitLockRef,
  onChange,
}: BillCustomerOptions) {
  const phoneRef = useRef(initialCustomer?.phone ?? '');
  const [phone, setPhone] = useState(initialCustomer?.phone ?? '');
  const [name, setName] = useState(initialCustomer?.name ?? '');
  const [customer, setCustomer] = useState<CustomerRecord | null>(
    initialCustomer,
  );
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const onLookup = useCallback(async () => {
    const searched = phoneRef.current.trim();
    if (!searched) {
      return;
    }
    if (searched.replace(/\D/g, '').length < 4) {
      setError('Enter a valid customer phone number.');
      return;
    }
    // The number may be edited, or the bill created, before the answer arrives
    const isOutdated = () =>
      phoneRef.current.trim() !== searched || submitLockRef.current;

    setError(null);
    setIsLookingUp(true);
    try {
      const existing = await findCustomerByExactPhone(
        searched,
        storeId,
        accessToken,
      );
      if (isOutdated()) {
        return;
      }
      if (existing) {
        setCustomer(existing);
        setName(existing.name ?? '');
        haptics.success();
      } else {
        setIsNew(true);
      }
    } catch (err) {
      if (!isOutdated()) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to search customer by phone.',
        );
      }
    } finally {
      if (phoneRef.current.trim() === searched) {
        setIsLookingUp(false);
      }
    }
  }, [storeId, accessToken, submitLockRef]);

  const onChangePhone = useCallback(
    (text: string) => {
      phoneRef.current = text;
      setPhone(text);
      setCustomer(null);
      setIsNew(false);
      setError(null);
      setIsLookingUp(false);
      onChange();
      if (isFullPhone(text)) {
        onLookup();
      }
    },
    [onLookup, onChange],
  );

  const onRemove = useCallback(() => {
    onChangePhone('');
    setName('');
  }, [onChangePhone]);

  /** The customer to bill, created if new. Throws when the number is unusable. */
  const resolveCustomer = async (): Promise<CustomerRecord | null> => {
    const typedPhone = phone.trim();
    if (customer || !typedPhone) {
      return customer;
    }
    let resolved = await findCustomerByExactPhone(
      typedPhone,
      storeId,
      accessToken,
    );
    if (!resolved) {
      if (!isFullPhone(typedPhone)) {
        // Half a number would be saved as a new customer
        const message = 'Enter all 10 digits, or clear the phone number.';
        setError(message);
        throw new Error(message);
      }
      resolved = await createCustomer(
        {
          store_id: storeId,
          phone: typedPhone,
          name: name.trim() || null,
        },
        accessToken,
      );
    }
    setCustomer(resolved);
    setIsNew(false);
    return resolved;
  };

  return {
    customer,
    resolveCustomer,
    /** Spread onto CustomerFields. */
    fields: {
      phone,
      name,
      customer,
      isNew,
      error,
      isLookingUp,
      onChangePhone,
      onChangeName: setName,
      onLookup,
      onRemove,
    },
  };
}
