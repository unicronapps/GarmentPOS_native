import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { fetchReturns } from '../services/returnsService';
import { fetchSales } from '../services/salesService';
import { ReturnRecord, SaleRecord } from '../types/billing';
import {
  resolveReturnAmount,
  resolveReturnMethod,
} from '../utils/returnDisplay';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Returns'>,
  NativeStackScreenProps<RootStackParamList>
>;

function formatMoney(value: number): string {
  return `₹${value.toFixed(value % 1 === 0 ? 0 : 2)}`;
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

export function ReturnsScreen({ navigation }: Props) {
  const { tenant, accessToken, isRestoring } = useAuth();

  const [returnsList, setReturnsList] = useState<ReturnRecord[]>([]);
  const [salesById, setSalesById] = useState<Record<string, SaleRecord>>({});
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [returnsData, salesData] = await Promise.all([
        fetchReturns({ storeId: tenant?.storeId }, accessToken),
        fetchSales(tenant?.storeId, undefined, accessToken).catch(
          () => [] as SaleRecord[],
        ),
      ]);

      const saleMap: Record<string, SaleRecord> = {};
      for (const sale of salesData) {
        saleMap[sale.id] = sale;
      }

      setSalesById(saleMap);
      setReturnsList(returnsData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load returns.',
      );
    } finally {
      setLoading(false);
    }
  }, [tenant?.storeId, accessToken]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadReturns();
  }, [isRestoring, loadReturns]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isRestoring) {
        loadReturns();
      }
    });
    return unsubscribe;
  }, [navigation, isRestoring, loadReturns]);

  const filteredReturns = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) {
      return returnsList;
    }
    return returnsList.filter(ret => {
      const sale = salesById[ret.sale_id];
      const method = resolveReturnMethod(ret);
      return (
        (sale ? String(sale.bill_no) : '').toLowerCase().includes(q) ||
        (ret.reason ?? '').toLowerCase().includes(q) ||
        method.toLowerCase().includes(q) ||
        ret.id.toLowerCase().includes(q)
      );
    });
  }, [returnsList, searchText, salesById]);

  const totalRefunded = useMemo(
    () =>
      filteredReturns.reduce((sum, ret) => sum + resolveReturnAmount(ret), 0),
    [filteredReturns],
  );

  return (
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <View style={styles.flex}>
            <Text style={styles.title} testID="returns-screen-title">
              All Returns
            </Text>
            <Text style={styles.subtitle}>
              {filteredReturns.length} return(s) • Total{' '}
              <Text testID="returns-total-amount">
                {formatMoney(totalRefunded)}
              </Text>
            </Text>
          </View>
        </View>

        <TextInput
          testID="returns-search-input"
          style={styles.searchInput}
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search by bill #, reason, or cash / points"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
        />
      </View>

      {loading && returnsList.length === 0 ? (
        <View style={styles.centeredBox} testID="returns-loading">
          <ActivityIndicator size="large" color="#1D4ED8" />
          <Text style={styles.mutedText}>Loading returns...</Text>
        </View>
      ) : error && returnsList.length === 0 ? (
        <View style={styles.centeredBox} testID="returns-error">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            testID="returns-retry-button"
            style={styles.secondaryButton}
            onPress={loadReturns}
          >
            <Text style={styles.secondaryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredReturns}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={loading}
          onRefresh={loadReturns}
          ListEmptyComponent={
            <View style={styles.centeredBox} testID="returns-empty">
              <Text style={styles.mutedText}>No returns recorded yet.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const sale = salesById[item.sale_id];
            const method = resolveReturnMethod(item);
            const amount = resolveReturnAmount(item);
            const billLabel = sale
              ? `Bill #${sale.bill_no}`
              : `Sale ${item.sale_id.slice(0, 8)}`;

            return (
              <Pressable
                testID={`return-row-${item.id}`}
                style={({ pressed }) => [
                  styles.returnCard,
                  pressed && styles.pressed,
                ]}
                onPress={() =>
                  navigation.navigate('ReturnDetails', {
                    returnId: item.id,
                    initialReturn: item,
                    billNo: sale?.bill_no,
                  })
                }
              >
                <View style={styles.returnTopRow}>
                  <Text style={styles.billLabel}>{billLabel}</Text>
                  <Text
                    testID={`return-row-amount-${item.id}`}
                    style={
                      method === 'points'
                        ? styles.pointsBadge
                        : styles.cashBadge
                    }
                  >
                    {method === 'points'
                      ? `+${amount} pts`
                      : formatMoney(amount)}
                  </Text>
                </View>

                <View style={styles.returnMetaRow}>
                  <Text style={styles.reasonText} numberOfLines={1}>
                    {method === 'points' ? 'Loyalty Points' : 'Cash Refund'}
                    {item.reason ? ` • ${item.reason}` : ''}
                  </Text>
                  <Text style={styles.metaText}>
                    {formatDate(item.created_at)}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    gap: 12,
    backgroundColor: '#F1F5F9',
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
    gap: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  secondaryButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '600',
  },
  listContent: {
    gap: 10,
    paddingBottom: 24,
    flexGrow: 1,
  },
  returnCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  returnTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  billLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  cashBadge: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  pointsBadge: {
    fontSize: 14,
    fontWeight: '700',
    color: '#166534',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  returnMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  reasonText: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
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
  pressed: {
    opacity: 0.85,
  },
});
