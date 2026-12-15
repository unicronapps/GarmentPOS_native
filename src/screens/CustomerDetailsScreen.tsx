import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import {
  fetchCustomerById,
  fetchCustomerLoyaltyEntries,
} from '../services/customerService';
import { fetchSales } from '../services/salesService';
import {
  CustomerRecord,
  LoyaltyEntryRecord,
  SaleRecord,
} from '../types/billing';

type Props = NativeStackScreenProps<RootStackParamList, 'CustomerDetails'>;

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

function formatMoney(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) {
    return '₹0';
  }
  return `₹${num.toFixed(num % 1 === 0 ? 0 : 2)}`;
}

export function CustomerDetailsScreen({ navigation, route }: Props) {
  const { customerId, customerName } = route.params;
  const { tenant, accessToken, isRestoring } = useAuth();

  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [loyaltyEntries, setLoyaltyEntries] = useState<LoyaltyEntryRecord[]>(
    [],
  );
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'loyalty' | 'bills'>('loyalty');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  const loadCustomerData = useCallback(async () => {
    requestSeqRef.current += 1;
    const seq = requestSeqRef.current;

    setLoading(true);
    setError(null);

    try {
      const [customerData, entriesData, salesData] = await Promise.all([
        fetchCustomerById(customerId, accessToken),
        fetchCustomerLoyaltyEntries(customerId, accessToken),
        fetchSales(tenant?.storeId, customerId, accessToken),
      ]);

      if (requestSeqRef.current !== seq) {
        return;
      }

      setCustomer(customerData);
      setLoyaltyEntries(entriesData);
      setSales(salesData);
    } catch (err) {
      if (requestSeqRef.current !== seq) {
        return;
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load customer loyalty details.',
      );
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [customerId, tenant?.storeId, accessToken]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadCustomerData();
  }, [isRestoring, loadCustomerData]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isRestoring) {
        loadCustomerData();
      }
    });
    return unsubscribe;
  }, [navigation, isRestoring, loadCustomerData]);

  const { totalEarned, totalRedeemed } = useMemo(() => {
    let earned = 0;
    let redeemed = 0;
    for (const entry of loyaltyEntries) {
      if (entry.points > 0) {
        earned += entry.points;
      } else if (entry.points < 0) {
        redeemed += Math.abs(entry.points);
      }
    }
    return { totalEarned: earned, totalRedeemed: redeemed };
  }, [loyaltyEntries]);

  const displayName =
    customer?.name || customerName || 'Unnamed Customer';

  if (loading && !customer && loyaltyEntries.length === 0) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="customer-detail-loading">
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.mutedText}>Loading customer details...</Text>
      </SafeAreaView>
    );
  }

  if (error && !customer && loyaltyEntries.length === 0) {
    return (
      <SafeAreaView style={styles.centeredBox} testID="customer-detail-error">
        <Text style={styles.errorText}>{error}</Text>
        <Pressable
          testID="customer-detail-retry"
          style={styles.retryButton}
          onPress={loadCustomerData}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        <View style={styles.headerCard}>
          <View style={styles.headerTopRow}>
            <View style={styles.flex}>
              <Text style={styles.nameText} testID="customer-detail-name">
                {displayName}
              </Text>
              {customer?.phone ? (
                <Text style={styles.phoneText} testID="customer-detail-phone">
                  {customer.phone}
                </Text>
              ) : null}
            </View>

            <View style={styles.balanceBox}>
              <Text style={styles.balanceLabel}>Stored Points</Text>
              <Text
                style={styles.balanceValue}
                testID="customer-detail-points-balance"
              >
                {customer?.points_balance ?? 0} pts
              </Text>
            </View>
          </View>

          <View style={styles.summaryRow}>
            <View style={[styles.summaryPill, styles.earnedPill]}>
              <Text style={styles.earnedLabel}>Earned</Text>
              <Text
                style={styles.earnedValue}
                testID="customer-detail-total-earned"
              >
                +{totalEarned}
              </Text>
            </View>
            <View style={[styles.summaryPill, styles.redeemedPill]}>
              <Text style={styles.redeemedLabel}>Redeemed</Text>
              <Text
                style={styles.redeemedValue}
                testID="customer-detail-total-redeemed"
              >
                -{totalRedeemed}
              </Text>
            </View>
            <View style={styles.summaryPill}>
              <Text style={styles.billsLabel}>Bills</Text>
              <Text style={styles.billsValue} testID="customer-detail-bills-count">
                {sales.length}
              </Text>
            </View>
          </View>

          <View style={styles.tabsRow}>
            <Pressable
              testID="customer-tab-loyalty"
              onPress={() => setActiveTab('loyalty')}
              style={[
                styles.tabButton,
                activeTab === 'loyalty' && styles.tabButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.tabButtonText,
                  activeTab === 'loyalty' && styles.tabButtonTextActive,
                ]}
              >
                Loyalty Transactions ({loyaltyEntries.length})
              </Text>
            </Pressable>
            <Pressable
              testID="customer-tab-bills"
              onPress={() => setActiveTab('bills')}
              style={[
                styles.tabButton,
                activeTab === 'bills' && styles.tabButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.tabButtonText,
                  activeTab === 'bills' && styles.tabButtonTextActive,
                ]}
              >
                Bills ({sales.length})
              </Text>
            </Pressable>
          </View>
        </View>

        {activeTab === 'loyalty' ? (
          <FlatList
            data={loyaltyEntries}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            refreshing={loading}
            onRefresh={loadCustomerData}
            ListEmptyComponent={
              <View
                style={styles.centeredBox}
                testID="customer-loyalty-empty"
              >
                <Text style={styles.mutedText}>
                  No loyalty point transactions yet.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isEarned = item.points > 0;
              const formattedPoints = isEarned
                ? `+${item.points}`
                : String(item.points);

              return (
                <View
                  style={styles.entryCard}
                  testID={`loyalty-entry-${item.id}`}
                >
                  <View style={styles.entryTopRow}>
                    <View style={styles.entryLeft}>
                      <View
                        style={[
                          styles.typeBadge,
                          isEarned ? styles.earnedPill : styles.redeemedPill,
                        ]}
                      >
                        <Text
                          style={
                            isEarned
                              ? styles.earnedBadgeText
                              : styles.redeemedBadgeText
                          }
                        >
                          {isEarned ? 'Earned' : 'Redeemed'}
                        </Text>
                      </View>
                      <Text style={styles.billRefText}>
                        {item.bill_no
                          ? `Bill #${item.bill_no}`
                          : item.return_id
                            ? 'Return Adjustment'
                            : 'Loyalty Entry'}
                      </Text>
                    </View>
                    <Text
                      testID={`loyalty-entry-points-${item.id}`}
                      style={[
                        styles.pointsDelta,
                        isEarned ? styles.pointsPositive : styles.pointsNegative,
                      ]}
                    >
                      {formattedPoints} pts
                    </Text>
                  </View>

                  <Text style={styles.metaText}>
                    {formatDate(item.created_at)}
                  </Text>
                </View>
              );
            }}
          />
        ) : (
          <FlatList
            data={sales}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.listContent}
            refreshing={loading}
            onRefresh={loadCustomerData}
            ListEmptyComponent={
              <View style={styles.centeredBox} testID="customer-bills-empty">
                <Text style={styles.mutedText}>
                  No bills recorded for this customer yet.
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                testID={`customer-sale-row-${item.id}`}
                style={styles.entryCard}
                onPress={() =>
                  navigation.navigate('BillDetails', {
                    saleId: item.id,
                    initialSale: item,
                    customer,
                  })
                }
              >
                <View style={styles.entryTopRow}>
                  <Text style={styles.billRefText}>Bill #{item.bill_no}</Text>
                  <Text style={styles.saleTotal}>
                    {formatMoney(item.total)}
                  </Text>
                </View>
                <Text style={styles.metaText}>
                  {formatDate(item.created_at)}
                </Text>
              </Pressable>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F1F5F9',
  },
  container: {
    flex: 1,
    padding: 16,
    gap: 12,
  },
  flex: {
    flex: 1,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  nameText: {
    fontSize: 19,
    fontWeight: '700',
    color: '#0F172A',
  },
  phoneText: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  balanceBox: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  balanceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#166534',
  },
  balanceValue: {
    fontSize: 17,
    fontWeight: '700',
    color: '#166534',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
  },
  summaryPill: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
  },
  earnedPill: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  redeemedPill: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  earnedLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#166534',
  },
  earnedValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#166534',
  },
  redeemedLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#991B1B',
  },
  redeemedValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#B91C1C',
  },
  billsLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  billsValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  tabButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  tabButtonTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    gap: 10,
    paddingBottom: 24,
    flexGrow: 1,
  },
  entryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  entryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  entryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  earnedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
  },
  redeemedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B91C1C',
  },
  billRefText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  pointsDelta: {
    fontSize: 15,
    fontWeight: '700',
  },
  pointsPositive: {
    color: '#16A34A',
  },
  pointsNegative: {
    color: '#DC2626',
  },
  saleTotal: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
  },
  centeredBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 10,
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
  retryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
