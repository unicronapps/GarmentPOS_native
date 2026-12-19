import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Text } from 'react-native-paper';
import {
  Pill,
  RowCard,
  SearchField,
  StateView,
  StatTile,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { fetchCustomers } from '../services/customerService';
import { layout } from '../theme/layout';
import { CustomerRecord } from '../types/billing';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Customers'>,
  NativeStackScreenProps<RootStackParamList>
>;

export function CustomersScreen({ navigation }: Props) {
  const { tenant, accessToken, isRestoring } = useAuth();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchCustomers(tenant?.storeId, accessToken);
      setCustomers(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load customers.',
      );
    } finally {
      setLoading(false);
    }
  }, [tenant?.storeId, accessToken]);

  useEffect(() => {
    if (isRestoring) {
      return;
    }
    loadCustomers();
  }, [isRestoring, loadCustomers]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (!isRestoring) {
        loadCustomers();
      }
    });
    return unsubscribe;
  }, [navigation, isRestoring, loadCustomers]);

  const filteredCustomers = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) {
      return customers;
    }
    return customers.filter(
      customer =>
        (customer.name ?? '').toLowerCase().includes(q) ||
        customer.phone.toLowerCase().includes(q),
    );
  }, [customers, searchText]);

  const totalLoyaltyPoints = useMemo(
    () =>
      filteredCustomers.reduce(
        (sum, customer) => sum + Number(customer.points_balance ?? 0),
        0,
      ),
    [filteredCustomers],
  );

  return (
    <View style={layout.screen}>
      <View style={layout.header}>
        <View style={styles.stats}>
          <StatTile label="Customers" valueTestID="customers-total-count">
            {filteredCustomers.length}
          </StatTile>
          <StatTile
            label="Total Points"
            tone="success"
            valueTestID="customers-total-points"
          >
            {totalLoyaltyPoints} pts
          </StatTile>
        </View>
        <SearchField
          testID="customers-search-input"
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search by name or phone"
        />
      </View>

      {loading && customers.length === 0 ? (
        <StateView
          loading
          testID="customers-loading"
          message="Loading customers..."
        />
      ) : error && customers.length === 0 ? (
        <StateView
          testID="customers-error"
          tone="danger"
          icon="cloud-alert-outline"
          message={error}
          actionTestID="customers-retry-button"
          onRetry={loadCustomers}
        />
      ) : (
        <FlatList
          data={filteredCustomers}
          keyExtractor={item => item.id}
          contentContainerStyle={layout.listContent}
          keyboardShouldPersistTaps="handled"
          refreshing={loading}
          onRefresh={loadCustomers}
          ListEmptyComponent={
            <StateView
              testID="customers-empty"
              icon="account-group-outline"
              message="No customers found for this store yet."
            />
          }
          renderItem={({ item }) => (
            <RowCard
              testID={`customer-row-${item.id}`}
              icon="account-outline"
              onPress={() =>
                navigation.navigate('CustomerDetails', {
                  customerId: item.id,
                  customerName: item.name ?? item.phone,
                })
              }
              right={
                <Pill tone="success" testID={`customer-points-${item.id}`}>
                  {item.points_balance} pts
                </Pill>
              }
            >
              <Text variant="titleSmall" style={layout.bold}>
                {item.name || 'Unnamed Customer'}
              </Text>
              <Text variant="bodyMedium" style={layout.muted}>
                {item.phone}
              </Text>
            </RowCard>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 10 },
});
