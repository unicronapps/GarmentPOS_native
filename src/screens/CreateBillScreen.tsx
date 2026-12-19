import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  Button,
  Divider,
  IconButton,
  SegmentedButtons,
  Text,
} from 'react-native-paper';
import { BarcodeScannerPanel } from '../components/billing/BarcodeScannerPanel';
import {
  FormField,
  IconBubble,
  InfoRow,
  KeyboardScreen,
  Notice,
  Pill,
  QtyStepper,
  Section,
} from '../components/ui';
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
import { colors, spacing } from '../theme';
import { layout } from '../theme/layout';
import { haptics, notifyError, notifySuccess } from '../utils/feedback';
import { formatMoney } from '../utils/format';
import { sanitizeIntegerInput } from '../utils/variantGrid';
import { notifyScanError, notifyScanSuccess } from '../utils/scanFeedback';
import { VariantLabelInfo } from '../utils/whatsappBill';

type Props = NativeStackScreenProps<RootStackParamList, 'CreateBill'>;

const PAYMENT_METHODS: Array<{
  key: PaymentMethod;
  label: string;
  icon: string;
}> = [
  { key: 'cash', label: 'Cash', icon: 'cash' },
  { key: 'upi', label: 'UPI', icon: 'qrcode' },
  { key: 'card', label: 'Card', icon: 'credit-card-outline' },
];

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
  const [isRefreshing, setIsRefreshing] = useState(false);

  // The checkout button is pinned, so the inline error may be scrolled away
  const failCheckout = (message: string) => {
    setSubmitError(message);
    notifyError('Bill not created', message);
  };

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

  const handleRefreshCatalog = async () => {
    setIsRefreshing(true);
    try {
      await refreshBarcodeIndex();
      notifySuccess('Catalog refreshed');
    } catch (error) {
      notifyError(
        'Refresh failed',
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setIsRefreshing(false);
    }
  };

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
        haptics.success();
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
      notifySuccess(
        `Bill #${sale.bill_no} created`,
        `${formatMoney(sale.total)} paid`,
      );
      navigation.replace('BillDetails', {
        saleId: sale.id,
        initialSale: sale,
        customer: customerForSale ?? null,
        variantLabels,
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

  return (
    <KeyboardScreen
      top={
        isScannerOpen ? (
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
        ) : null
      }
      footer={
        <>
          <View style={layout.flex}>
            <Text variant="labelMedium" style={layout.muted}>
              Total Payable
            </Text>
            <Text
              variant="headlineSmall"
              style={layout.amount}
              testID="bill-total"
            >
              {formatMoney(totalPayable)}
            </Text>
          </View>
          <Button
            testID="bill-checkout-button"
            mode="contained"
            icon="check-circle-outline"
            buttonColor={colors.success}
            contentStyle={styles.checkoutContent}
            labelStyle={styles.checkoutLabel}
            loading={isSubmitting}
            disabled={isSubmitting || cartItems.length === 0}
            onPress={handleCheckout}
          >
            Create Bill
          </Button>
        </>
      }
    >
      {exchangeFromBillNo ? (
        <Notice
          tone="primary"
          icon="swap-horizontal"
          testID="bill-exchange-banner"
        >
          Exchange for Bill #{exchangeFromBillNo} —{' '}
          {selectedCustomer
            ? `${selectedCustomer.points_balance} loyalty point(s) available`
            : 'select new item(s) below'}
        </Notice>
      ) : null}

      {submitError ? (
        <Notice tone="danger" testID="bill-submit-error">
          {submitError}
        </Notice>
      ) : null}

      {/* Barcode Entry */}
      <Section
        title="Add Item"
        icon="barcode-scan"
        right={
          <IconButton
            testID="bill-refresh-catalog-button"
            icon="refresh"
            size={20}
            style={styles.headerIcon}
            accessibilityLabel="Refresh catalog"
            loading={isRefreshing}
            disabled={isRefreshing}
            onPress={handleRefreshCatalog}
          />
        }
      >
        <Button
          testID="bill-scan-camera-button"
          mode="contained-tonal"
          icon={isScannerOpen ? 'camera-off-outline' : 'camera-outline'}
          disabled={isSubmitting}
          onPress={() => {
            setScannerStatus(null);
            setIsScannerOpen(prev => !prev);
          }}
        >
          {isScannerOpen ? 'Close Camera' : 'Scan with Camera'}
        </Button>

        <View style={layout.rowTop}>
          <FormField
            testID="bill-barcode-input"
            label="Barcode"
            icon="barcode"
            style={layout.flex}
            error={barcodeError}
            errorTestID="bill-barcode-error"
            value={barcodeInput}
            onChangeText={text => {
              setBarcodeInput(text);
              if (barcodeError) {
                setBarcodeError(null);
              }
            }}
            placeholder="Scan or enter barcode"
            autoCapitalize="none"
            returnKeyType="done"
            onSubmitEditing={handleAddBarcode}
            editable={!isSubmitting}
          />
          <Button
            testID="bill-add-barcode-button"
            mode="contained"
            style={styles.inlineButton}
            loading={isLookingUpBarcode}
            disabled={isLookingUpBarcode || isSubmitting}
            onPress={handleAddBarcode}
          >
            Add
          </Button>
        </View>
      </Section>

      {/* Bill Items */}
      <Section
        title="Bill Items"
        icon="cart-outline"
        right={<Pill tone="primary">{totalPieces} pcs</Pill>}
      >
        {cartItems.length === 0 ? (
          <View style={styles.emptyCart}>
            <IconBubble icon="cart-plus" tone="neutral" size={48} />
            <Text
              variant="bodyMedium"
              style={styles.emptyCartText}
              testID="bill-cart-empty"
            >
              No items added yet. Scan or enter a variant barcode above.
            </Text>
          </View>
        ) : (
          cartItems.map((item, index) => (
            <View
              key={item.variantId}
              testID={`cart-item-${item.variantId}`}
              style={layout.stack}
            >
              {index > 0 ? <Divider /> : null}
              <View style={layout.rowTop}>
                <View style={layout.flex}>
                  <Text variant="titleSmall" style={layout.bold}>
                    {item.productName}
                  </Text>
                  <Text variant="bodySmall" style={layout.muted}>
                    {item.colour} / {item.size} • {item.barcode}
                  </Text>
                </View>
                <IconButton
                  testID={`cart-remove-${item.variantId}`}
                  icon="trash-can-outline"
                  size={20}
                  iconColor={colors.danger}
                  style={styles.headerIcon}
                  accessibilityLabel={`Remove ${item.productName}`}
                  onPress={() => {
                    haptics.tap();
                    handleRemoveItem(item.variantId);
                  }}
                />
              </View>
              <View style={layout.rowBetween}>
                <QtyStepper
                  value={item.qty}
                  valueTestID={`cart-qty-${item.variantId}`}
                  decrementTestID={`cart-dec-${item.variantId}`}
                  incrementTestID={`cart-inc-${item.variantId}`}
                  onDecrement={() => handleAdjustQty(item.variantId, -1)}
                  onIncrement={() => handleAdjustQty(item.variantId, 1)}
                />
                <View style={styles.linePrice}>
                  <Text variant="titleMedium" style={layout.amount}>
                    {formatMoney(item.unitPrice * item.qty)}
                  </Text>
                  <Text variant="bodySmall" style={layout.muted}>
                    {formatMoney(item.unitPrice)} each
                  </Text>
                </View>
              </View>
              {item.qty > item.stockQty ? (
                <Notice tone="warning">Only {item.stockQty} in stock</Notice>
              ) : null}
            </View>
          ))
        )}
      </Section>

      {/* Customer Lookup / Create */}
      <Section title="Customer (Optional)" icon="account-outline">
        <View style={layout.rowTop}>
          <FormField
            testID="bill-customer-phone-input"
            label="Customer phone"
            icon="phone-outline"
            style={layout.flex}
            error={customerError}
            errorTestID="bill-customer-error"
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
            keyboardType="phone-pad"
            returnKeyType="search"
            onSubmitEditing={handleLookupCustomer}
            editable={!isSubmitting}
          />
          <Button
            testID="bill-customer-lookup-button"
            mode="contained-tonal"
            style={styles.inlineButton}
            loading={isLookingUpCustomer}
            disabled={isLookingUpCustomer || isSubmitting}
            onPress={handleLookupCustomer}
          >
            Lookup
          </Button>
        </View>

        {customerStatus === 'found' && selectedCustomer ? (
          <View style={styles.customerFound} testID="bill-existing-customer">
            <IconBubble icon="account-check-outline" tone="success" />
            <View style={layout.flex}>
              <Text
                variant="titleSmall"
                style={layout.bold}
                testID="bill-existing-customer-name"
              >
                {selectedCustomer.name || 'Customer'}
              </Text>
              <Text variant="bodySmall" style={layout.secondary}>
                {selectedCustomer.phone}
              </Text>
            </View>
            <Pill tone="success">{selectedCustomer.points_balance} pts</Pill>
          </View>
        ) : null}

        {customerStatus === 'new' ? (
          <View style={layout.stack} testID="bill-new-customer-form">
            <Notice tone="primary" icon="account-plus-outline">
              New customer. Enter a name to add them.
            </Notice>
            <View style={layout.rowTop}>
              <FormField
                testID="bill-customer-name-input"
                label="Customer name"
                style={layout.flex}
                value={customerNameInput}
                onChangeText={setCustomerNameInput}
                autoCapitalize="words"
                editable={!isCreatingCustomer && !isSubmitting}
              />
              <Button
                testID="bill-create-customer-button"
                mode="contained"
                style={styles.inlineButton}
                loading={isCreatingCustomer}
                disabled={isCreatingCustomer || isSubmitting}
                onPress={handleCreateCustomer}
              >
                Create
              </Button>
            </View>
          </View>
        ) : null}
      </Section>

      {/* Payment & Totals */}
      <Section title="Payment & Summary" icon="wallet-outline">
        <View style={layout.rowTop}>
          <FormField
            testID="bill-discount-input"
            label="Discount"
            prefix="₹"
            style={layout.flex}
            value={discountText}
            onChangeText={setDiscountText}
            placeholder="0"
            keyboardType="decimal-pad"
            editable={!isSubmitting}
          />
          {selectedCustomer && selectedCustomer.points_balance > 0 ? (
            <FormField
              testID="bill-points-input"
              label={`Points (max ${selectedCustomer.points_balance})`}
              style={layout.flex}
              value={pointsText}
              onChangeText={text => setPointsText(sanitizeIntegerInput(text))}
              placeholder="0"
              keyboardType="number-pad"
              editable={!isSubmitting}
            />
          ) : null}
        </View>

        <SegmentedButtons
          value={paymentMethod}
          onValueChange={value => {
            haptics.tap();
            setPaymentMethod(value as PaymentMethod);
          }}
          buttons={PAYMENT_METHODS.map(method => ({
            value: method.key,
            label: method.label,
            icon: method.icon,
            testID: `payment-method-${method.key}`,
          }))}
        />

        {paymentMethod !== 'cash' ? (
          <FormField
            testID="payment-reference-input"
            label="Reference (optional)"
            value={paymentReference}
            onChangeText={setPaymentReference}
            placeholder="UPI / Card transaction ref"
            editable={!isSubmitting}
          />
        ) : null}

        <Divider />
        <InfoRow label="Subtotal" valueTestID="bill-subtotal">
          {formatMoney(subtotal)}
        </InfoRow>
        {discountNum > 0 ? (
          <InfoRow label="Discount" valueColor={colors.danger}>
            -{formatMoney(discountNum)}
          </InfoRow>
        ) : null}
        {pointsNum > 0 ? (
          <InfoRow label="Points Redeemed" valueColor={colors.danger}>
            -{formatMoney(pointsNum)}
          </InfoRow>
        ) : null}
      </Section>
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  headerIcon: { margin: 0 },
  // Lines the button up with the outlined input, whose label adds top space
  inlineButton: { marginTop: 8 },
  emptyCart: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  emptyCartText: { textAlign: 'center', color: colors.textMuted },
  linePrice: { alignItems: 'flex-end' },
  customerFound: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
  },
  checkoutContent: { height: 50 },
  checkoutLabel: { fontSize: 16, fontWeight: '700' },
});
