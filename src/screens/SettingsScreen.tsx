import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { MainTabParamList, RootStackParamList } from '../navigation/types';

type NavigationProp = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Settings'>,
  NativeStackScreenProps<RootStackParamList>
>['navigation'];

interface Props {
  navigation?: NavigationProp;
}

function maskToken(token: string): string {
  if (token.length <= 12) {
    return token;
  }
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

export function SettingsScreen({ navigation }: Props = {}) {
  const { tenant, signOut } = useAuth();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Settings</Text>

      {tenant ? (
        <View style={styles.card} testID="settings-tenant-card">
          <Text style={styles.sectionTitle}>Store & Plan Details</Text>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Store Name</Text>
            <Text style={styles.rowValue}>{tenant.storeName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Store ID</Text>
            <Text style={styles.rowValue}>{tenant.storeId}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Phone Number</Text>
            <Text style={styles.rowValue}>{tenant.phoneNumber}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Valid Plan</Text>
            <Text style={styles.rowValue}>{String(tenant.validPlan)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Valid Upto</Text>
            <Text style={styles.rowValue}>{tenant.validUpto}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Access Token</Text>
            <Text style={styles.rowValue}>{maskToken(tenant.accessToken)}</Text>
          </View>
        </View>
      ) : null}

      {navigation ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Catalog</Text>
          <Pressable
            testID="settings-manage-catalog-button"
            style={({ pressed }) => [
              styles.manageButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => navigation.navigate('BrandsAndCategories')}
          >
            <Text style={styles.manageButtonText}>
              Manage Brands & Categories
            </Text>
          </Pressable>
        </View>
      ) : null}

      <Pressable
        testID="sign-out-button"
        style={({ pressed }) => [
          styles.signOutButton,
          pressed && styles.buttonPressed,
        ]}
        onPress={signOut}
      >
        <Text style={styles.signOutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    gap: 16,
    backgroundColor: '#F8FAFC',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  rowValue: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  signOutButton: {
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  manageButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  manageButtonText: {
    color: '#1D4ED8',
    fontSize: 14,
    fontWeight: '700',
  },
  signOutText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  buttonPressed: {
    opacity: 0.85,
  },
});
