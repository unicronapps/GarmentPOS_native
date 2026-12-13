import React from 'react';
import { Button, StyleSheet, Text, View } from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { useAuth } from '../context/AuthContext';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
>;

export function HomeScreen({ navigation }: Props) {
  const { tenant } = useAuth();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Home</Text>
      {tenant ? (
        <View style={styles.storeBanner} testID="home-store-banner">
          <Text style={styles.storeName}>{tenant.storeName}</Text>
          <Text style={styles.storeMeta}>
            ID: {tenant.storeId} • Plan: {String(tenant.validPlan)}
          </Text>
        </View>
      ) : null}
      <Button
        title="Go to Details"
        onPress={() => navigation.navigate('Details')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
  },
  storeBanner: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 4,
  },
  storeName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  storeMeta: {
    fontSize: 13,
    color: '#1D4ED8',
    fontWeight: '500',
  },
});
