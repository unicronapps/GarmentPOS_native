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
  Pressable,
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
import { CustomerSheet } from '../components/billing/CustomerSheet';
import { PaymentSheet } from '../components/billing/PaymentSheet';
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
  Pill,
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
import { haptics, notifyError, notifySuccess } from '../utils/feedback';
import { formatMoney } from '../utils/format';
import { sanitizeIntegerInput } from '../utils/variantGrid';
import { notifyScanError, notifyScanSuccess } from '../utils/scanFeedback';
import { VariantLabelInfo } from '../utils/whatsappBill';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateBill'>;

/** Typed letters before product names are searched; one matches too much. */
const MIN_SEARCH_LENGTH = 2;

/** Parses an amount field; null when it is empty or not a valid amount. */
function parseAmount(text: string): number | null {
  const parsed = Number(text.trim());
  return text.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function CreateBillScreen({ navigation, route }: Props) {
  const { tenant, staff, store, accessToken } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;
  const staffId = staff?.id ?? STATIC_STAFF_ID;
  const initialCustomer = route.params?.initialCustomer ?? null;
  const initialPointsToRedeem = route.params?.initialPointsToRedeem;
  const exchangeFromBillNo = route.params?.exchangeFromBillNo;

  const barcodeIndexRef = useRef<Map<string, CatalogVariant>>(new Map());
  const allowLeaveRef = useRef(false);
  const submitLockRef = useRef(false);
  const scanInFlightRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number } | null>(null);

  const { height: windowHeight } = useWindowDimensions();
  const scannerHeight = Math.max(180, Math.round(windowHeight * 0.28));

  const keyboardVisible = useKeyboardVisible();
  const [isScannerOpen, setIsScannerOpen] = useState(true);
  const [openSheet, setOpenSheet] = useState<'customer' | 'payment' | null>(
    null,
  );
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
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  const [discountText, setDiscountText] = useState('');
  const [pointsText, setPointsText] = useState(
    initialPointsToRedeem && initialPointsToRedeem > 0
      ? String(initialPointsToRedeem)
      : '',
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [cashReceivedText, setCashReceivedText] = useState('');

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The confirm button is pinned, so the inline error may be scrolled away
  const failCheckout = (message: string) => {
    setSubmitError(message);
    notifyError('Bill not created', message);
  };

  const refreshBarcodeIndex = useCallback(async () => {
    const index = await loadStoreBarcodeIndex(storeId, accessToken);
    barcodeIndexRef.current = index;
    setCatalog([...index.values()]);
    setCatalogStatus('ready');
    return index;
  }, [storeId, accessToken]);

  useEffect(() => {
    // Adding by barcode still works without the list, one lookup at a time
    refreshBarcodeIndex().catch(() => setCatalogStatus('error'));
  }, [refreshBarcodeIndex]);

  const handleRefreshCatalog = async () => {
    setCatalogStatus('loading');
    try {
      await refreshBarcodeIndex();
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
            const freshIndex = await refreshBarcodeIndex();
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
    haptics.success();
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
      if (isSubmitting) {
        return;
      }
      addBarcodeToCart(code, true);
    },
    [addBarcodeToCart, isSubmitting],
  );

  const handleAdjustQty = (variantId: string, delta: number) => {
    setCartItems(prev =>
      prev
        .map(item =>
          item.variantId === variantId
            ? { ...item, qty: item.qty + delta }
            : item,
        )
        .filter(item => item.qty > 0),
    );
  };

  const handleRemoveItem = (variantId: string) => {
    setCartItems(prev => prev.filter(item => item.variantId !== variantId));
  };

  const handleLookupCustomer = async (): Promise<CustomerRecord | null> => {
    const trimmedPhone = customerPhone.trim();
    const digits = trimmedPhone.replace(/\D/g, '');
    if (digits.length < 4) {
      setCustomerError('Enter a valid customer phone number.');
      return null;
    }

    setCustomerError(null);
    setIsLookingUpCustomer(true);
    try {
      const existing = await findCustomerByExactPhone(
        trimmedPhone,
        storeId,
        accessToken,
      );
      if (existing) {
        setSelectedCustomer(existing);
        setCustomerStatus('found');
        setCustomerNameInput(existing.name ?? '');
        haptics.success();
        setOpenSheet(null);
        return existing;
      }
      setSelectedCustomer(null);
      setCustomerStatus('new');
      return null;
    } catch (error) {
      setCustomerError(
        error instanceof Error
          ? error.message
          : 'Unable to search customer by phone.',
      );
      return null;
    } finally {
      setIsLookingUpCustomer(false);
    }
  };

  const handleCreateCustomer = async (): Promise<CustomerRecord | null> => {
    const trimmedPhone = customerPhone.trim();
    if (trimmedPhone.replace(/\D/g, '').length < 4) {
      setCustomerError('Enter a valid customer phone number.');
      return null;
    }

    setCustomerError(null);
    setIsCreatingCustomer(true);
    try {
      const created = await createCustomer(
        {
          store_id: storeId,
          phone: trimmedPhone,
          name: customerNameInput.trim() || null,
        },
        accessToken,
      );
      setSelectedCustomer(created);
      setCustomerStatus('found');
      setCustomerNameInput(created.name ?? '');
      setOpenSheet(null);
      notifySuccess('Customer added', created.name || created.phone);
      return created;
    } catch (error) {
      setCustomerError(
        error instanceof Error ? error.message : 'Unable to create customer.',
      );
      return null;
    } finally {
      setIsCreatingCustomer(false);
    }
  };

  const handleChangePhone = (text: string) => {
    setCustomerPhone(text);
    setSelectedCustomer(null);
    setCustomerStatus('idle');
    setPointsText('');
    setCustomerError(null);
  };

  const handleRemoveCustomer = () => {
    handleChangePhone('');
    setCustomerNameInput('');
  };

  const handleCloseCustomer = () => {
    // Checkout saves a typed number as a customer, so drop an unfinished one
    if (!selectedCustomer && customerPhone.replace(/\D/g, '').length < 4) {
      handleRemoveCustomer();
    }
    setOpenSheet(null);
  };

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
  const cashReceived = parseAmount(cashReceivedText);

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

      haptics.success();
      allowLeaveRef.current = true;
      setOpenSheet(null);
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

  return (
    <KeyboardScreen
      top={
        <View style={styles.top}>
          {showScanner ? (
            <BarcodeScannerPanel
              height={scannerHeight}
              isActive={openSheet === null}
              statusMessage={scannerStatus?.message}
              statusIsError={scannerStatus?.isError}
              onCodeScanned={handleCameraCodeScanned}
              onClose={() => {
                setIsScannerOpen(false);
                setScannerStatus(null);
              }}
            />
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
              ) : !showScanner ? (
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
        <>
          <View style={layout.flex}>
            <Text variant="labelLarge" style={layout.muted}>
              {totalPieces} {totalPieces === 1 ? 'piece' : 'pieces'}
            </Text>
            <Text
              variant="headlineMedium"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={styles.total}
              testID="bill-total"
            >
              {formatMoney(totalPayable)}
            </Text>
          </View>
          <SellButton
            testID="bill-charge-button"
            disabled={cartItems.length === 0}
            style={styles.charge}
            onPress={() => {
              setSubmitError(null);
              setOpenSheet('payment');
            }}
          >
            Charge
          </SellButton>
        </>
      }
      modals={
        <>
          <CustomerSheet
            visible={openSheet === 'customer'}
            phone={customerPhone}
            name={customerNameInput}
            customer={selectedCustomer}
            isNew={customerStatus === 'new'}
            error={customerError}
            isLookingUp={isLookingUpCustomer}
            isCreating={isCreatingCustomer}
            onChangePhone={handleChangePhone}
            onChangeName={setCustomerNameInput}
            onLookup={handleLookupCustomer}
            onCreate={handleCreateCustomer}
            onRemove={handleRemoveCustomer}
            onClose={handleCloseCustomer}
          />
          <PaymentSheet
            visible={openSheet === 'payment'}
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
            error={submitError}
            isSubmitting={isSubmitting}
            onChangeDiscount={text => {
              setDiscountText(text);
              setCashReceivedText('');
            }}
            onChangePoints={text => {
              setPointsText(sanitizeIntegerInput(text));
              setCashReceivedText('');
            }}
            onChangeMethod={setPaymentMethod}
            onChangeReference={setPaymentReference}
            onChangeCashReceived={setCashReceivedText}
            onConfirm={handleCheckout}
            onClose={() => {
              if (!isSubmitting) {
                setCashReceivedText('');
                setOpenSheet(null);
              }
            }}
          />
        </>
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

          <Pressable
            testID="bill-customer-button"
            accessibilityRole="button"
            android_ripple={{ color: colors.primaryContainer }}
            style={styles.customer}
            onPress={() => setOpenSheet('customer')}
          >
            <Icon
              source={
                selectedCustomer ? 'account-check' : 'account-plus-outline'
              }
              size={24}
              color={selectedCustomer ? colors.success : colors.primary}
            />
            {selectedCustomer ? (
              <>
                <Text
                  variant="titleSmall"
                  numberOfLines={1}
                  style={styles.customerName}
                  testID="bill-existing-customer-name"
                >
                  {selectedCustomer.name || selectedCustomer.phone}
                </Text>
                <Pill tone="success">
                  {selectedCustomer.points_balance} pts
                </Pill>
              </>
            ) : (
              <Text variant="titleSmall" style={styles.customerName}>
                {customerPhone.trim() || 'Add customer'}
              </Text>
            )}
            <Icon source="chevron-right" size={22} color={colors.textMuted} />
          </Pressable>

          {cartItems.length === 0 ? (
            <View style={styles.emptyCart}>
              <IconBubble icon="barcode-scan" size={64} />
              <Text
                variant="bodyLarge"
                style={styles.emptyCartText}
                testID="bill-cart-empty"
              >
                Scan a tag or search by name to add the first item.
              </Text>
            </View>
          ) : (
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
    minHeight: 54,
    paddingLeft: spacing.md,
    paddingRight: 5,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minHeight: 54,
    paddingHorizontal: spacing.sm,
    paddingVertical: 0,
    fontFamily,
    fontSize: 16,
    color: colors.text,
  },
  searchButton: { margin: 0, width: 44, height: 44, borderRadius: radius.sm },
  searchBusy: { marginHorizontal: spacing.md },
  searchError: { color: colors.danger, paddingHorizontal: spacing.xs },
  customer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 54,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  customerName: { flex: 1, fontWeight: '700', color: colors.text },
  cart: { padding: 0, gap: 0 },
  emptyCart: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: 40,
    paddingHorizontal: spacing.xl,
  },
  emptyCartText: { textAlign: 'center', color: colors.textSecondary },
  total: {
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  charge: { minWidth: 160 },
});
