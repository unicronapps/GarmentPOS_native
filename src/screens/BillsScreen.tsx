import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SectionList, StyleSheet, View } from 'react-native';
import { FAB, Text } from 'react-native-paper';
import {
  DateRangeChips,
  DayHeader,
  RowCard,
  SearchField,
  StateView,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { fetchCustomers } from '../services/customerService';
import { fetchSales } from '../services/salesService';
import { colors } from '../theme';
import { layout } from '../theme/layout';
import { CustomerRecord, SaleRecord } from '../types/billing';
import { DateRange, formatTime, groupByDay, isInRange } from '../utils/dates';
import { formatMoney } from '../utils/format';

interface BillsScreenProps {
  navigation: {
    addListener: (event: 'focus', callback: () => void) => () => void;
    navigate: <RouteName extends 'CreateBill' | 'BillDetails'>(
      screen: RouteName,
      ...args: undefined extends RootStackParamList[RouteName]
        ? [params?: RootStackParamList[RouteName]]
        : [params: RootStackParamList[RouteName]]
    ) => void;
  };
  route: {
    name?: string;
    params?: {
      customerId?: string;
      customerName?: string;
    };
  };
}

function sumTotals(sales: SaleRecord[]): number {
  return sales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0);
}

export function BillsScreen({ navigation, route }: BillsScreenProps) {
  // The tab bar already has New Bill; only the customer's bill list needs it
  const showNewBillButton = route.name !== 'Bills';
  const { tenant, accessToken, isRestoring } = useAuth();
  const customerId = route.params?.customerId;
  const customerName = route.params?.customerName;

  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [customersById, setCustomersById] = useState<
    Record<string, CustomerRecord>
  >({});
  const [searchText, setSearchText] = useState('');
  const [range, setRange] = useState<DateRange>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [salesList, customerList] = await Promise.all([
        fetchSales(tenant?.storeId, customerId, accessToken),
        fetchCustomers(tenant?.storeId, accessToken).catch(
          () => [] as CustomerRecord[],
        ),
      ]);

      const customerMap: Record<string, CustomerRecord> = {};
      for (const customer of customerList) {
        customerMap[customer.id] = customer;
      }

      setCustomersById(customerMap);
      setSales(salesList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load bills.');
    } finally {
      setLoading(false);
    }
  }, [tenant?.storeId, customerId, accessToken]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadBills();
  }, [isRestoring, loadBills]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isRestoring) {
        loadBills();
      }
    });
    return unsubscribe;
  }, [navigation, isRestoring, loadBills]);

  const filteredSales = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return sales.filter(sale => {
      if (!isInRange(sale.created_at, range)) {
        return false;
      }
      if (!q) {
        return true;
      }
      const cust = sale.customer_id
        ? customersById[sale.customer_id]
        : undefined;
      return (
        String(sale.bill_no).toLowerCase().includes(q) ||
        (cust?.name ?? '').toLowerCase().includes(q) ||
        (cust?.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [sales, searchText, range, customersById]);

  const sections = useMemo(() => groupByDay(filteredSales), [filteredSales]);

  const handleOpenSale = (sale: SaleRecord) => {
    const customer = sale.customer_id
      ? customersById[sale.customer_id] ?? null
      : null;
    navigation.navigate('BillDetails', {
      saleId: sale.id,
      initialSale: sale,
      customer,
    });
  };

  return (
    <View style={layout.screen}>
      <View style={layout.header}>
        <SearchField
          testID="bills-search-input"
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Bill number, name or phone"
        />
        <DateRangeChips
          testIDPrefix="bills"
          value={range}
          onChange={setRange}
        />
        <View>
          {customerName ? (
            <Text
              variant="titleMedium"
              style={layout.bold}
              testID="bills-screen-title"
            >
              {customerName}
            </Text>
          ) : null}
          <View style={layout.rowBetween}>
            <Text
              variant="headlineSmall"
              style={styles.total}
              testID="bills-total-amount"
            >
              {formatMoney(sumTotals(filteredSales))}
            </Text>
            <Text variant="titleSmall" style={layout.secondary}>
              {filteredSales.length}{' '}
              {filteredSales.length === 1 ? 'bill' : 'bills'}
            </Text>
          </View>
        </View>
      </View>

      {loading && sales.length === 0 ? (
        <StateView loading testID="bills-loading" message="Loading bills..." />
      ) : error && sales.length === 0 ? (
        <StateView
          testID="bills-error"
          tone="danger"
          icon="cloud-alert-outline"
          message={error}
          actionTestID="bills-retry-button"
          onRetry={loadBills}
        />
      ) : (
        <SectionList
          sections={sections}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <DayHeader
              title={section.title}
              total={formatMoney(sumTotals(section.data))}
            />
          )}
          keyExtractor={item => item.id}
          contentContainerStyle={[
            layout.listContent,
            showNewBillButton && styles.listWithFab,
          ]}
          keyboardShouldPersistTaps="handled"
          refreshing={loading}
          onRefresh={loadBills}
          ListEmptyComponent={
            <StateView
              testID="bills-empty"
              icon="receipt-text-outline"
              message={
                sales.length > 0
                  ? 'No bills match. Try another search or date.'
                  : 'No bills yet. Tap New Bill to make the first one.'
              }
            />
          }
          renderItem={({ item }) => {
            const customer = item.customer_id
              ? customersById[item.customer_id]
              : undefined;
            const customerLabel = customer
              ? customer.name || customer.phone
              : item.customer_id
              ? 'Customer'
              : 'Walk-in customer';
            const discount = Number(item.discount ?? 0);

            return (
              <RowCard
                testID={`bill-row-${item.id}`}
                onPress={() => handleOpenSale(item)}
                right={
                  <View style={styles.amounts}>
                    <Text variant="titleMedium" style={styles.total}>
                      {formatMoney(item.total)}
                    </Text>
                    {discount > 0 ? (
                      <Text variant="bodySmall" style={layout.muted}>
                        {formatMoney(discount)} off
                      </Text>
                    ) : null}
                  </View>
                }
              >
                <Text
                  variant="titleSmall"
                  numberOfLines={1}
                  style={layout.bold}
                >
                  {customerLabel}
                </Text>
                <Text variant="bodySmall" style={layout.muted}>
                  Bill #{item.bill_no} · {formatTime(item.created_at)}
                </Text>
              </RowCard>
            );
          }}
        />
      )}

      {showNewBillButton ? (
        <FAB
          testID="bills-new-bill-button"
          icon="plus"
          label="New Bill"
          color={colors.onAccent}
          style={styles.fab}
          onPress={() => navigation.navigate('CreateBill')}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  total: {
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  amounts: { alignItems: 'flex-end' },
  listWithFab: { paddingBottom: 96 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: colors.accent,
  },
});
