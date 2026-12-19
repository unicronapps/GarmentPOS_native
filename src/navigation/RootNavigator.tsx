import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types';
import { TabNavigator } from './TabNavigator';
import { DetailsScreen } from '../screens/DetailsScreen';
import { AddProductScreen } from '../screens/AddProductScreen';
import { ProductDetailsScreen } from '../screens/ProductDetailsScreen';
import { EditProductScreen } from '../screens/EditProductScreen';
import { StockMovementsScreen } from '../screens/StockMovementsScreen';
import { CreateBillScreen } from '../screens/CreateBillScreen';
import { BillDetailsScreen } from '../screens/BillDetailsScreen';
import { ReturnItemsScreen } from '../screens/ReturnItemsScreen';
import { ReturnDetailsScreen } from '../screens/ReturnDetailsScreen';
import { BillsScreen } from '../screens/BillsScreen';
import { CustomerDetailsScreen } from '../screens/CustomerDetailsScreen';
import { BrandsAndCategoriesScreen } from '../screens/BrandsAndCategoriesScreen';
import { SearchByBarcodeScreen } from '../screens/SearchByBarcodeScreen';
import { BarcodeVariantDetailsScreen } from '../screens/BarcodeVariantDetailsScreen';
import { AuthScreen } from '../screens/AuthScreen';
import { useAuth } from '../context/AuthContext';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { isAuthenticated, isRestoring } = useAuth();

  if (isRestoring) {
    return (
      <View style={styles.loadingContainer} testID="auth-restoring-screen">
        <ActivityIndicator size="large" color="#1D4ED8" />
        <Text style={styles.loadingText}>Restoring store session...</Text>
      </View>
    );
  }

  return (
    <Stack.Navigator>
      {isAuthenticated ? (
        <>
          <Stack.Screen
            name="MainTabs"
            component={TabNavigator}
            options={{ headerShown: false }}
          />
          <Stack.Screen name="Details" component={DetailsScreen} />
          <Stack.Screen
            name="AddProduct"
            component={AddProductScreen}
            options={{ title: 'Add Product' }}
          />
          <Stack.Screen
            name="ProductDetails"
            component={ProductDetailsScreen}
            options={{ title: 'Product Details' }}
          />
          <Stack.Screen
            name="EditProduct"
            component={EditProductScreen}
            options={{ title: 'Edit Product' }}
          />
          <Stack.Screen
            name="StockMovements"
            component={StockMovementsScreen}
            options={{ title: 'Stock Movements' }}
          />
          <Stack.Screen
            name="CreateBill"
            component={CreateBillScreen}
            options={{ title: 'Create Bill' }}
          />
          <Stack.Screen
            name="BillDetails"
            component={BillDetailsScreen}
            options={{ title: 'Bill Details' }}
          />
          <Stack.Screen
            name="ReturnItems"
            component={ReturnItemsScreen}
            options={{ title: 'Return / Exchange' }}
          />
          <Stack.Screen
            name="ReturnDetails"
            component={ReturnDetailsScreen}
            options={{ title: 'Return Details' }}
          />
          <Stack.Screen
            name="CustomerBills"
            component={BillsScreen}
            options={{ title: 'Customer Bills' }}
          />
          <Stack.Screen
            name="CustomerDetails"
            component={CustomerDetailsScreen}
            options={{ title: 'Customer Loyalty' }}
          />
          <Stack.Screen
            name="BrandsAndCategories"
            component={BrandsAndCategoriesScreen}
            options={{ title: 'Brands & Categories' }}
          />
          <Stack.Screen
            name="SearchByBarcode"
            component={SearchByBarcodeScreen}
            options={{ title: 'Search by Barcode' }}
          />
          <Stack.Screen
            name="BarcodeVariantDetails"
            component={BarcodeVariantDetailsScreen}
            options={{ title: 'Scanned Variant' }}
          />
        </>
      ) : (
        <Stack.Screen
          name="Auth"
          component={AuthScreen}
          options={{ headerShown: false }}
        />
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    color: '#475569',
    fontWeight: '500',
  },
});
