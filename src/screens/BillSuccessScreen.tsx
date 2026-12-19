import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Icon, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WhatsAppIcon } from '../components/common/WhatsAppIcon';
import { Notice, SellButton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePrintBill } from '../hooks/usePrintBill';
import { RootStackParamList } from '../navigation/types';
import { colors, spacing } from '../theme';
import { layout } from '../theme/layout';
import { notifyError } from '../utils/feedback';
import { formatMoney } from '../utils/format';
import { sendBillViaWhatsApp } from '../utils/whatsappBill';

type Props = NativeStackScreenProps<RootStackParamList, 'BillSuccess'>;

function renderWhatsAppIcon({ size, color }: { size: number; color: string }) {
  return <WhatsAppIcon size={size} color={color} />;
}

/** Shown right after a sale: print or share the bill, then start the next one. */
export function BillSuccessScreen({ navigation, route }: Props) {
  const { sale, customer, variantLabels, changeDue = 0 } = route.params;
  const { tenant, store } = useAuth();
  const [isSending, setIsSending] = useState(false);
  const { isPrinting, print } = usePrintBill(() =>
    navigation.navigate('Printers'),
  );
  const pointsEarned = Number(sale.points_earned ?? 0);

  const handleSendWhatsApp = async () => {
    if (isSending) {
      return;
    }
    setIsSending(true);
    try {
      await sendBillViaWhatsApp({
        storeName: store?.name ?? tenant?.storeName,
        sale,
        customer,
        variantMap: new Map(Object.entries(variantLabels)),
      });
    } catch (error) {
      notifyError(
        'WhatsApp Share Failed',
        error instanceof Error
          ? error.message
          : 'Unable to open WhatsApp on this device.',
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <IconButton
        testID="bill-success-close"
        icon="close"
        style={styles.close}
        accessibilityLabel="Close"
        onPress={() => navigation.popToTop()}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.tick}>
          <Icon source="check-bold" size={52} color={colors.onPrimary} />
        </View>
        <Text
          variant="displayMedium"
          style={styles.total}
          testID="bill-success-total"
        >
          {formatMoney(sale.total)}
        </Text>
        <Text variant="titleMedium" style={styles.caption}>
          Bill #{sale.bill_no}
          {customer ? ` · ${customer.name || customer.phone}` : ''}
        </Text>
        {changeDue > 0 ? (
          <Notice
            tone="warning"
            icon="cash-refund"
            textTestID="bill-success-change"
          >
            {`Give ${formatMoney(changeDue)} change`}
          </Notice>
        ) : null}
        {pointsEarned > 0 ? (
          <Notice tone="success" icon="star-circle-outline">
            {`${pointsEarned} points earned`}
          </Notice>
        ) : null}
      </ScrollView>

      <View style={styles.actions}>
        <Button
          testID="bill-success-print"
          mode="contained"
          icon="printer-outline"
          contentStyle={styles.button}
          style={styles.buttonShape}
          loading={isPrinting}
          disabled={isPrinting}
          onPress={() => print({ sale, customer, variantLabels })}
        >
          {isPrinting ? 'Printing...' : 'Print bill'}
        </Button>
        <Button
          testID="bill-success-whatsapp"
          mode="contained"
          icon={renderWhatsAppIcon}
          buttonColor={colors.whatsapp}
          contentStyle={styles.button}
          style={styles.buttonShape}
          disabled={isSending}
          onPress={handleSendWhatsApp}
        >
          Send bill on WhatsApp
        </Button>
        <SellButton
          testID="bill-success-next"
          icon="plus"
          onPress={() => navigation.replace('CreateBill')}
        >
          Next bill
        </SellButton>
        <Button
          testID="bill-success-view"
          contentStyle={styles.button}
          onPress={() =>
            navigation.replace('BillDetails', {
              saleId: sale.id,
              initialSale: sale,
              customer,
              variantLabels,
            })
          }
        >
          View bill
        </Button>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { ...layout.flex, backgroundColor: colors.surface },
  close: { alignSelf: 'flex-end', margin: spacing.sm, width: 48, height: 48 },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  tick: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.success,
  },
  total: {
    marginTop: spacing.sm,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  caption: { textAlign: 'center', color: colors.textSecondary },
  actions: { gap: spacing.sm, padding: spacing.lg },
  button: { minHeight: 50 },
  buttonShape: { borderRadius: 14 },
});
