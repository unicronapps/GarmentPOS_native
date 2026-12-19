import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, List } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { InfoRow, Section } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import { colors } from '../theme';
import { layout } from '../theme/layout';
import { notifySuccess } from '../utils/feedback';

interface Props {
  navigation?: NativeStackScreenProps<
    RootStackParamList,
    'Settings'
  >['navigation'];
}

function maskToken(token: string): string {
  if (token.length <= 12) {
    return token;
  }
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

function renderCatalogIcon(props: { color: string; style: object }) {
  return <List.Icon {...props} icon="tag-multiple-outline" />;
}

function renderChevron(props: { color: string; style?: object }) {
  return <List.Icon {...props} icon="chevron-right" />;
}

export function SettingsScreen({ navigation }: Props = {}) {
  const { tenant, staff, store, signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
    notifySuccess('Signed out');
  };

  return (
    <SafeAreaView style={layout.screen} edges={['bottom']}>
      <ScrollView contentContainerStyle={layout.scrollContent}>
        {staff ? (
          <Section
            title="Staff Profile"
            icon="badge-account-outline"
            testID="settings-staff-card"
          >
            <InfoRow label="Name">{staff.name}</InfoRow>
            <InfoRow label="Role">{staff.role}</InfoRow>
            <InfoRow label="Phone">{staff.phone}</InfoRow>
            <InfoRow label="Staff ID">{staff.id}</InfoRow>
          </Section>
        ) : null}

        {tenant ? (
          <Section
            title="Store & Plan Details"
            icon="storefront-outline"
            testID="settings-tenant-card"
          >
            <InfoRow label="Store Name">
              {store?.name ?? tenant.storeName}
            </InfoRow>
            <InfoRow label="Store ID">{store?.id ?? tenant.storeId}</InfoRow>
            <InfoRow label="Phone Number">
              {store?.phone ?? tenant.phoneNumber}
            </InfoRow>
            {store?.address ? (
              <InfoRow label="Address">{store.address}</InfoRow>
            ) : null}
            {store?.gstin ? (
              <InfoRow label="GSTIN">{store.gstin}</InfoRow>
            ) : null}
            {store?.upi_id ? (
              <InfoRow label="UPI ID">{store.upi_id}</InfoRow>
            ) : null}
            {store ? (
              <InfoRow label="Loyalty Rule">
                {store.points_per_100} pts / ₹100 • ₹{store.rupees_per_point} /
                pt
              </InfoRow>
            ) : null}
            <InfoRow label="Session Status">{String(tenant.validPlan)}</InfoRow>
            <InfoRow label="Valid Upto">{tenant.validUpto}</InfoRow>
            <InfoRow label="Access Token">
              {maskToken(tenant.accessToken)}
            </InfoRow>
          </Section>
        ) : null}

        {navigation ? (
          <List.Item
            testID="settings-manage-catalog-button"
            title="Brands & Categories"
            description="Manage your product catalog"
            titleStyle={layout.bold}
            style={styles.listItem}
            left={renderCatalogIcon}
            right={renderChevron}
            onPress={() => navigation.navigate('BrandsAndCategories')}
          />
        ) : null}

        <Button
          testID="sign-out-button"
          mode="contained-tonal"
          icon="logout"
          buttonColor={colors.dangerContainer}
          textColor={colors.onDangerContainer}
          contentStyle={styles.signOutContent}
          onPress={handleSignOut}
        >
          Sign Out
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  listItem: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  signOutContent: { height: 48 },
});
