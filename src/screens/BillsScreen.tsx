import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { fetchCustomers } from '../services/customerService';
import { fetchSaleById, fetchSales } from '../services/salesService';
import { CustomerRecord, SaleRecord } from '../types/billing';

interface BillsScreenProps {
  navigation: {
    addListener: (event: 'focus', callback: () => void) => () => void;
    navigate: (screen: 'CreateBill') => void;
  };
  route: {
    params?: {
      customerId?: string;
      customerName?: string;
    };
  };
}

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

  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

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

  const handleOpenSale = async (sale: SaleRecord) => {
    setSelectedSale(sale);
    setLoadingDetail(true);
    try {
      const detailed = await fetchSaleById(sale.id, accessToken);
      if (detailed) {
        setSelectedSale(detailed);
      }
    } catch {
      // Keep summary sale visible if detail fetch fails
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerCard}>
        <View style={styles.headerTopRow}>
          <View style={styles.flex}>
            <Text style={styles.title} testID="bills-screen-title">
              {customerName ? `Bills: ${customerName}` : 'All Bills'}
            </Text>
            <Text style={styles.subtitle}>
              {filteredSales.length} bill(s) • Total{' '}
              <Text testID="bills-total-amount">
                {formatMoney(totalRevenue)}
              </Text>
            </Text>
          </View>
          <Pressable
            testID="bills-new-bill-button"
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
            onPress={() => navigation.navigate('CreateBill')}
          >
            <Text style={styles.primaryButtonText}>+ New Bill</Text>
          </Pressable>
        </View>

        <TextInput
          testID="bills-search-input"
          style={styles.searchInput}
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Search by bill #, customer name, or phone"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
        />
      </View>

      {loading && sales.length === 0 ? (
        <View style={styles.centeredBox} testID="bills-loading">
          <ActivityIndicator size="large" color="#1D4ED8" />
          <Text style={styles.mutedText}>Loading bills...</Text>
        </View>
      ) : error && sales.length === 0 ? (
        <View style={styles.centeredBox} testID="bills-error">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable
            testID="bills-retry-button"
            style={styles.secondaryButton}
            onPress={loadBills}
          >
            <Text style={styles.secondaryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredSales}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={loading}
          onRefresh={loadBills}
          ListEmptyComponent={
            <View style={styles.centeredBox} testID="bills-empty">
              <Text style={styles.mutedText}>No bills found yet.</Text>
            </View>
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
              <Pressable
                testID={`bill-row-${item.id}`}
                style={({ pressed }) => [
                  styles.billCard,
                  pressed && styles.pressed,
                ]}
                onPress={() => handleOpenSale(item)}
              >
                <View style={styles.billTopRow}>
                  <Text style={styles.billNo}>Bill #{item.bill_no}</Text>
                  <Text style={styles.billTotal}>
                    {formatMoney(item.total)}
                  </Text>
                </View>
                <Text style={styles.customerLabel}>{customerLabel}</Text>
                <View style={styles.billMetaRow}>
                  <Text style={styles.metaText}>
                    Discount: {formatMoney(item.discount)}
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

      <Modal
        visible={Boolean(selectedSale)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedSale(null)}
      >
        <View style={styles.modalBackdrop} testID="bill-detail-modal">
          {selectedSale ? (
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle} testID="bill-detail-number">
                  Bill #{selectedSale.bill_no}
                </Text>
                <Text style={styles.billTotal}>
                  {formatMoney(selectedSale.total)}
                </Text>
              </View>
              <Text style={styles.metaText}>
                {formatDate(selectedSale.created_at)}
              </Text>

              {loadingDetail ? (
                <ActivityIndicator color="#1D4ED8" />
              ) : (
                <ScrollView style={styles.modalScroll}>
                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>Items</Text>
                    {(selectedSale.items ?? []).length === 0 ? (
                      <Text style={styles.metaText}>
                        No line item details available.
                      </Text>
                    ) : (
                      (selectedSale.items ?? []).map(line => (
                        <View key={line.id} style={styles.modalRow}>
                          <Text style={styles.modalRowText}>
                            Variant {line.variant_id.slice(0, 8)} × {line.qty}
                          </Text>
                          <Text style={styles.modalRowValue}>
                            {formatMoney(line.line_total)}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>

                  <View style={styles.modalSection}>
                    <Text style={styles.modalSectionTitle}>Payments</Text>
                    {(selectedSale.payments ?? []).length === 0 ? (
                      <Text style={styles.metaText}>No payments recorded.</Text>
                    ) : (
                      (selectedSale.payments ?? []).map(payment => (
                        <View key={payment.id} style={styles.modalRow}>
                          <Text style={styles.modalRowText}>
                            {payment.method.toUpperCase()}
                            {payment.reference ? ` (${payment.reference})` : ''}
                          </Text>
                          <Text style={styles.modalRowValue}>
                            {formatMoney(payment.amount)}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>

                  <View style={styles.modalSection}>
                    <View style={styles.modalRow}>
                      <Text style={styles.metaText}>Subtotal</Text>
                      <Text style={styles.modalRowValue}>
                        {formatMoney(selectedSale.subtotal)}
                      </Text>
                    </View>
                    <View style={styles.modalRow}>
                      <Text style={styles.metaText}>Discount</Text>
                      <Text style={styles.modalRowValue}>
                        -{formatMoney(selectedSale.discount)}
                      </Text>
                    </View>
                    <View style={styles.modalRow}>
                      <Text style={styles.metaText}>Tax</Text>
                      <Text style={styles.modalRowValue}>
                        {formatMoney(selectedSale.tax)}
                      </Text>
                    </View>
                  </View>
                </ScrollView>
              )}

              <Pressable
                testID="bill-detail-close"
                style={styles.secondaryButton}
                onPress={() => setSelectedSale(null)}
              >
                <Text style={styles.secondaryButtonText}>Close</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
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
  primaryButton: {
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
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
  billCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  billTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  billNo: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  billTotal: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  customerLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  billMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    gap: 12,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalScroll: {
    maxHeight: 340,
  },
  modalSection: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
    marginTop: 8,
    gap: 6,
  },
  modalSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  modalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalRowText: {
    fontSize: 13,
    color: '#0F172A',
  },
  modalRowValue: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
});
