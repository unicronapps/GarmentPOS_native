import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SegmentedButtons, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  IconBubble,
  Pill,
  RowCard,
  Section,
  StateView,
  StatTile,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import {
  fetchCustomerById,
  fetchCustomerLoyaltyEntries,
} from '../services/customerService';
import { fetchSales } from '../services/salesService';
import { colors } from '../theme';
import { layout } from '../theme/layout';
import {
  CustomerRecord,
  LoyaltyEntryRecord,
  SaleRecord,
} from '../types/billing';
import { haptics } from '../utils/feedback';
import { formatDate, formatMoney } from '../utils/format';

type Props = NativeStackScreenProps<RootStackParamList, 'CustomerDetails'>;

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
      <StateView
        loading
        testID="customer-detail-loading"
        message="Loading customer details..."
      />
    );
  }

  if (error && !customer && loyaltyEntries.length === 0) {
    return (
      <StateView
        testID="customer-detail-error"
        tone="danger"
        icon="cloud-alert-outline"
        message={error}
        actionTestID="customer-detail-retry"
        onRetry={loadCustomerData}
      />
    );
  }

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <View style={layout.header}>
        <Section>
          <View style={styles.profileRow}>
            <IconBubble icon="account-outline" size={48} />
            <View style={layout.flex}>
              <Text
                variant="titleLarge"
                style={layout.bold}
                testID="customer-detail-name"
              >
                {displayName}
              </Text>
              {customer?.phone ? (
                <Text
                  variant="bodyMedium"
                  style={layout.muted}
                  testID="customer-detail-phone"
                >
                  {customer.phone}
                </Text>
              ) : null}
            </View>
            <View style={styles.balance}>
              <Text variant="labelMedium" style={layout.muted}>
                Stored Points
              </Text>
              <Text
                variant="titleLarge"
                style={styles.balanceValue}
                testID="customer-detail-points-balance"
              >
                {customer?.points_balance ?? 0} pts
              </Text>
            </View>
          </View>

          <View style={layout.row}>
            <StatTile
              label="Earned"
              tone="success"
              valueTestID="customer-detail-total-earned"
            >
              +{totalEarned}
            </StatTile>
            <StatTile
              label="Redeemed"
              tone="danger"
              valueTestID="customer-detail-total-redeemed"
            >
              -{totalRedeemed}
            </StatTile>
            <StatTile label="Bills" valueTestID="customer-detail-bills-count">
              {sales.length}
            </StatTile>
          </View>
        </Section>

        <SegmentedButtons
          value={activeTab}
          onValueChange={value => {
            haptics.tap();
            setActiveTab(value as 'loyalty' | 'bills');
          }}
          buttons={[
            {
              value: 'loyalty',
              label: `Loyalty (${loyaltyEntries.length})`,
              icon: 'star-circle-outline',
              testID: 'customer-tab-loyalty',
            },
            {
              value: 'bills',
              label: `Bills (${sales.length})`,
              icon: 'receipt-text-outline',
              testID: 'customer-tab-bills',
            },
          ]}
        />
      </View>

      {activeTab === 'loyalty' ? (
        <FlatList
          data={loyaltyEntries}
          keyExtractor={item => item.id}
          contentContainerStyle={layout.listContent}
          refreshing={loading}
          onRefresh={loadCustomerData}
          ListEmptyComponent={
            <StateView
              testID="customer-loyalty-empty"
              icon="star-circle-outline"
              message="No loyalty point transactions yet."
            />
          }
          renderItem={({ item }) => {
            const isEarned = item.points > 0;
            const tone = isEarned ? 'success' : 'danger';
            const formattedPoints = isEarned
              ? `+${item.points}`
              : String(item.points);

            return (
              <RowCard
                testID={`loyalty-entry-${item.id}`}
                icon={isEarned ? 'arrow-up-bold' : 'arrow-down-bold'}
                tone={tone}
                right={
                  <Pill
                    tone={tone}
                    testID={`loyalty-entry-points-${item.id}`}
                  >
                    {formattedPoints} pts
                  </Pill>
                }
              >
                <Text variant="titleSmall" style={layout.bold}>
                  {item.bill_no
                    ? `Bill #${item.bill_no}`
                    : item.return_id
                      ? 'Return Adjustment'
                      : 'Loyalty Entry'}
                </Text>
                <Text variant="bodySmall" style={layout.muted}>
                  {isEarned ? 'Earned' : 'Redeemed'} •{' '}
                  {formatDate(item.created_at)}
                </Text>
              </RowCard>
            );
          }}
        />
      ) : (
        <FlatList
          data={sales}
          keyExtractor={item => item.id}
          contentContainerStyle={layout.listContent}
          refreshing={loading}
          onRefresh={loadCustomerData}
          ListEmptyComponent={
            <StateView
              testID="customer-bills-empty"
              icon="receipt-text-outline"
              message="No bills recorded for this customer yet."
            />
          }
          renderItem={({ item }) => (
            <RowCard
              testID={`customer-sale-row-${item.id}`}
              icon="receipt-text-outline"
              onPress={() =>
                navigation.navigate('BillDetails', {
                  saleId: item.id,
                  initialSale: item,
                  customer,
                })
              }
              right={
                <Text variant="titleMedium" style={layout.amount}>
                  {formatMoney(item.total)}
                </Text>
              }
            >
              <Text variant="titleSmall" style={layout.bold}>
                Bill #{item.bill_no}
              </Text>
              <Text variant="bodySmall" style={layout.muted}>
                {formatDate(item.created_at)}
              </Text>
            </RowCard>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  balance: { alignItems: 'flex-end' },
  balanceValue: { ...layout.amount, color: colors.success },
});
