import React from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconBubble, InfoRow, LinkRow, Pill, Section } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';
import { layout } from '../theme/layout';
import { formatDay } from '../utils/dates';
import { notifySuccess } from '../utils/feedback';

interface Props {
  navigation?: NativeStackScreenProps<
    RootStackParamList,
    'Settings'
  >['navigation'];
}

export function SettingsScreen({ navigation }: Props = {}) {
  const { tenant, staff, store, signOut } = useAuth();

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'You will need a new OTP to sign in again.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          notifySuccess('Signed out');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {staff ? (
          <Section testID="settings-staff-card">
            <View style={styles.profile}>
              <IconBubble icon="account" size={56} />
              <View style={layout.flex}>
                <Text variant="titleLarge" style={layout.bold}>
                  {staff.name}
                </Text>
                <Text variant="bodyMedium" style={layout.secondary}>
                  {staff.phone}
                </Text>
              </View>
              <Pill tone="primary">
                {staff.role.charAt(0).toUpperCase() + staff.role.slice(1)}
              </Pill>
            </View>
          </Section>
        ) : null}

        {navigation ? (
          <View style={styles.group}>
            <Text variant="titleSmall" style={styles.groupTitle}>
              Printing
            </Text>
            <LinkRow
              testID="settings-printers-button"
              icon="printer-outline"
              title="Printers"
              description="Bluetooth printers for bills and labels"
              onPress={() => navigation.navigate('Printers')}
            />
            <LinkRow
              testID="settings-bill-template-button"
              icon="receipt-text-outline"
              title="Bill template"
              description="Header and footer lines on your bills"
              onPress={() => navigation.navigate('BillTemplate')}
            />
          </View>
        ) : null}

        {navigation ? (
          <View style={styles.group}>
            <Text variant="titleSmall" style={styles.groupTitle}>
              Catalogue
            </Text>
            <LinkRow
              testID="settings-manage-catalog-button"
              icon="shape-outline"
              title="Categories"
              description="Shirts, jeans, kurtas and so on"
              onPress={() =>
                navigation.navigate('BrandsAndCategories', {
                  initialTab: 'categories',
                })
              }
            />
            <LinkRow
              testID="settings-manage-brands-button"
              icon="tag-outline"
              title="Brands"
              description="The brands you sell"
              onPress={() =>
                navigation.navigate('BrandsAndCategories', {
                  initialTab: 'brands',
                })
              }
            />
          </View>
        ) : null}

        {tenant ? (
          <Section
            title="Store"
            icon="storefront-outline"
            testID="settings-tenant-card"
          >
            <InfoRow label="Name">{store?.name ?? tenant.storeName}</InfoRow>
            <InfoRow label="Phone">
              {store?.phone ?? tenant.phoneNumber}
            </InfoRow>
            {store?.address ? (
              <InfoRow label="Address">{store.address}</InfoRow>
            ) : null}
            {store?.gstin ? (
              <InfoRow label="GSTIN">{store.gstin}</InfoRow>
            ) : null}
            <InfoRow label="UPI ID">{store?.upi_id || 'Not added'}</InfoRow>
            {store ? (
              <InfoRow label="Loyalty">
                {Number(store.points_per_100)} points per ₹100
              </InfoRow>
            ) : null}
            {tenant.validUpto ? (
              <InfoRow label="Signed in until">
                {formatDay(tenant.validUpto)}
              </InfoRow>
            ) : null}
          </Section>
        ) : null}

        <Button
          testID="sign-out-button"
          mode="contained"
          icon="logout"
          buttonColor={colors.dangerContainer}
          textColor={colors.onDangerContainer}
          style={styles.signOut}
          contentStyle={styles.signOutContent}
          onPress={confirmSignOut}
        >
          Sign out
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingTop: 0, gap: spacing.lg },
  profile: { ...layout.row, gap: spacing.md },
  group: { gap: spacing.sm },
  groupTitle: {
    fontWeight: '700',
    color: colors.textSecondary,
    paddingHorizontal: spacing.xs,
  },
  signOut: { borderRadius: radius.md },
  signOutContent: { minHeight: 50 },
});
