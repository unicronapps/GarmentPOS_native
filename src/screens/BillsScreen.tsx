import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { FAB, Text } from 'react-native-paper';
import { RowCard, SearchField, StateView } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { fetchCustomers } from '../services/customerService';
import { fetchSales } from '../services/salesService';
import { colors } from '../theme';
import { layout } from '../theme/layout';
import { CustomerRecord, SaleRecord } from '../types/billing';
import { formatDate, formatMoney } from '../utils/format';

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
    params?: {
      customerId?: string;
      customerName?: string;
    };
  };
}

export function BillsScreen({ navigation, route }: BillsScreenProps) {
  const { tenant, accessToken, isRestoring } = useAuth();
  const customerId = route.params?.customerId;
  const customerName = route.params?.customerName;

  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [customersById, setCustomersById] = useState<
    Record<string, CustomerRecord>
  >({});
  const [searchText, setSearchText] = useState('');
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
    if (!q) {
      return sales;
    }
    return sales.filter(sale => {
      const cust = sale.customer_id
        ? customersById[sale.customer_id]
        : undefined;
      return (
        String(sale.bill_no).toLowerCase().includes(q) ||
        (cust?.name ?? '').toLowerCase().includes(q) ||
        (cust?.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [sales, searchText, customersById]);

  const totalRevenue = useMemo(
    () =>
      filteredSales.reduce((sum, sale) => sum + Number(sale.total ?? 0), 0),
    [filteredSales],
  );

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
        <View>
          <Text
            variant="titleLarge"
            style={layout.bold}
            testID="bills-screen-title"
          >
            {customerName ? `Bills: ${customerName}` : 'All Bills'}
          </Text>
          <Text variant="bodyMedium" style={layout.secondary}>
            {filteredSales.length} bill(s) • Total{' '}
            <Text style={layout.amount} testID="bills-total-amount">
              {formatMoney(totalRevenue)}
            </Text>
          </Text>
        </View>
        <SearchField
          testID="bills-search-input"
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search bill #, name or phone"
        />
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
        <FlatList
          data={filteredSales}
          keyExtractor={item => item.id}
          contentContainerStyle={[layout.listContent, styles.listWithFab]}
          keyboardShouldPersistTaps="handled"
          refreshing={loading}
          onRefresh={loadBills}
          ListEmptyComponent={
            <StateView
              testID="bills-empty"
              icon="receipt-text-outline"
              message="No bills found yet."
            />
          }
          renderItem={({ item }) => {
            const customer = item.customer_id
              ? customersById[item.customer_id]
              : undefined;
            const customerLabel = customer
              ? `${customer.name || 'Customer'} (${customer.phone})`
              : item.customer_id
                ? 'Customer'
                : 'Walk-in Customer';

            return (
              <RowCard
                testID={`bill-row-${item.id}`}
                icon="receipt-text-outline"
                onPress={() => handleOpenSale(item)}
              >
                <View style={layout.rowBetween}>
                  <Text variant="titleSmall" style={layout.bold}>
                    Bill #{item.bill_no}
                  </Text>
                  <Text variant="titleMedium" style={styles.total}>
                    {formatMoney(item.total)}
                  </Text>
                </View>
                <Text variant="bodyMedium" style={layout.secondary}>
                  {customerLabel}
                </Text>
                <View style={layout.rowBetween}>
                  <Text variant="bodySmall" style={layout.muted}>
                    Discount: {formatMoney(item.discount)}
                  </Text>
                  <Text variant="bodySmall" style={layout.muted}>
                    {formatDate(item.created_at)}
                  </Text>
                </View>
              </RowCard>
            );
          }}
        />
      )}

      <FAB
        testID="bills-new-bill-button"
        icon="plus"
        label="New Bill"
        color="#FFFFFF"
        style={styles.fab}
        onPress={() => navigation.navigate('CreateBill')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  total: { ...layout.amount, color: colors.primary },
  listWithFab: { paddingBottom: 96 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: colors.success,
  },
});
