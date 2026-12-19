import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import { Pill, RowCard, SearchField, StateView } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { fetchReturns } from '../services/returnsService';
import { fetchSales } from '../services/salesService';
import { layout } from '../theme/layout';
import { ReturnRecord, SaleRecord } from '../types/billing';
import { formatDate, formatMoney } from '../utils/format';
import {
  resolveReturnAmount,
  resolveReturnMethod,
} from '../utils/returnDisplay';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Returns'>,
  NativeStackScreenProps<RootStackParamList>
>;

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
    <View style={layout.screen}>
      <View style={layout.header}>
        <View>
          <Text
            variant="titleLarge"
            style={layout.bold}
            testID="returns-screen-title"
          >
            All Returns
          </Text>
          <Text variant="bodyMedium" style={layout.secondary}>
            {filteredReturns.length} return(s) • Total{' '}
            <Text style={layout.amount} testID="returns-total-amount">
              {formatMoney(totalRefunded)}
            </Text>
          </Text>
        </View>
        <SearchField
          testID="returns-search-input"
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search bill #, reason, cash or points"
        />
      </View>

      {loading && returnsList.length === 0 ? (
        <StateView
          loading
          testID="returns-loading"
          message="Loading returns..."
        />
      ) : error && returnsList.length === 0 ? (
        <StateView
          testID="returns-error"
          tone="danger"
          icon="cloud-alert-outline"
          message={error}
          actionTestID="returns-retry-button"
          onRetry={loadReturns}
        />
      ) : (
        <FlatList
          data={filteredReturns}
          keyExtractor={item => item.id}
          contentContainerStyle={layout.listContent}
          keyboardShouldPersistTaps="handled"
          refreshing={loading}
          onRefresh={loadReturns}
          ListEmptyComponent={
            <StateView
              testID="returns-empty"
              icon="swap-horizontal"
              message="No returns recorded yet."
            />
          }
          renderItem={({ item }) => {
            const sale = salesById[item.sale_id];
            const method = resolveReturnMethod(item);
            const amount = resolveReturnAmount(item);
            const isPoints = method === 'points';
            const billLabel = sale
              ? `Bill #${sale.bill_no}`
              : `Sale ${item.sale_id.slice(0, 8)}`;

            return (
              <RowCard
                testID={`return-row-${item.id}`}
                icon={isPoints ? 'star-circle-outline' : 'cash-refund'}
                tone={isPoints ? 'success' : 'warning'}
                onPress={() =>
                  navigation.navigate('ReturnDetails', {
                    returnId: item.id,
                    initialReturn: item,
                    billNo: sale?.bill_no,
                  })
                }
                right={
                  <Pill
                    tone={isPoints ? 'success' : 'warning'}
                    testID={`return-row-amount-${item.id}`}
                  >
                    {isPoints ? `+${amount} pts` : formatMoney(amount)}
                  </Pill>
                }
              >
                <Text variant="titleSmall" style={layout.bold}>
                  {billLabel}
                </Text>
                <Text
                  variant="bodyMedium"
                  style={layout.secondary}
                  numberOfLines={1}
                >
                  {isPoints ? 'Loyalty Points' : 'Cash Refund'}
                  {item.reason ? ` • ${item.reason}` : ''}
                </Text>
                <Text variant="bodySmall" style={layout.muted}>
                  {formatDate(item.created_at)}
                </Text>
              </RowCard>
            );
          }}
        />
      )}
    </View>
  );
}
