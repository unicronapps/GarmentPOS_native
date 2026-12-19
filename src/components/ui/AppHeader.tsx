import React from 'react';
import { StyleSheet } from 'react-native';
import { BottomTabHeaderProps } from '@react-navigation/bottom-tabs';
import { NativeStackHeaderProps } from '@react-navigation/native-stack';
import { Appbar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../theme';

const APPBAR_HEIGHT = 64;

/** Distance from the top of the window to the content below the header. */
export function useHeaderOffset(): number {
  return APPBAR_HEIGHT + useSafeAreaInsets().top;
}

export function StackHeader({
  navigation,
  route,
  options,
  back,
}: NativeStackHeaderProps) {
  return (
    <Appbar.Header style={styles.header}>
      {back ? (
        <Appbar.BackAction
          testID="header-back-button"
          onPress={() => navigation.goBack()}
        />
      ) : null}
      <Appbar.Content
        title={options.title ?? route.name}
        titleStyle={styles.title}
      />
    </Appbar.Header>
  );
}

export function TabHeader({
  navigation,
  route,
  options,
}: BottomTabHeaderProps) {
  return (
    <Appbar.Header style={styles.header}>
      <Appbar.Content
        title={options.title ?? route.name}
        titleStyle={styles.title}
      />
      <Appbar.Action
        testID="header-settings-button"
        icon="cog-outline"
        accessibilityLabel="Settings"
        onPress={() => navigation.navigate('Settings')}
      />
    </Appbar.Header>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  title: { fontWeight: '700', fontSize: 20, color: colors.text },
});
