import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Keyboard,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ActivityIndicator,
  Divider,
  Icon,
  IconButton,
  Text,
} from 'react-native-paper';
import { BarcodeScannerPanel } from '../components/billing/BarcodeScannerPanel';
import { CartRow } from '../components/billing/CartRow';
import { CustomerFields } from '../components/billing/CustomerFields';
import {
  PaymentDetails,
  PaymentMethodPicker,
} from '../components/billing/PaymentDetails';
import {
  CatalogStatus,
  CatalogVariant,
  ProductSearchResults,
  searchCatalog,
} from '../components/billing/ProductSearchResults';
import {
  IconBubble,
  KeyboardScreen,
  Notice,
  Section,
  SellButton,
} from '../components/ui';
import { STATIC_STAFF_ID, STATIC_STORE_ID } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useKeyboardVisible } from '../hooks/useKeyboardVisible';
import { RootStackParamList } from '../navigation/types';
import {
  createCustomer,
  findCustomerByExactPhone,
} from '../services/customerService';
import { createSale, loadStoreBarcodeIndex } from '../services/salesService';
import { fetchVariantByBarcode } from '../services/productService';
import { BillCartItem, CustomerRecord, PaymentMethod } from '../types/billing';
import { colors, fontFamily, radius, spacing } from '../theme';
import { layout } from '../theme/layout';
import { haptics, notifyError } from '../utils/feedback';
import { formatMoney } from '../utils/format';
import { sanitizeIntegerInput } from '../utils/variantGrid';
import {
  notifyScanError,
  notifyScanSuccess,
  playSaleFeedback,
  playScanFeedback,
} from '../utils/scanFeedback';
import { VariantLabelInfo } from '../utils/whatsappBill';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateBill'>;

/** Typed letters before product names are searched; one matches too much. */
const MIN_SEARCH_LENGTH = 2;

/** Longer than the screen animation, in case its end is never reported. */
const CAMERA_START_DELAY_MS = 600;

/** A full Indian mobile number, with or without the country code. */
function isFullPhone(text: string): boolean {
  return /^(91)?\d{10}$/.test(text.replace(/\D/g, ''));
}

/** Parses an amount field; null when it is empty or not a valid amount. */
function parseAmount(text: string): number | null {
  const parsed = Number(text.trim());
  return text.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function CreateBillScreen({ navigation, route }: Props) {
  const { tenant, staff, store, accessToken, isRestoring } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;
  const staffId = staff?.id ?? STATIC_STAFF_ID;
  const initialCustomer = route.params?.initialCustomer ?? null;
  const initialPointsToRedeem = route.params?.initialPointsToRedeem;
  const exchangeFromBillNo = route.params?.exchangeFromBillNo;

  const barcodeIndexRef = useRef<Map<string, CatalogVariant>>(new Map());
  const allowLeaveRef = useRef(false);
  const submitLockRef = useRef(false);
  const scanInFlightRef = useRef(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const phoneRef = useRef(initialCustomer?.phone ?? '');
  const isScannerHiddenRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number } | null>(null);

  const { height: windowHeight } = useWindowDimensions();
  const scannerHeight = Math.max(150, Math.round(windowHeight * 0.22));

  const keyboardVisible = useKeyboardVisible();
  const [isScannerOpen, setIsScannerOpen] = useState(true);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [catalog, setCatalog] = useState<CatalogVariant[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<CatalogStatus>('loading');
  const [scannerStatus, setScannerStatus] = useState<{
    message: string;
    isError: boolean;
  } | null>(null);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeError, setBarcodeError] = useState<string | null>(null);
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);

  const [cartItems, setCartItems] = useState<BillCartItem[]>([]);

  const [customerPhone, setCustomerPhone] = useState(
    initialCustomer?.phone ?? '',
  );
  const [customerNameInput, setCustomerNameInput] = useState(
    initialCustomer?.name ?? '',
  );
  const [customerStatus, setCustomerStatus] = useState<
    'idle' | 'found' | 'new'
  >(initialCustomer ? 'found' : 'idle');
  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerRecord | null>(initialCustomer);
  const [customerError, setCustomerError] = useState<string | null>(null);
  const [isLookingUpCustomer, setIsLookingUpCustomer] = useState(false);

  const [discountText, setDiscountText] = useState('');
  const [pointsText, setPointsText] = useState(
    initialPointsToRedeem && initialPointsToRedeem > 0
      ? String(initialPointsToRedeem)
      : '',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentReference, setPaymentReference] = useState('');
  // Kept with the total it was given for, so a changed bill never shows old change
  const [cash, setCash] = useState({ text: '', total: 0 });

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The confirm button is pinned, so the inline error may be scrolled away
  const failCheckout = (message: string) => {
    setSubmitError(message);
    notifyError('Bill not created', message);
  };

  // Starting the camera while the screen slides in makes the tap feel stuck
  useEffect(() => {
    const start = () => setIsCameraReady(true);
    const unsubscribe = navigation.addListener('transitionEnd', start);
    const timer = setTimeout(start, CAMERA_START_DELAY_MS);
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [navigation]);

  const refreshBarcodeIndex = useCallback(
    async (fresh: boolean) => {
      const index = await loadStoreBarcodeIndex(storeId, accessToken, fresh);
      barcodeIndexRef.current = index;
      setCatalog([...index.values()]);
      setCatalogStatus('ready');
      return index;
    },
    [storeId, accessToken],
  );

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    // Adding by barcode still works without the list, one lookup at a time
    refreshBarcodeIndex(false).catch(() => setCatalogStatus('error'));
  }, [refreshBarcodeIndex, isRestoring]);

  const handleRefreshCatalog = async () => {
    setCatalogStatus('loading');
    try {
      await refreshBarcodeIndex(true);
    } catch (error) {
      setCatalogStatus('error');
      notifyError(
        'Refresh failed',
        error instanceof Error ? error.message : undefined,
      );
    }
  };

  // A started bill only lives on this screen, so leaving would lose it
  const hasItems = cartItems.length > 0;
  useEffect(() => {
    return navigation.addListener('beforeRemove', event => {
      if (!hasItems || allowLeaveRef.current) {
        return;
      }
      event.preventDefault();
      // The bill may already be saved, so wait for the answer
      if (submitLockRef.current) {
        return;
      }
      Alert.alert(
        'Discard this bill?',
        'The items you added will be removed.',
        [
          { text: 'Keep billing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              allowLeaveRef.current = true;
              navigation.dispatch(event.data.action);
            },
          },
        ],
      );
    });
  }, [navigation, hasItems]);

  /** Adds one piece and moves it to the top, where the cashier is looking. */
  const addVariantToCart = useCallback((variant: CatalogVariant) => {
    if (submitLockRef.current) {
      return;
    }
    setCartItems(prev => {
      const existing = prev.find(item => item.variantId === variant.variantId);
      return [
        existing
          ? { ...existing, qty: existing.qty + 1 }
          : { ...variant, qty: 1 },
        ...prev.filter(item => item.variantId !== variant.variantId),
      ];
    });
    setBarcodeError(null);
    setSubmitError(null);
  }, []);

  const addBarcodeToCart = useCallback(
    async (rawBarcode: string, fromCamera: boolean) => {
      const trimmed = rawBarcode.trim();
      if (!trimmed) {
        if (!fromCamera) {
          setBarcodeError('Enter or scan a barcode first.');
        }
        return;
      }

      if (fromCamera) {
        if (scanInFlightRef.current) {
          return;
        }
        const now = Date.now();
        if (
          lastScanRef.current &&
          lastScanRef.current.code === trimmed &&
          now - lastScanRef.current.at < 2000
        ) {
          return;
        }
        lastScanRef.current = { code: trimmed, at: now };
        scanInFlightRef.current = true;
      } else {
        setBarcodeError(null);
        setIsLookingUpBarcode(true);
      }

      try {
        let match = barcodeIndexRef.current.get(trimmed);
        if (!match) {
          const apiVariant = await fetchVariantByBarcode(
            trimmed,
            storeId,
            accessToken,
          ).catch(() => null);
          if (
            apiVariant &&
            !Array.isArray(apiVariant) &&
            apiVariant.id &&
            apiVariant.is_active !== false
          ) {
            match = {
              variantId: apiVariant.id,
              productId: apiVariant.product_id ?? '',
              productName: apiVariant.product_name,
              size: apiVariant.size,
              colour: apiVariant.colour,
              barcode: apiVariant.barcode,
              unitPrice: Number(apiVariant.selling_price ?? 0),
              gstRate: Number(apiVariant.gst_rate ?? 0),
              stockQty: Number(apiVariant.stock_qty ?? 0),
            };
            barcodeIndexRef.current.set(trimmed, match);
          } else {
            const freshIndex = await refreshBarcodeIndex(true);
            match = freshIndex.get(trimmed);
          }
        }

        if (!match) {
          const msg = `No active variant found for barcode "${trimmed}".`;
          notifyScanError(msg, 'Barcode Not Found');
          if (fromCamera) {
            setScannerStatus({ message: msg, isError: true });
          } else {
            setBarcodeError(msg);
          }
          return;
        }

        const foundVariant = match;
        addVariantToCart(foundVariant);

        notifyScanSuccess({
          productName: foundVariant.productName,
          colour: foundVariant.colour,
          size: foundVariant.size,
        });

        if (fromCamera) {
          setScannerStatus({
            message: `Added ${foundVariant.productName} (${foundVariant.colour}/${foundVariant.size})`,
            isError: false,
          });
        } else {
          setBarcodeInput('');
        }
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Unable to look up barcode right now.';
        notifyScanError(msg, 'Scan Error');
        if (fromCamera) {
          setScannerStatus({ message: msg, isError: true });
        } else {
          setBarcodeError(msg);
        }
      } finally {
        if (fromCamera) {
          scanInFlightRef.current = false;
        } else {
          setIsLookingUpBarcode(false);
        }
      }
    },
    [addVariantToCart, refreshBarcodeIndex, storeId, accessToken],
  );

  const searchText = barcodeInput.trim();
  const isSearching = searchText.length >= MIN_SEARCH_LENGTH;
  const searchResults = useMemo(
    () => (isSearching ? searchCatalog(catalog, searchText) : []),
    [catalog, isSearching, searchText],
  );

  const handleSelectResult = (variant: CatalogVariant) => {
    playScanFeedback(false);
    addVariantToCart(variant);
    setBarcodeInput('');
  };

  const handleAddBarcode = () => {
    // Letters usually mean a product name. Digits always go to the barcode
    // lookup, so part of a barcode can never add the wrong garment.
    const isName =
      /[^\d\s-]/.test(searchText) && !barcodeIndexRef.current.has(searchText);
    if (isName && searchResults.length === 1) {
      handleSelectResult(searchResults[0]);
      return;
    }
    if (isName && searchResults.length > 1) {
      setBarcodeError('Tap the item you want from the list.');
      return;
    }
    addBarcodeToCart(barcodeInput, false);
  };

  const handleCameraCodeScanned = useCallback(
    (code: string) => {
      if (submitLockRef.current || isScannerHiddenRef.current) {
        return;
      }
      addBarcodeToCart(code, true);
    },
    [addBarcodeToCart],
  );

  const handleCloseScanner = useCallback(() => {
    setIsScannerOpen(false);
    setScannerStatus(null);
  }, []);

  const handleAdjustQty = useCallback((variantId: string, delta: number) => {
    if (submitLockRef.current) {
      return;
    }
    setSubmitError(null);
    setCartItems(prev =>
      prev
        .map(item =>
          item.variantId === variantId
            ? { ...item, qty: item.qty + delta }
            : item,
        )
        .filter(item => item.qty > 0),
    );
  }, []);

  const handleRemoveItem = useCallback((variantId: string) => {
    if (submitLockRef.current) {
      return;
    }
    setSubmitError(null);
    setCartItems(prev => prev.filter(item => item.variantId !== variantId));
  }, []);

  const handleLookupCustomer = useCallback(async () => {
    const phone = phoneRef.current.trim();
    if (!phone) {
      return;
    }
    if (phone.replace(/\D/g, '').length < 4) {
      setCustomerError('Enter a valid customer phone number.');
      return;
    }
    // The number may be edited, or the bill created, before the answer arrives
    const isOutdated = () =>
      phoneRef.current.trim() !== phone || submitLockRef.current;

    setCustomerError(null);
    setIsLookingUpCustomer(true);
    try {
      const existing = await findCustomerByExactPhone(
        phone,
        storeId,
        accessToken,
      );
      if (isOutdated()) {
        return;
      }
      if (existing) {
        setSelectedCustomer(existing);
        setCustomerStatus('found');
        setCustomerNameInput(existing.name ?? '');
        haptics.success();
      } else {
        setCustomerStatus('new');
      }
    } catch (error) {
      if (!isOutdated()) {
        setCustomerError(
          error instanceof Error
            ? error.message
            : 'Unable to search customer by phone.',
        );
      }
    } finally {
      if (phoneRef.current.trim() === phone) {
        setIsLookingUpCustomer(false);
      }
    }
  }, [storeId, accessToken]);

  const handleChangePhone = useCallback(
    (text: string) => {
      phoneRef.current = text;
      setCustomerPhone(text);
      setSelectedCustomer(null);
      setCustomerStatus('idle');
      setPointsText('');
      setCustomerError(null);
      setSubmitError(null);
      setIsLookingUpCustomer(false);
      if (isFullPhone(text)) {
        handleLookupCustomer();
      }
    },
    [handleLookupCustomer],
  );

  const handleRemoveCustomer = useCallback(() => {
    handleChangePhone('');
    setCustomerNameInput('');
  }, [handleChangePhone]);

  const handleChangePoints = useCallback((text: string) => {
    setPointsText(sanitizeIntegerInput(text));
    setSubmitError(null);
  }, []);

  const handleChangeDiscount = useCallback((text: string) => {
    setDiscountText(text);
    setSubmitError(null);
  }, []);

  // The QR sits at the end of the page, so bring it into view
  const handleChangeMethod = useCallback((method: PaymentMethod) => {
    setPaymentMethod(method);
    setSubmitError(null);
  }, []);
  useEffect(() => {
    if (paymentMethod !== 'upi') {
      return;
    }
    const timer = setTimeout(
      () => scrollRef.current?.scrollToEnd({ animated: true }),
      80,
    );
    return () => clearTimeout(timer);
  }, [paymentMethod]);

  const subtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cartItems],
  );

  const discountNum = parseAmount(discountText) ?? 0;

  const pointsNum = useMemo(() => {
    const cleaned = sanitizeIntegerInput(pointsText);
    return cleaned ? Number.parseInt(cleaned, 10) : 0;
  }, [pointsText]);

  const totalPayable = Math.max(0, subtotal - discountNum - pointsNum);
  const cashReceivedText = cash.total === totalPayable ? cash.text : '';
  const cashReceived = parseAmount(cashReceivedText);
  const isCashShort =
    paymentMethod === 'cash' &&
    cashReceived !== null &&
    cashReceived < totalPayable;
  const handleChangeCash = useCallback(
    (text: string) => setCash({ text, total: totalPayable }),
    [totalPayable],
  );

  const handleCheckout = async () => {
    if (submitLockRef.current) {
      return;
    }

    setSubmitError(null);

    if (cartItems.length === 0) {
      failCheckout('Add at least one item by barcode before creating a sale.');
      return;
    }

    if (discountText.trim()) {
      const parsedDiscount = Number(discountText.trim());
      if (
        !Number.isFinite(parsedDiscount) ||
        parsedDiscount < 0 ||
        parsedDiscount > subtotal
      ) {
        failCheckout('Discount must be between 0 and the subtotal.');
        return;
      }
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      let customerForSale = selectedCustomer;
      const trimmedPhone = customerPhone.trim();

      if (trimmedPhone && !customerForSale) {
        const lookedUp = await findCustomerByExactPhone(
          trimmedPhone,
          storeId,
          accessToken,
        );
        if (lookedUp) {
          customerForSale = lookedUp;
          setSelectedCustomer(lookedUp);
          setCustomerStatus('found');
        } else if (!isFullPhone(trimmedPhone)) {
          // Half a number would be saved as a new customer
          const message = 'Enter all 10 digits, or clear the phone number.';
          setCustomerError(message);
          failCheckout(message);
          return;
        } else {
          const created = await createCustomer(
            {
              store_id: storeId,
              phone: trimmedPhone,
              name: customerNameInput.trim() || null,
            },
            accessToken,
          );
          customerForSale = created;
          setSelectedCustomer(created);
          setCustomerStatus('found');
        }
      }

      if (pointsNum > 0) {
        if (!customerForSale) {
          failCheckout('Select a customer to redeem loyalty points.');
          return;
        }
        if (pointsNum > customerForSale.points_balance) {
          failCheckout(
            `Customer only has ${customerForSale.points_balance} point(s) available.`,
          );
          return;
        }
        if (pointsNum > subtotal - discountNum) {
          failCheckout('Points redeemed cannot exceed payable amount.');
          return;
        }
      }

      const finalTotal = Math.max(0, subtotal - discountNum - pointsNum);
      const method: PaymentMethod = finalTotal > 0 ? paymentMethod : 'cash';
      const payments = [
        {
          method,
          amount: finalTotal,
          ...(method !== 'cash' && paymentReference.trim()
            ? { reference: paymentReference.trim() }
            : {}),
        },
      ];

      const sale = await createSale(
        {
          store_id: storeId,
          staff_id: staffId,
          ...(customerForSale ? { customer_id: customerForSale.id } : {}),
          items: cartItems.map(item => ({
            variant_id: item.variantId,
            qty: item.qty,
          })),
          discount: discountNum,
          ...(pointsNum > 0 ? { points_to_redeem: pointsNum } : {}),
          payments,
        },
        accessToken,
      );

      const variantLabels: Record<string, VariantLabelInfo> = {};
      for (const item of cartItems) {
        variantLabels[item.variantId] = {
          productName: item.productName,
          colour: item.colour,
          size: item.size,
        };
      }

      playSaleFeedback();
      allowLeaveRef.current = true;
      navigation.replace('BillSuccess', {
        sale,
        customer: customerForSale ?? null,
        variantLabels,
        changeDue:
          method === 'cash' && cashReceived !== null
            ? Math.max(0, cashReceived - finalTotal)
            : 0,
      });
    } catch (error) {
      failCheckout(
        error instanceof Error
          ? error.message
          : 'Failed to create sale. Please retry.',
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const totalPieces = cartItems.reduce((sum, item) => sum + item.qty, 0);

  const showScanner = isScannerOpen && !keyboardVisible;
  useEffect(() => {
    isScannerHiddenRef.current = !showScanner;
  }, [showScanner]);

  return (
    <KeyboardScreen
      scrollRef={scrollRef}
      top={
        <View style={styles.top}>
          {isScannerOpen ? (
            // Moved away rather than removed: restarting the camera is slow
            <View
              collapsable={false}
              style={showScanner ? null : styles.scannerAway}
            >
              <BarcodeScannerPanel
                height={scannerHeight}
                isActive={isCameraReady}
                statusMessage={scannerStatus?.message}
                statusIsError={scannerStatus?.isError}
                onCodeScanned={handleCameraCodeScanned}
                onClose={handleCloseScanner}
              />
            </View>
          ) : null}

          <View style={styles.searchArea}>
            <View style={styles.search}>
              <Icon source="magnify" size={24} color={colors.textMuted} />
              <TextInput
                testID="bill-barcode-input"
                accessibilityLabel="Search product name or enter barcode"
                style={styles.searchInput}
                value={barcodeInput}
                onChangeText={text => {
                  setBarcodeInput(text);
                  setBarcodeError(null);
                }}
                placeholder="Product name or barcode"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                // Keeps focus so a handheld scanner can send code after code
                submitBehavior="submit"
                onSubmitEditing={handleAddBarcode}
                editable={!isSubmitting}
              />
              {isLookingUpBarcode ? (
                <ActivityIndicator size={20} style={styles.searchBusy} />
              ) : barcodeInput ? (
                <>
                  <IconButton
                    testID="bill-search-clear"
                    icon="close"
                    size={20}
                    style={styles.searchButton}
                    accessibilityLabel="Clear search"
                    onPress={() => {
                      setBarcodeInput('');
                      setBarcodeError(null);
                    }}
                  />
                  <IconButton
                    testID="bill-add-barcode-button"
                    icon="plus"
                    mode="contained"
                    size={22}
                    style={styles.searchButton}
                    accessibilityLabel="Add to bill"
                    disabled={isSubmitting}
                    onPress={handleAddBarcode}
                  />
                </>
              ) : !isScannerOpen ? (
                <IconButton
                  testID="bill-scan-camera-button"
                  icon="barcode-scan"
                  mode="contained-tonal"
                  size={22}
                  style={styles.searchButton}
                  accessibilityLabel="Scan with camera"
                  disabled={isSubmitting}
                  onPress={() => {
                    Keyboard.dismiss();
                    setScannerStatus(null);
                    setIsScannerOpen(true);
                  }}
                />
              ) : null}
            </View>
            {barcodeError ? (
              <Text
                variant="bodyMedium"
                style={styles.searchError}
                testID="bill-barcode-error"
                accessibilityLiveRegion="polite"
              >
                {barcodeError}
              </Text>
            ) : null}
          </View>
        </View>
      }
      footer={
        <View style={styles.footer}>
          {submitError ? (
            <Notice tone="danger" testID="bill-submit-error">
              {submitError}
            </Notice>
          ) : null}
          {!keyboardVisible && (cartItems.length === 0 || totalPayable > 0) ? (
            <PaymentMethodPicker
              method={paymentMethod}
              disabled={isSubmitting}
              onChange={handleChangeMethod}
            />
          ) : null}
          <View style={styles.footerRow}>
            <View style={layout.flex}>
              <Text variant="bodySmall" style={layout.muted}>
                {totalPieces} {totalPieces === 1 ? 'piece' : 'pieces'}
              </Text>
              <Text
                variant="headlineSmall"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.total}
                testID="bill-total"
              >
                {formatMoney(totalPayable)}
              </Text>
            </View>
            <SellButton
              testID="bill-checkout-button"
              icon="check"
              style={styles.create}
              loading={isSubmitting}
              disabled={
                cartItems.length === 0 ||
                isSubmitting ||
                isLookingUpBarcode ||
                isCashShort
              }
              onPress={handleCheckout}
            >
              Create bill
            </SellButton>
          </View>
        </View>
      }
    >
      {isSearching ? (
        <ProductSearchResults
          results={searchResults}
          status={catalogStatus}
          onSelect={handleSelectResult}
          onRefresh={handleRefreshCatalog}
        />
      ) : (
        <>
          {exchangeFromBillNo ? (
            <Notice
              tone="primary"
              icon="swap-horizontal"
              testID="bill-exchange-banner"
            >
              Exchange for Bill #{exchangeFromBillNo} —{' '}
              {selectedCustomer
                ? `${selectedCustomer.points_balance} loyalty point(s) available`
                : 'add the new item(s)'}
            </Notice>
          ) : null}

          <CustomerFields
            phone={customerPhone}
            name={customerNameInput}
            customer={selectedCustomer}
            isNew={customerStatus === 'new'}
            error={customerError}
            isLookingUp={isLookingUpCustomer}
            disabled={isSubmitting}
            onChangePhone={handleChangePhone}
            onChangeName={setCustomerNameInput}
            onLookup={handleLookupCustomer}
            onRemove={handleRemoveCustomer}
          />

          {cartItems.length === 0 ? (
            <View style={styles.emptyCart}>
              <IconBubble icon="barcode-scan" size={48} />
              <Text
                variant="bodyLarge"
                style={styles.emptyCartText}
                testID="bill-cart-empty"
              >
                Scan a tag or search by name to add the first item.
              </Text>
            </View>
          ) : (
            <>
              <Section style={styles.cart}>
                {cartItems.map((item, index) => (
                  <View key={item.variantId}>
                    {index > 0 ? <Divider /> : null}
                    <CartRow
                      item={item}
                      onAdjustQty={handleAdjustQty}
                      onRemove={handleRemoveItem}
                    />
                  </View>
                ))}
              </Section>
              <PaymentDetails
                subtotal={subtotal}
                discount={discountNum}
                points={pointsNum}
                total={totalPayable}
                discountText={discountText}
                pointsText={pointsText}
                pointsBalance={selectedCustomer?.points_balance ?? 0}
                method={paymentMethod}
                reference={paymentReference}
                cashReceivedText={cashReceivedText}
                cashReceived={cashReceived}
                upiId={store?.upi_id}
                storeName={store?.name ?? tenant?.storeName ?? ''}
                disabled={isSubmitting}
                onChangeDiscount={handleChangeDiscount}
                onChangePoints={handleChangePoints}
                onChangeReference={setPaymentReference}
                onChangeCashReceived={handleChangeCash}
              />
            </>
          )}
        </>
      )}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  top: { backgroundColor: colors.background },
  searchArea: {
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingLeft: spacing.md,
    paddingRight: 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    paddingVertical: 0,
    fontFamily,
    fontSize: 14,
    color: colors.text,
  },
  searchButton: { margin: 0, width: 44, height: 44, borderRadius: radius.sm },
  searchBusy: { marginHorizontal: spacing.md },
  searchError: { color: colors.danger, paddingHorizontal: spacing.xs },
  cart: { padding: 0, gap: 0 },
  emptyCart: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xl,
  },
  emptyCartText: { textAlign: 'center', color: colors.textSecondary },
  total: {
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  create: { minWidth: 160 },
  footer: { flex: 1, gap: spacing.sm },
  footerRow: { ...layout.row, gap: spacing.md },
  // Same size, so the camera keeps running without being laid out again
  scannerAway: { position: 'absolute', left: -5000, width: '100%' },
});
