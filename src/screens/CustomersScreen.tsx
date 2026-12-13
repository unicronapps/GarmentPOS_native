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
import { fetchCustomers } from '../services/customerService';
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
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Customers & Loyalty</Text>
        <View style={styles.summaryRow}>
          <View style={styles.statBadge}>
            <Text style={styles.statLabel}>Customers</Text>
            <Text style={styles.statValue} testID="customers-total-count">
              {filteredCustomers.length}
            </Text>
          </View>
          <View style={styles.statBadge}>
            <Text style={styles.statLabel}>Total Points</Text>
            <Text style={styles.statValue} testID="customers-total-points">
              {totalLoyaltyPoints} pts
            </Text>
          </View>
        </View>

        <TextInput
          testID="customers-search-input"
          style={styles.searchInput}
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search by customer name or phone"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
        />
      </View>

      {loading && customers.length === 0 ? (
        <View style={styles.centeredBox} testID="customers-loading">
          <ActivityIndicator size="large" color="#1D4ED8" />
          <Text style={styles.mutedText}>Loading customers...</Text>
        </View>
      ) : error && customers.length === 0 ? (
        <View style={styles.centeredBox} testID="customers-error">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            testID="customers-retry-button"
            style={styles.retryButton}
            onPress={loadCustomers}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredCustomers}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={loading}
          onRefresh={loadCustomers}
          ListEmptyComponent={
            <View style={styles.centeredBox} testID="customers-empty">
              <Text style={styles.mutedText}>
                No customers found for this store yet.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`customer-row-${item.id}`}
              style={({ pressed }) => [
                styles.customerCard,
                pressed && styles.pressed,
              ]}
              onPress={() =>
                navigation.navigate('CustomerDetails', {
                  customerId: item.id,
                  customerName: item.name ?? item.phone,
                })
              }
            >
              <View style={styles.flex}>
                <Text style={styles.customerName}>
                  {item.name || 'Unnamed Customer'}
                </Text>
                <Text style={styles.customerPhone}>{item.phone}</Text>
              </View>
              <View style={styles.pointsBadge}>
                <Text
                  style={styles.pointsText}
                  testID={`customer-points-${item.id}`}
                >
                  {item.points_balance} pts
                </Text>
                <Text style={styles.pointsSubtext}>Loyalty & bills ›</Text>
              </View>
            </Pressable>
          )}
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
    gap: 2,
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statBadge: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 12,
    color: '#1E40AF',
    fontWeight: '600',
  },
  statValue: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '700',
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
  listContent: {
    gap: 10,
    paddingBottom: 24,
    flexGrow: 1,
  },
  customerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  customerName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  customerPhone: {
    fontSize: 13,
    color: '#64748B',
  },
  pointsBadge: {
    alignItems: 'flex-end',
    gap: 2,
  },
  pointsText: {
    backgroundColor: '#DCFCE7',
    color: '#166534',
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  pointsSubtext: {
    fontSize: 11,
    color: '#1D4ED8',
    fontWeight: '600',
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
  pressed: {
    opacity: 0.85,
  },
});
