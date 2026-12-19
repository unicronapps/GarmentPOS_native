import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { BarcodeScannerPanel } from '../components/billing/BarcodeScannerPanel';
import { STATIC_STAFF_ID, STATIC_STORE_ID } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import {
  createCustomer,
  findCustomerByExactPhone,
} from '../services/customerService';
import { createSale, loadStoreBarcodeIndex } from '../services/salesService';
import { fetchVariantByBarcode } from '../services/productService';
import {
  BillCartItem,
  CustomerRecord,
  PaymentMethod,
} from '../types/billing';
import { sanitizeIntegerInput } from '../utils/variantGrid';
import { notifyScanError, notifyScanSuccess } from '../utils/scanFeedback';
import { VariantLabelInfo } from '../utils/whatsappBill';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateBill'>;

const PAYMENT_METHODS: Array<{ key: PaymentMethod; label: string }> = [
  { key: 'cash', label: 'Cash' },
  { key: 'upi', label: 'UPI' },
  { key: 'card', label: 'Card' },
];

function formatMoney(amount: number): string {
  return `₹${amount.toFixed(amount % 1 === 0 ? 0 : 2)}`;
}

export function CreateBillScreen({ navigation, route }: Props) {
  const { tenant, staff, store, accessToken } = useAuth();
  const storeId = store?.id ?? tenant?.storeId ?? STATIC_STORE_ID;
  const staffId = staff?.id ?? STATIC_STAFF_ID;
  const initialCustomer = route.params?.initialCustomer ?? null;
  const initialPointsToRedeem = route.params?.initialPointsToRedeem;
  const exchangeFromBillNo = route.params?.exchangeFromBillNo;

  const barcodeIndexRef = useRef<Map<string, Omit<BillCartItem, 'qty'>>>(
    new Map(),
  );
  const indexLoadedRef = useRef(false);
  const submitLockRef = useRef(false);
  const scanInFlightRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number } | null>(null);

  const { height: windowHeight } = useWindowDimensions();
  const scannerHeight = Math.max(180, Math.round(windowHeight / 3));

  const [isScannerOpen, setIsScannerOpen] = useState(false);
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

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const refreshBarcodeIndex = useCallback(async () => {
    const index = await loadStoreBarcodeIndex(storeId, accessToken);
    barcodeIndexRef.current = index;
    indexLoadedRef.current = true;
    return index;
  }, [storeId, accessToken]);

  useEffect(() => {
    refreshBarcodeIndex().catch(() => {
      // Allow manual retry when scanning/adding barcode
    });
  }, [refreshBarcodeIndex]);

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
        setCartItems(prev => {
          const existingIdx = prev.findIndex(
            item => item.variantId === foundVariant.variantId,
          );
          if (existingIdx >= 0) {
            return prev.map((item, idx) =>
              idx === existingIdx ? { ...item, qty: item.qty + 1 } : item,
            );
          }
          return [...prev, { ...foundVariant, qty: 1 }];
        });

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
        setBarcodeError(null);
        setSubmitError(null);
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
    [refreshBarcodeIndex, storeId, accessToken],
  );

  const handleAddBarcode = () => {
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

  const subtotal = useMemo(
    () =>
      cartItems.reduce((sum, item) => sum + item.unitPrice * item.qty, 0),
    [cartItems],
  );

  const discountNum = useMemo(() => {
    const parsed = Number(discountText.trim());
    return discountText.trim() && Number.isFinite(parsed) && parsed >= 0
      ? parsed
      : 0;
  }, [discountText]);

  const pointsNum = useMemo(() => {
    const cleaned = sanitizeIntegerInput(pointsText);
    return cleaned ? Number.parseInt(cleaned, 10) : 0;
  }, [pointsText]);

  const totalPayable = Math.max(0, subtotal - discountNum - pointsNum);

  const handleCheckout = async () => {
    if (submitLockRef.current) {
      return;
    }

    setSubmitError(null);

    if (cartItems.length === 0) {
      setSubmitError('Add at least one item by barcode before creating a sale.');
      return;
    }

    if (discountText.trim()) {
      const parsedDiscount = Number(discountText.trim());
      if (
        !Number.isFinite(parsedDiscount) ||
        parsedDiscount < 0 ||
        parsedDiscount > subtotal
      ) {
        setSubmitError('Discount must be between 0 and the subtotal.');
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
          setSubmitError('Select a customer to redeem loyalty points.');
          return;
        }
        if (pointsNum > customerForSale.points_balance) {
          setSubmitError(
            `Customer only has ${customerForSale.points_balance} point(s) available.`,
          );
          return;
        }
        if (pointsNum > subtotal - discountNum) {
          setSubmitError('Points redeemed cannot exceed payable amount.');
          return;
        }
      }

      const finalTotal = Math.max(0, subtotal - discountNum - pointsNum);
      const payments = [
        {
          method: paymentMethod,
          amount: finalTotal,
          ...(paymentReference.trim()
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

      refreshBarcodeIndex().catch(() => {});
      navigation.replace('BillDetails', {
        saleId: sale.id,
        initialSale: sale,
        customer: customerForSale ?? null,
        variantLabels,
      });
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Failed to create sale. Please retry.',
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      {isScannerOpen ? (
        <BarcodeScannerPanel
          height={scannerHeight}
          statusMessage={scannerStatus?.message}
          statusIsError={scannerStatus?.isError}
          onCodeScanned={handleCameraCodeScanned}
          onClose={() => {
            setIsScannerOpen(false);
            setScannerStatus(null);
          }}
        />
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 80}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {exchangeFromBillNo ? (
            <View style={styles.exchangeBanner} testID="bill-exchange-banner">
              <Text style={styles.exchangeBannerText}>
                Exchange for Bill #{exchangeFromBillNo} —{' '}
                {selectedCustomer
                  ? `${selectedCustomer.points_balance} loyalty point(s) available`
                  : 'select new item(s) below'}
              </Text>
            </View>
          ) : null}

          {submitError ? (
            <View style={styles.errorBox} testID="bill-submit-error">
              <Text style={styles.errorText}>{submitError}</Text>
            </View>
          ) : null}

          {/* Barcode Entry */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Add Item by Barcode</Text>
              <View style={styles.headerActionGroup}>
                <Pressable
                  testID="bill-scan-camera-button"
                  disabled={isSubmitting}
                  style={({ pressed }) => [
                    styles.scanToggleButton,
                    isScannerOpen && styles.scanToggleButtonActive,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => {
                    setScannerStatus(null);
                    setIsScannerOpen(prev => !prev);
                  }}
                >
                  <Text
                    style={[
                      styles.scanToggleButtonText,
                      isScannerOpen && styles.scanToggleButtonTextActive,
                    ]}
                  >
                    {isScannerOpen ? 'Close Camera' : 'Scan with Camera'}
                  </Text>
                </Pressable>
                <Pressable
                  testID="bill-refresh-catalog-button"
                  onPress={() => {
                    refreshBarcodeIndex().catch(() => {});
                  }}
                >
                  <Text style={styles.linkText}>Refresh</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.inlineRow}>
              <TextInput
                testID="bill-barcode-input"
                style={[
                  styles.input,
                  styles.flex,
                  barcodeError ? styles.inputError : null,
                ]}
                value={barcodeInput}
                onChangeText={text => {
                  setBarcodeInput(text);
                  if (barcodeError) {
                    setBarcodeError(null);
                  }
                }}
                placeholder="Scan or enter barcode"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleAddBarcode}
                editable={!isSubmitting}
              />
              <Pressable
                testID="bill-add-barcode-button"
                disabled={isLookingUpBarcode || isSubmitting}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                ]}
                onPress={handleAddBarcode}
              >
                {isLookingUpBarcode ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.primaryButtonText}>Add</Text>
                )}
              </Pressable>
            </View>

            {barcodeError ? (
              <Text testID="bill-barcode-error" style={styles.errorText}>
                {barcodeError}
              </Text>
            ) : null}
          </View>

          {/* Bill Items */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              Bill Items ({cartItems.reduce((s, i) => s + i.qty, 0)} pcs)
            </Text>

            {cartItems.length === 0 ? (
              <Text style={styles.mutedText} testID="bill-cart-empty">
                No items added yet. Enter a variant barcode above.
              </Text>
            ) : (
              <View style={styles.cartList}>
                {cartItems.map(item => (
                  <View
                    key={item.variantId}
                    testID={`cart-item-${item.variantId}`}
                    style={styles.cartRow}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.cartName}>{item.productName}</Text>
                      <Text style={styles.cartMeta}>
                        {item.colour} / {item.size} • {item.barcode}
                      </Text>
                      <Text style={styles.cartPrice}>
                        {formatMoney(item.unitPrice)} × {item.qty} ={' '}
                        {formatMoney(item.unitPrice * item.qty)}
                      </Text>
                      {item.qty > item.stockQty ? (
                        <Text style={styles.stockWarnText}>
                          ⚠ Only {item.stockQty} in stock
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.qtyControls}>
                      <Pressable
                        testID={`cart-dec-${item.variantId}`}
                        style={styles.qtyBtn}
                        onPress={() => handleAdjustQty(item.variantId, -1)}
                      >
                        <Text style={styles.qtyBtnText}>-</Text>
                      </Pressable>
                      <Text
                        testID={`cart-qty-${item.variantId}`}
                        style={styles.qtyValue}
                      >
                        {item.qty}
                      </Text>
                      <Pressable
                        testID={`cart-inc-${item.variantId}`}
                        style={styles.qtyBtn}
                        onPress={() => handleAdjustQty(item.variantId, 1)}
                      >
                        <Text style={styles.qtyBtnText}>+</Text>
                      </Pressable>
                      <Pressable
                        testID={`cart-remove-${item.variantId}`}
                        style={styles.removeBtn}
                        onPress={() => handleRemoveItem(item.variantId)}
                      >
                        <Text style={styles.removeBtnText}>✕</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Customer Lookup / Create */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Customer (Optional)</Text>

            <View style={styles.inlineRow}>
              <TextInput
                testID="bill-customer-phone-input"
                style={[
                  styles.input,
                  styles.flex,
                  customerError ? styles.inputError : null,
                ]}
                value={customerPhone}
                onChangeText={text => {
                  setCustomerPhone(text);
                  setSelectedCustomer(null);
                  setCustomerStatus('idle');
                  setPointsText('');
                  if (customerError) {
                    setCustomerError(null);
                  }
                }}
                placeholder="Customer phone number"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                returnKeyType="search"
                onSubmitEditing={handleLookupCustomer}
                editable={!isSubmitting}
              />
              <Pressable
                testID="bill-customer-lookup-button"
                disabled={isLookingUpCustomer || isSubmitting}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed && styles.pressed,
                ]}
                onPress={handleLookupCustomer}
              >
                {isLookingUpCustomer ? (
                  <ActivityIndicator color="#1D4ED8" size="small" />
                ) : (
                  <Text style={styles.secondaryButtonText}>Lookup</Text>
                )}
              </Pressable>
            </View>

            {customerError ? (
              <Text testID="bill-customer-error" style={styles.errorText}>
                {customerError}
              </Text>
            ) : null}

            {customerStatus === 'found' && selectedCustomer ? (
              <View
                style={styles.customerFoundBox}
                testID="bill-existing-customer"
              >
                <View style={styles.flex}>
                  <Text
                    style={styles.customerFoundName}
                    testID="bill-existing-customer-name"
                  >
                    {selectedCustomer.name || 'Customer'}
                  </Text>
                  <Text style={styles.customerFoundMeta}>
                    {selectedCustomer.phone} • Loyalty Points:{' '}
                    {selectedCustomer.points_balance}
                  </Text>
                </View>
              </View>
            ) : null}

            {customerStatus === 'new' ? (
              <View
                style={styles.newCustomerBox}
                testID="bill-new-customer-form"
              >
                <Text style={styles.newCustomerTitle}>
                  New Customer — Enter Name
                </Text>
                <View style={styles.inlineRow}>
                  <TextInput
                    testID="bill-customer-name-input"
                    style={[styles.input, styles.flex]}
                    value={customerNameInput}
                    onChangeText={setCustomerNameInput}
                    placeholder="Customer name"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="words"
                    editable={!isCreatingCustomer && !isSubmitting}
                  />
                  <Pressable
                    testID="bill-create-customer-button"
                    disabled={isCreatingCustomer || isSubmitting}
                    style={styles.primaryButton}
                    onPress={handleCreateCustomer}
                  >
                    {isCreatingCustomer ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Create</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>

          {/* Payment & Totals */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Payment & Summary</Text>

            <View style={styles.twoColRow}>
              <View style={[styles.fieldGroup, styles.flex]}>
                <Text style={styles.label}>Discount (₹)</Text>
                <TextInput
                  testID="bill-discount-input"
                  style={styles.input}
                  value={discountText}
                  onChangeText={setDiscountText}
                  placeholder="0"
                  placeholderTextColor="#94A3B8"
                  keyboardType="decimal-pad"
                  editable={!isSubmitting}
                />
              </View>

              {selectedCustomer && selectedCustomer.points_balance > 0 ? (
                <View style={[styles.fieldGroup, styles.flex]}>
                  <Text style={styles.label}>
                    Redeem Points (max {selectedCustomer.points_balance})
                  </Text>
                  <TextInput
                    testID="bill-points-input"
                    style={styles.input}
                    value={pointsText}
                    onChangeText={text =>
                      setPointsText(sanitizeIntegerInput(text))
                    }
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                    keyboardType="number-pad"
                    editable={!isSubmitting}
                  />
                </View>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Payment Method</Text>
              <View style={styles.methodRow}>
                {PAYMENT_METHODS.map(method => {
                  const selected = paymentMethod === method.key;
                  return (
                    <Pressable
                      key={method.key}
                      testID={`payment-method-${method.key}`}
                      style={[
                        styles.methodChip,
                        selected && styles.methodChipSelected,
                      ]}
                      onPress={() => setPaymentMethod(method.key)}
                    >
                      <Text
                        style={[
                          styles.methodChipText,
                          selected && styles.methodChipTextSelected,
                        ]}
                      >
                        {method.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {paymentMethod !== 'cash' ? (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Reference (Optional)</Text>
                <TextInput
                  testID="payment-reference-input"
                  style={styles.input}
                  value={paymentReference}
                  onChangeText={setPaymentReference}
                  placeholder="UPI / Card transaction ref"
                  placeholderTextColor="#94A3B8"
                  editable={!isSubmitting}
                />
              </View>
            ) : null}

            <View style={styles.totalsBox}>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Subtotal</Text>
                <Text style={styles.totalValue} testID="bill-subtotal">
                  {formatMoney(subtotal)}
                </Text>
              </View>
              {discountNum > 0 ? (
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Discount</Text>
                  <Text style={styles.totalValue}>
                    -{formatMoney(discountNum)}
                  </Text>
                </View>
              ) : null}
              {pointsNum > 0 ? (
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Points Redeemed</Text>
                  <Text style={styles.totalValue}>
                    -{formatMoney(pointsNum)}
                  </Text>
                </View>
              ) : null}
              <View style={[styles.totalRow, styles.grandTotalRow]}>
                <Text style={styles.grandTotalLabel}>Total Payable</Text>
                <Text style={styles.grandTotalValue} testID="bill-total">
                  {formatMoney(totalPayable)}
                </Text>
              </View>
            </View>

            <Pressable
              testID="bill-checkout-button"
              disabled={isSubmitting || cartItems.length === 0}
              style={({ pressed }) => [
                styles.checkoutButton,
                pressed && styles.pressed,
                (isSubmitting || cartItems.length === 0) && styles.disabled,
              ]}
              onPress={handleCheckout}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.checkoutButtonText}>
                  Create Bill ({formatMoney(totalPayable)})
                </Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  headerActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  scanToggleButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  scanToggleButtonActive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  scanToggleButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  scanToggleButtonTextActive: {
    color: '#DC2626',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  exchangeBanner: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  exchangeBannerText: {
    color: '#1E40AF',
    fontSize: 13,
    fontWeight: '600',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 12,
    fontWeight: '500',
  },
  mutedText: {
    fontSize: 13,
    color: '#64748B',
  },
  cartList: {
    gap: 10,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
  },
  cartName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  cartMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  cartPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1D4ED8',
    marginTop: 2,
  },
  stockWarnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  qtyValue: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  removeBtn: {
    width: 28,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B91C1C',
  },
  customerFoundBox: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  customerFoundName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#166534',
  },
  customerFoundMeta: {
    fontSize: 12,
    color: '#15803D',
  },
  newCustomerBox: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  newCustomerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
  },
  methodRow: {
    flexDirection: 'row',
    gap: 8,
  },
  methodChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  methodChipSelected: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  methodChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  methodChipTextSelected: {
    color: '#FFFFFF',
  },
  totalsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  totalValue: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
  grandTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    paddingTop: 8,
    marginTop: 4,
  },
  grandTotalLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  grandTotalValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  checkoutButton: {
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
});
