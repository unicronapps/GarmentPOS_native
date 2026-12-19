import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { CommonActions } from '@react-navigation/native';
import { BottomNavigation, Icon } from 'react-native-paper';
import { TabHeader } from '../components/ui';
import { MainTabParamList } from './types';
import { HomeScreen } from '../screens/HomeScreen';
import { BillsScreen } from '../screens/BillsScreen';
import { ReturnsScreen } from '../screens/ReturnsScreen';
import { CustomersScreen } from '../screens/CustomersScreen';
import { colors } from '../theme';
import { haptics } from '../utils/feedback';

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<
  keyof MainTabParamList,
  { focused: string; unfocused: string }
> = {
  Home: { focused: 'tshirt-crew', unfocused: 'tshirt-crew-outline' },
  Bills: { focused: 'receipt-text', unfocused: 'receipt-text-outline' },
  NewBill: { focused: 'plus', unfocused: 'plus' },
  Returns: { focused: 'swap-horizontal-bold', unfocused: 'swap-horizontal' },
  Customers: {
    focused: 'account-group',
    unfocused: 'account-group-outline',
  },
};

/** The New Bill tab is a shortcut to the CreateBill screen and never renders. */
function NewBillPlaceholder() {
  return null;
}

function AppTabBar({
  navigation,
  state,
  descriptors,
  insets,
}: BottomTabBarProps) {
  return (
    <BottomNavigation.Bar
      navigationState={state}
      safeAreaInsets={insets}
      style={styles.bar}
      activeColor={colors.primary}
      inactiveColor={colors.textMuted}
      onTabPress={({ route, preventDefault }) => {
        haptics.tap();
        if (route.name === 'NewBill') {
          preventDefault();
          navigation.navigate('CreateBill');
          return;
        }
        const event = navigation.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        });
        if (event.defaultPrevented) {
          preventDefault();
          return;
        }
        navigation.dispatch({
          ...CommonActions.navigate(route.name, route.params),
          target: state.key,
        });
      }}
      renderIcon={({ route, focused, color }) => {
        const icons = TAB_ICONS[route.name as keyof MainTabParamList];
        if (route.name === 'NewBill') {
          return (
            <View style={styles.newBillIcon}>
              <Icon source={icons.focused} size={24} color={colors.onPrimary} />
            </View>
          );
        }
        return (
          <Icon
            source={focused ? icons.focused : icons.unfocused}
            size={24}
            color={color}
          />
        );
      }}
      getLabelText={({ route }) =>
        descriptors[route.key].options.title ?? route.name
      }
      getTestID={({ route }) => `tab-${route.name}`}
    />
  );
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
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ title: 'Products' }}
      />
      <Tab.Screen name="Bills" component={BillsScreen} />
      <Tab.Screen
        name="NewBill"
        component={NewBillPlaceholder}
        options={{ title: 'New Bill' }}
      />
      <Tab.Screen name="Returns" component={ReturnsScreen} />
      <Tab.Screen name="Customers" component={CustomersScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  newBillIcon: {
    width: 56,
    height: 32,
    marginTop: -4,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.success,
  },
});
