import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { WhatsAppIcon } from '../components/common/WhatsAppIcon';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { fetchCustomerById } from '../services/customerService';
import { fetchReturns } from '../services/returnsService';
import { fetchSaleById, loadStoreBarcodeIndex } from '../services/salesService';
import { CustomerRecord, ReturnRecord, SaleRecord } from '../types/billing';
import {
  sendBillViaWhatsApp,
  VariantLabelInfo,
} from '../utils/whatsappBill';
import {
  resolveReturnAmount,
  resolveReturnMethod,
} from '../utils/returnDisplay';

type Props = NativeStackScreenProps<RootStackParamList, 'BillDetails'>;

function formatMoney(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) {
    return '₹0';
  }
  return `₹${num.toFixed(num % 1 === 0 ? 0 : 2)}`;
}

function formatDate(iso: string): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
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
      Alert.alert(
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
      <SafeAreaView style={styles.centeredBox} testID="bill-details-loading">
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.mutedText}>Loading bill details...</Text>
      </SafeAreaView>
    );
  }

  if (error && !sale) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="bill-details-error">
        <Text style={styles.errorText}>{error}</Text>
        <Pressable
          testID="bill-details-retry"
          style={styles.primaryButton}
          onPress={loadBillDetails}
        >
          <Text style={styles.primaryButtonText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (notFound || !sale) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="bill-details-not-found">
        <Text style={styles.errorText}>Bill not found.</Text>
      </SafeAreaView>
    );
  }

  const pointsRedeemed = Number(sale.points_redeemed ?? 0);
  const pointsEarned = Number(sale.points_earned ?? 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header Card */}
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.billNumber} testID="bill-detail-number">
                Bill #{sale.bill_no}
              </Text>
              <Text style={styles.metaText}>{formatDate(sale.created_at)}</Text>
            </View>
            <View style={styles.totalBadge}>
              <Text style={styles.totalBadgeLabel}>Total</Text>
              <Text style={styles.totalBadgeValue} testID="bill-detail-total">
                {formatMoney(sale.total)}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Customer</Text>
            <Text style={styles.infoValue} testID="bill-detail-customer">
              {customerSummary}
            </Text>
          </View>
        </View>

        {/* Line Items */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Items ({(sale.items ?? []).length})
          </Text>

          {(sale.items ?? []).length === 0 ? (
            <Text style={styles.mutedText}>No line item details available.</Text>
          ) : (
            <View style={styles.listGroup}>
              {(sale.items ?? []).map(line => {
                const info = variantMap.get(line.variant_id);
                const label = info
                  ? `${info.productName} (${info.colour} / ${info.size})`
                  : `Variant ${line.variant_id.slice(0, 8)}`;

                return (
                  <View
                    key={line.id}
                    testID={`bill-detail-item-${line.id}`}
                    style={styles.lineItemRow}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.lineItemTitle}>{label}</Text>
                      <Text style={styles.metaText}>
                        {line.qty} × {formatMoney(line.unit_price)}
                      </Text>
                    </View>
                    <Text style={styles.lineItemAmount}>
                      {formatMoney(line.line_total)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Payments & Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment & Summary</Text>

          <View style={styles.listGroup}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Subtotal</Text>
              <Text style={styles.infoValue} testID="bill-detail-subtotal">
                {formatMoney(sale.subtotal)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Discount</Text>
              <Text style={styles.infoValue}>-{formatMoney(sale.discount)}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Tax</Text>
              <Text style={styles.infoValue}>{formatMoney(sale.tax)}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Points Redeemed</Text>
              <Text
                style={[
                  styles.infoValue,
                  pointsRedeemed > 0 && styles.pointsRedeemedValue,
                ]}
                testID="bill-detail-points-redeemed"
              >
                {pointsRedeemed > 0 ? `-${pointsRedeemed} pts` : '0 pts'}
              </Text>
            </View>
            <View style={[styles.infoRow, styles.totalSummaryRow]}>
              <Text style={styles.totalSummaryLabel}>Total Paid</Text>
              <Text style={styles.totalSummaryValue}>
                {formatMoney(sale.total)}
              </Text>
            </View>
          </View>

          {(sale.payments ?? []).length > 0 ? (
            <View style={styles.paymentsBox}>
              <Text style={styles.paymentsTitle}>Payments</Text>
              {(sale.payments ?? []).map(payment => (
                <View key={payment.id} style={styles.infoRow}>
                  <Text style={styles.metaText}>
                    {payment.method.toUpperCase()}
                    {payment.reference ? ` (${payment.reference})` : ''}
                  </Text>
                  <Text style={styles.infoValue}>
                    {formatMoney(payment.amount)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {/* Points Earned (separate card) */}
        <View
          style={[styles.card, styles.pointsEarnedCard]}
          testID="bill-points-earned-card"
        >
          <View style={styles.infoRow}>
            <View style={styles.flex}>
              <Text style={styles.sectionTitle}>Points Earned</Text>
              <Text style={styles.metaText}>
                Loyalty points earned from this bill
              </Text>
            </View>
            <Text
              style={[
                styles.pointsEarnedBadgeText,
                pointsEarned === 0 && styles.pointsZeroText,
              ]}
              testID="bill-detail-points-earned"
            >
              {pointsEarned > 0 ? `+${pointsEarned} pts` : '0 pts'}
            </Text>
          </View>
        </View>

        {/* Past Returns */}
        {pastReturns.length > 0 ? (
          <View style={styles.card} testID="bill-returns-card">
            <Text style={styles.sectionTitle}>
              Returns ({pastReturns.length})
            </Text>
            <View style={styles.listGroup}>
              {pastReturns.map(ret => {
                const resolvedMethod = resolveReturnMethod(ret);
                const resolvedAmount = resolveReturnAmount(ret);

                return (
                  <View key={ret.id} style={styles.returnRow}>
                    <View style={styles.flex}>
                      <Text style={styles.lineItemTitle}>
                        {resolvedMethod === 'points'
                          ? 'Refunded to Loyalty Points'
                          : 'Cash Refund'}
                      </Text>
                      <Text style={styles.metaText}>
                        {ret.reason || 'Returned items'} •{' '}
                        {formatDate(ret.created_at)}
                      </Text>
                    </View>
                    <Text style={styles.returnAmountText}>
                      {resolvedMethod === 'points'
                        ? `+${resolvedAmount} pts`
                        : formatMoney(resolvedAmount)}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* WhatsApp, Return/Exchange & New Bill Actions */}
        <Pressable
          testID="send-whatsapp-button"
          disabled={isSendingWhatsApp}
          style={({ pressed }) => [
            styles.whatsappButton,
            pressed && styles.pressed,
            isSendingWhatsApp && styles.disabled,
          ]}
          onPress={handleSendWhatsApp}
        >
          <WhatsAppIcon size={22} />
          <Text style={styles.whatsappButtonText}>
            {isSendingWhatsApp ? 'Opening WhatsApp...' : 'Send on WhatsApp'}
          </Text>
        </Pressable>

        <Pressable
          testID="bill-return-button"
          style={({ pressed }) => [
            styles.returnButton,
            pressed && styles.pressed,
          ]}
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
          <Text style={styles.returnButtonText}>Return / Exchange Items</Text>
        </Pressable>

        <Pressable
          testID="bill-details-new-bill-button"
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
          onPress={() => navigation.replace('CreateBill')}
        >
          <Text style={styles.secondaryButtonText}>+ New Bill</Text>
        </Pressable>
      </ScrollView>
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
    paddingBottom: 32,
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  billNumber: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  totalBadge: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
  totalBadgeLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1E40AF',
  },
  totalBadgeValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  listGroup: {
    gap: 8,
  },
  lineItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  lineItemTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  lineItemAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  infoLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
  totalSummaryRow: {
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    paddingTop: 8,
    marginTop: 4,
  },
  totalSummaryLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  totalSummaryValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  pointsRedeemedValue: {
    color: '#B45309',
  },
  pointsEarnedCard: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  pointsEarnedBadgeText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#15803D',
  },
  pointsZeroText: {
    color: '#64748B',
  },
  paymentsBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  paymentsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
  },
  whatsappButton: {
    backgroundColor: '#25D366',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  whatsappButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 11,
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
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#1D4ED8',
    fontSize: 15,
    fontWeight: '700',
  },
  returnButton: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  returnButtonText: {
    color: '#92400E',
    fontSize: 15,
    fontWeight: '700',
  },
  returnRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  returnAmountText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400E',
  },
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F1F5F9',
    gap: 12,
  },
  mutedText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#B91C1C',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.6,
  },
});
