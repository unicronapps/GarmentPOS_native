import React from 'react';
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { TabHeader } from '../components/ui';
import { AppTabBar } from './AppTabBar';
import { MainTabParamList } from './types';
import { HomeScreen } from '../screens/HomeScreen';
import { BillsTabScreen } from '../screens/BillsTabScreen';
import { ProductsScreen } from '../screens/ProductsScreen';
import { CustomersScreen } from '../screens/CustomersScreen';

const Tab = createBottomTabNavigator<MainTabParamList>();

/** The New Bill tab is a shortcut to the CreateBill screen and never renders. */
function NewBillPlaceholder() {
  return null;
}

function renderTabBar(props: BottomTabBarProps) {
  return <AppTabBar {...props} />;
}

function renderHeader(props: React.ComponentProps<typeof TabHeader>) {
  return <TabHeader {...props} />;
}

export function TabNavigator() {
  return (
    <Tab.Navigator
      tabBar={renderTabBar}
      screenOptions={{ header: renderHeader }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Bills" component={BillsTabScreen} />
      <Tab.Screen
        name="NewBill"
        component={NewBillPlaceholder}
        options={{ title: 'New Bill' }}
      />
      <Tab.Screen name="Products" component={ProductsScreen} />
      <Tab.Screen name="Customers" component={CustomersScreen} />
    </Tab.Navigator>
  );
}
