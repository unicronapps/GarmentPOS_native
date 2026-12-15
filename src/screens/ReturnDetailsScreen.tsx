import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { fetchReturnById } from '../services/returnsService';
import { ReturnRecord } from '../types/billing';
import {
  resolveReturnAmount,
  resolveReturnMethod,
} from '../utils/returnDisplay';

type Props = NativeStackScreenProps<RootStackParamList, 'ReturnDetails'>;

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

export function ReturnDetailsScreen({ navigation, route }: Props) {
  const { returnId, initialReturn, billNo } = route.params;
  const { accessToken, isRestoring } = useAuth();

  const [ret, setRet] = useState<ReturnRecord | null>(initialReturn ?? null);
  const [loading, setLoading] = useState(!initialReturn);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const requestSeqRef = useRef(0);

  const loadReturnDetails = useCallback(async () => {
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    if (!initialReturn) {
      setLoading(true);
    }
    setError(null);
    setNotFound(false);

    try {
      const fetched = await fetchReturnById(returnId, accessToken);
      if (requestSeqRef.current !== seq) {
        return;
      }

      if (!fetched) {
        if (!initialReturn) {
          setRet(null);
          setNotFound(true);
        }
        return;
      }

      setRet(fetched);
    } catch (err) {
      if (requestSeqRef.current !== seq) {
        return;
      }
      if (!initialReturn) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load return details.',
        );
      }
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [returnId, initialReturn, accessToken]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadReturnDetails();
  }, [isRestoring, loadReturnDetails]);

  if (loading && !ret) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="return-details-loading">
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.mutedText}>Loading return details...</Text>
      </SafeAreaView>
    );
  }

  if (error && !ret) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="return-details-error">
        <Text style={styles.errorText}>{error}</Text>
        <Pressable
          testID="return-details-retry"
          style={styles.primaryButton}
          onPress={loadReturnDetails}
        >
          <Text style={styles.primaryButtonText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (notFound || !ret) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="return-details-not-found">
        <Text style={styles.errorText}>Return record not found.</Text>
      </SafeAreaView>
    );
  }

  const method = resolveReturnMethod(ret);
  const totalAmount = resolveReturnAmount(ret);
  const paymentsList = ret.payments ?? (ret.payment ? [ret.payment] : []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <View style={styles.flex}>
              <Text style={styles.title} testID="return-detail-title">
                {billNo ? `Return for Bill #${billNo}` : 'Return Receipt'}
              </Text>
              <Text style={styles.metaText}>{formatDate(ret.created_at)}</Text>
            </View>
            <View
              style={
                method === 'points' ? styles.pointsPill : styles.cashPill
              }
            >
              <Text
                testID="return-detail-total"
                style={
                  method === 'points'
                    ? styles.pointsPillText
                    : styles.cashPillText
                }
              >
                {method === 'points'
                  ? `+${totalAmount} pts`
                  : formatMoney(totalAmount)}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Refund Method</Text>
            <Text style={styles.infoValue} testID="return-detail-method">
              {method === 'points' ? 'Loyalty Points' : 'Cash'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Reason</Text>
            <Text style={styles.infoValue} testID="return-detail-reason">
              {ret.reason || '—'}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Returned Items ({(ret.items ?? []).length})
          </Text>
          {(ret.items ?? []).length === 0 ? (
            <Text style={styles.mutedText}>No item details available.</Text>
          ) : (
            <View style={styles.listGroup}>
              {(ret.items ?? []).map(item => (
                <View
                  key={item.id}
                  testID={`return-detail-item-${item.id}`}
                  style={styles.lineItemRow}
                >
                  <View style={styles.flex}>
                    <Text style={styles.lineItemTitle}>
                      Sale Item {item.sale_item_id.slice(0, 8)}
                    </Text>
                    <Text style={styles.metaText}>Qty: {item.qty}</Text>
                  </View>
                  <Text style={styles.lineItemAmount}>
                    {formatMoney(item.refund_amount)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {paymentsList.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Refund Payments</Text>
            <View style={styles.listGroup}>
              {paymentsList.map(payment => (
                <View key={payment.id} style={styles.infoRow}>
                  <Text style={styles.metaText}>
                    {payment.method.toUpperCase()}
                  </Text>
                  <Text style={styles.infoValue}>
                    {formatMoney(payment.amount)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <Pressable
          testID="return-detail-view-bill"
          style={({ pressed }) => [
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
          onPress={() =>
            navigation.navigate('BillDetails', { saleId: ret.sale_id })
          }
        >
          <Text style={styles.secondaryButtonText}>View Original Bill</Text>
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
  title: {
    fontSize: 19,
    fontWeight: '700',
    color: '#0F172A',
  },
  cashPill: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  cashPillText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#92400E',
  },
  pointsPill: {
    backgroundColor: '#DCFCE7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pointsPillText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#166534',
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
  metaText: {
    fontSize: 12,
    color: '#64748B',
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
});
