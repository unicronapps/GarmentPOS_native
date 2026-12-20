import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Divider, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WhatsAppIcon } from '../components/common/WhatsAppIcon';
import {
  IconBubble,
  InfoRow,
  Pill,
  Section,
  StateView,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePrintBill } from '../hooks/usePrintBill';
import { RootStackParamList } from '../navigation/types';
import { fetchCustomerById } from '../services/customerService';
import { fetchReturns } from '../services/returnsService';
import { fetchSaleById, loadStoreBarcodeIndex } from '../services/salesService';
import { colors } from '../theme';
import { layout } from '../theme/layout';
import { CustomerRecord, ReturnRecord, SaleRecord } from '../types/billing';
import { notifyError } from '../utils/feedback';
import { formatDate, formatMoney } from '../utils/format';
import { saleItemName } from '../utils/saleItem';
import { sendBillViaWhatsApp, VariantLabelInfo } from '../utils/whatsappBill';
import {
  resolveReturnAmount,
  resolveReturnMethod,
} from '../utils/returnDisplay';

type Props = NativeStackScreenProps<RootStackParamList, 'BillDetails'>;

function renderWhatsAppIcon({ size, color }: { size: number; color: string }) {
  return <WhatsAppIcon size={size} color={color} />;
}

export function BillDetailsScreen({ navigation, route }: Props) {
  const {
    saleId,
    initialSale,
    customer: initialCustomer,
    variantLabels,
  } = route.params;
  const { tenant, accessToken, isRestoring } = useAuth();

  const [sale, setSale] = useState<SaleRecord | null>(initialSale ?? null);
  const [customer, setCustomer] = useState<CustomerRecord | null>(
    initialCustomer ?? null,
  );
  const [variantMap, setVariantMap] = useState<Map<string, VariantLabelInfo>>(
    () => {
      const map = new Map<string, VariantLabelInfo>();
      if (variantLabels) {
        Object.entries(variantLabels).forEach(([variantId, info]) => {
          map.set(variantId, info);
        });
      }
      return map;
    },
  );
  const [loading, setLoading] = useState(!initialSale);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [pastReturns, setPastReturns] = useState<ReturnRecord[]>([]);
  const [isSendingWhatsApp, setIsSendingWhatsApp] = useState(false);
  const { isPrinting, print } = usePrintBill(() =>
    navigation.navigate('Printers'),
  );

  const requestSeqRef = useRef(0);
  const hasFocusedOnceRef = useRef(false);

  const loadBillDetails = useCallback(async () => {
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    if (!initialSale) {
      setLoading(true);
    }
    setError(null);
    setNotFound(false);

    try {
      const fetchedSale = await fetchSaleById(saleId, accessToken);
      if (requestSeqRef.current !== seq) {
        return;
      }

      if (!fetchedSale) {
        if (!initialSale) {
          setSale(null);
          setNotFound(true);
        }
        return;
      }

      setSale(fetchedSale);

      fetchReturns({ storeId: tenant?.storeId, saleId }, accessToken)
        .then(returnsList => {
          if (requestSeqRef.current === seq) {
            setPastReturns(returnsList);
          }
        })
        .catch(() => {});

      if (fetchedSale.customer_id && !initialCustomer) {
        fetchCustomerById(fetchedSale.customer_id, accessToken)
          .then(cust => {
            if (requestSeqRef.current === seq && cust) {
              setCustomer(cust);
            }
          })
          .catch(() => {});
      }

      if (!variantLabels) {
        loadStoreBarcodeIndex(tenant?.storeId, accessToken)
          .then(index => {
            if (requestSeqRef.current !== seq) {
              return;
            }
            const resolved = new Map<string, VariantLabelInfo>();
            for (const item of index.values()) {
              resolved.set(item.variantId, {
                productName: item.productName,
                colour: item.colour,
                size: item.size,
              });
            }
            if (resolved.size > 0) {
              setVariantMap(resolved);
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      if (requestSeqRef.current !== seq) {
        return;
      }
      if (!initialSale) {
        setError(
          err instanceof Error ? err.message : 'Unable to load bill details.',
        );
      }
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [
    saleId,
    initialSale,
    initialCustomer,
    variantLabels,
    tenant?.storeId,
    accessToken,
  ]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadBillDetails();
  }, [isRestoring, loadBillDetails]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }
      if (!isRestoring) {
        loadBillDetails();
      }
    });
    return unsubscribe;
  }, [navigation, isRestoring, loadBillDetails]);

  const customerSummary = useMemo(() => {
    if (customer) {
      return customer.name
        ? `${customer.name} (${customer.phone})`
        : customer.phone;
    }
    if (sale?.customer_id) {
      return 'Customer';
    }
    return 'Walk-in Customer';
  }, [customer, sale?.customer_id]);

  const handleSendWhatsApp = async () => {
    if (!sale || isSendingWhatsApp) {
      return;
    }
    setIsSendingWhatsApp(true);
    try {
      await sendBillViaWhatsApp({
        storeName: tenant?.storeName,
        sale,
        customer,
        variantMap,
      });
    } catch (err) {
      notifyError(
        'WhatsApp Share Failed',
        err instanceof Error
          ? err.message
          : 'Unable to open WhatsApp on this device.',
      );
    } finally {
      setIsSendingWhatsApp(false);
    }
  };

  if (loading && !sale) {
    return (
      <StateView
        loading
        testID="bill-details-loading"
        message="Loading bill details..."
      />
    );
  }

  if (error && !sale) {
    return (
      <StateView
        testID="bill-details-error"
        tone="danger"
        icon="cloud-alert-outline"
        message={error}
        actionTestID="bill-details-retry"
        onRetry={loadBillDetails}
      />
    );
  }

  if (notFound || !sale) {
    return (
      <StateView
        testID="bill-details-not-found"
        icon="receipt-text-remove-outline"
        message="Bill not found."
      />
    );
  }

  const pointsRedeemed = Number(sale.points_redeemed ?? 0);
  const pointsEarned = Number(sale.points_earned ?? 0);
  const items = sale.items ?? [];
  const payments = sale.payments ?? [];

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={layout.scrollContent}>
        {/* Header Card */}
        <Section>
          <View style={layout.rowBetween}>
            <View style={layout.flex}>
              <Text
                variant="titleLarge"
                style={layout.bold}
                testID="bill-detail-number"
              >
                Bill #{sale.bill_no}
              </Text>
              <Text variant="bodySmall" style={layout.muted}>
                {formatDate(sale.created_at)}
              </Text>
            </View>
            <Text
              variant="headlineSmall"
              style={styles.total}
              testID="bill-detail-total"
            >
              {formatMoney(sale.total)}
            </Text>
          </View>
          <Divider />
          <InfoRow label="Customer" valueTestID="bill-detail-customer">
            {customerSummary}
          </InfoRow>
        </Section>

        {/* Line Items */}
        <Section title={`Items (${items.length})`} icon="tshirt-crew-outline">
          {items.length === 0 ? (
            <Text variant="bodyMedium" style={layout.muted}>
              No line item details available.
            </Text>
          ) : (
            items.map((line, index) => {
              const info = variantMap.get(line.variant_id ?? '');
              const label = info
                ? `${info.productName} (${info.colour} / ${info.size})`
                : saleItemName(line, undefined, index);

              return (
                <View
                  key={line.id}
                  testID={`bill-detail-item-${line.id}`}
                  style={layout.stack}
                >
                  {index > 0 ? <Divider /> : null}
                  <View style={layout.rowBetween}>
                    <View style={layout.flex}>
                      <Text variant="titleSmall">{label}</Text>
                      <Text variant="bodySmall" style={layout.muted}>
                        {line.qty} × {formatMoney(line.unit_price)}
                      </Text>
                    </View>
                    <Text variant="titleSmall" style={layout.amount}>
                      {formatMoney(line.line_total)}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </Section>

        {/* Payments & Summary */}
        <Section title="Payment & Summary" icon="wallet-outline">
          <View style={layout.stack}>
            <InfoRow label="Subtotal" valueTestID="bill-detail-subtotal">
              {formatMoney(sale.subtotal)}
            </InfoRow>
            <InfoRow label="Discount">-{formatMoney(sale.discount)}</InfoRow>
            <InfoRow label="Tax">{formatMoney(sale.tax)}</InfoRow>
            <InfoRow
              label="Points Redeemed"
              valueTestID="bill-detail-points-redeemed"
              valueColor={pointsRedeemed > 0 ? colors.danger : undefined}
            >
              {pointsRedeemed > 0 ? `-${pointsRedeemed} pts` : '0 pts'}
            </InfoRow>
          </View>
          <Divider />
          <InfoRow label="Total Paid" emphasis>
            {formatMoney(sale.total)}
          </InfoRow>

          {payments.length > 0 ? (
            <View style={styles.payments}>
              {payments.map(payment => (
                <InfoRow
                  key={payment.id}
                  label={`${payment.method.toUpperCase()}${
                    payment.reference ? ` (${payment.reference})` : ''
                  }`}
                >
                  {formatMoney(payment.amount)}
                </InfoRow>
              ))}
            </View>
          ) : null}
        </Section>

        {/* Points Earned (separate card) */}
        <Section testID="bill-points-earned-card">
          <View style={layout.row}>
            <IconBubble icon="star-circle-outline" tone="success" />
            <View style={layout.flex}>
              <Text variant="titleSmall" style={layout.bold}>
                Points Earned
              </Text>
              <Text variant="bodySmall" style={layout.muted}>
                Loyalty points earned from this bill
              </Text>
            </View>
            <Pill
              tone={pointsEarned > 0 ? 'success' : 'neutral'}
              testID="bill-detail-points-earned"
            >
              {pointsEarned > 0 ? `+${pointsEarned} pts` : '0 pts'}
            </Pill>
          </View>
        </Section>

        {/* Past Returns */}
        {pastReturns.length > 0 ? (
          <Section
            title={`Returns (${pastReturns.length})`}
            icon="swap-horizontal"
            testID="bill-returns-card"
          >
            {pastReturns.map(ret => {
              const isPoints = resolveReturnMethod(ret) === 'points';
              const resolvedAmount = resolveReturnAmount(ret);

              return (
                <View key={ret.id} style={layout.rowBetween}>
                  <View style={layout.flex}>
                    <Text variant="titleSmall">
                      {isPoints ? 'Refunded to Loyalty Points' : 'Cash Refund'}
                    </Text>
                    <Text variant="bodySmall" style={layout.muted}>
                      {ret.reason || 'Returned items'} •{' '}
                      {formatDate(ret.created_at)}
                    </Text>
                  </View>
                  <Pill tone={isPoints ? 'success' : 'warning'}>
                    {isPoints
                      ? `+${resolvedAmount} pts`
                      : formatMoney(resolvedAmount)}
                  </Pill>
                </View>
              );
            })}
          </Section>
        ) : null}

        {/* Print, WhatsApp, Return/Exchange & New Bill Actions */}
        <Button
          testID="print-bill-button"
          mode="contained"
          icon="printer-outline"
          contentStyle={styles.buttonContent}
          loading={isPrinting}
          disabled={isPrinting}
          onPress={() =>
            print({
              sale,
              customer,
              variantLabels: Object.fromEntries(variantMap),
            })
          }
        >
          {isPrinting ? 'Printing...' : 'Print bill'}
        </Button>
        <Button
          testID="send-whatsapp-button"
          mode="contained"
          icon={renderWhatsAppIcon}
          buttonColor={colors.whatsapp}
          contentStyle={styles.buttonContent}
          disabled={isSendingWhatsApp}
          onPress={handleSendWhatsApp}
        >
          {isSendingWhatsApp ? 'Opening WhatsApp...' : 'Send on WhatsApp'}
        </Button>

        <View style={layout.row}>
          <Button
            testID="bill-return-button"
            mode="outlined"
            icon="swap-horizontal"
            compact
            style={layout.flex}
            onPress={() => {
              const serializableLabels: Record<string, VariantLabelInfo> = {};
              variantMap.forEach((info, variantId) => {
                serializableLabels[variantId] = info;
              });
              navigation.navigate('ReturnItems', {
                saleId: sale.id,
                initialSale: sale,
                customer,
                variantLabels: serializableLabels,
              });
            }}
          >
            Return / Exchange
          </Button>
          <Button
            testID="bill-details-new-bill-button"
            mode="contained-tonal"
            icon="plus"
            compact
            style={layout.flex}
            onPress={() => navigation.replace('CreateBill')}
          >
            New Bill
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  total: { ...layout.amount, color: colors.primary },
  payments: {
    gap: 6,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.surfaceMuted,
  },
  buttonContent: { height: 48 },
});
