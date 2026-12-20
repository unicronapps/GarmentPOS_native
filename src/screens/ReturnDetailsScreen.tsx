import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Divider, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VariantLine } from '../components/billing/VariantLine';
import { InfoRow, Pill, Section, StateView } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { useVariantLabels } from '../hooks/useVariantLabels';
import { fetchReturnById } from '../services/returnsService';
import { fetchSaleById } from '../services/salesService';
import { saleItemLabel, saleItemName } from '../utils/saleItem';
import { layout } from '../theme/layout';
import { ReturnRecord, SaleRecord } from '../types/billing';
import { formatDate, formatMoney } from '../utils/format';
import {
  resolveReturnAmount,
  resolveReturnMethod,
} from '../utils/returnDisplay';

type Props = NativeStackScreenProps<RootStackParamList, 'ReturnDetails'>;

export function ReturnDetailsScreen({ navigation, route }: Props) {
  const { returnId, initialReturn, billNo } = route.params;
  const { accessToken, isRestoring } = useAuth();

  const [ret, setRet] = useState<ReturnRecord | null>(initialReturn ?? null);
  const [sale, setSale] = useState<SaleRecord | null>(null);
  const [loading, setLoading] = useState(!initialReturn);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const requestSeqRef = useRef(0);

  // A return only stores the bill's line ids, so the bill gives the garments
  const saleId = ret?.sale_id;
  useEffect(() => {
    if (isRestoring || !saleId) {
      return;
    }
    let active = true;
    fetchSaleById(saleId, accessToken)
      .then(result => {
        if (active) {
          setSale(result);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isRestoring, saleId, accessToken]);

  const saleItems = sale?.items ?? [];
  const labels = useVariantLabels(saleItems.map(item => item.variant_id));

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
          err instanceof Error ? err.message : 'Unable to load return details.',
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
      <StateView
        loading
        testID="return-details-loading"
        message="Loading return details..."
      />
    );
  }

  if (error && !ret) {
    return (
      <StateView
        testID="return-details-error"
        tone="danger"
        icon="cloud-alert-outline"
        message={error}
        actionTestID="return-details-retry"
        onRetry={loadReturnDetails}
      />
    );
  }

  if (notFound || !ret) {
    return (
      <StateView
        testID="return-details-not-found"
        icon="receipt-text-remove-outline"
        message="Return record not found."
      />
    );
  }

  const isPoints = resolveReturnMethod(ret) === 'points';
  const totalAmount = resolveReturnAmount(ret);
  const paymentsList = ret.payments ?? (ret.payment ? [ret.payment] : []);
  const items = ret.items ?? [];

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={layout.scrollContent}>
        <Section>
          <View style={layout.rowBetween}>
            <View style={layout.flex}>
              <Text
                variant="titleLarge"
                style={layout.bold}
                testID="return-detail-title"
              >
                {billNo ? `Return for Bill #${billNo}` : 'Return Receipt'}
              </Text>
              <Text variant="bodySmall" style={layout.muted}>
                {formatDate(ret.created_at)}
              </Text>
            </View>
            <Pill
              tone={isPoints ? 'success' : 'warning'}
              testID="return-detail-total"
            >
              {isPoints ? `+${totalAmount} pts` : formatMoney(totalAmount)}
            </Pill>
          </View>
          <Divider />
          <InfoRow label="Refund Method" valueTestID="return-detail-method">
            {isPoints ? 'Loyalty Points' : 'Cash'}
          </InfoRow>
          <InfoRow label="Reason" valueTestID="return-detail-reason">
            {ret.reason || '—'}
          </InfoRow>
        </Section>

        <Section
          title={`Returned Items (${items.length})`}
          icon="tshirt-crew-outline"
        >
          {items.length === 0 ? (
            <Text variant="bodyMedium" style={layout.muted}>
              No item details available.
            </Text>
          ) : (
            items.map((item, index) => {
              const line = saleItems.find(s => s.id === item.sale_item_id);
              const info = saleItemLabel(line, labels);
              return (
                <View
                  key={item.id}
                  testID={`return-detail-item-${item.id}`}
                  style={layout.stack}
                >
                  {index > 0 ? <Divider /> : null}
                  <View style={layout.rowBetween}>
                    <View style={layout.flex}>
                      <Text variant="titleSmall" style={layout.bold}>
                        {saleItemName(line, info, index)}
                      </Text>
                      {info ? (
                        <VariantLine colour={info.colour} size={info.size} />
                      ) : null}
                      <Text variant="bodySmall" style={layout.muted}>
                        Qty: {item.qty}
                      </Text>
                    </View>
                    <Text variant="titleSmall" style={layout.amount}>
                      {formatMoney(item.refund_amount)}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </Section>

        {paymentsList.length > 0 ? (
          <Section title="Refund Payments" icon="cash-refund">
            {paymentsList.map(payment => (
              <InfoRow key={payment.id} label={payment.method.toUpperCase()}>
                {formatMoney(payment.amount)}
              </InfoRow>
            ))}
          </Section>
        ) : null}

        <Button
          testID="return-detail-view-bill"
          mode="contained-tonal"
          icon="receipt-text-outline"
          onPress={() =>
            navigation.navigate('BillDetails', { saleId: ret.sale_id })
          }
        >
          View Original Bill
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}
