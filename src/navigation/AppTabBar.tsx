import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { CommonActions } from '@react-navigation/native';
import { Icon, Text } from 'react-native-paper';
import { useKeyboardVisible } from '../hooks/useKeyboardVisible';
import { colors } from '../theme';
import { haptics } from '../utils/feedback';
import { MainTabParamList } from './types';

const TAB_ICONS: Record<
  keyof MainTabParamList,
  { focused: string; unfocused: string }
> = {
  Home: { focused: 'home', unfocused: 'home-outline' },
  Bills: { focused: 'receipt-text', unfocused: 'receipt-text-outline' },
  NewBill: { focused: 'plus', unfocused: 'plus' },
  Products: { focused: 'hanger', unfocused: 'hanger' },
  Customers: {
    focused: 'account-group',
    unfocused: 'account-group-outline',
  },
};

const DOCK_HEIGHT = 68;
const DOCK_PADDING = 6;
const ACTION_SIZE = 60;
/** How far the New Bill button rises above the dock. */
const ACTION_RISE = 22;
const INDICATOR_WIDTH = 52;

/** Floating dock with a sliding highlight and a raised New Bill button. */
export function AppTabBar({
  navigation,
  state,
  descriptors,
  insets,
}: BottomTabBarProps) {
  const keyboardVisible = useKeyboardVisible();
  const [dockWidth, setDockWidth] = useState(0);
  const position = useRef(new Animated.Value(state.index)).current;

  useEffect(() => {
    Animated.spring(position, {
      toValue: state.index,
      useNativeDriver: true,
      speed: 18,
      bounciness: 7,
    }).start();
  }, [position, state.index]);

  // Leaves the room to the search results while typing
  if (keyboardVisible) {
    return null;
  }

  const tabWidth = (dockWidth - DOCK_PADDING * 2) / state.routes.length;
  const indicatorOffset = DOCK_PADDING + (tabWidth - INDICATOR_WIDTH) / 2;

  return (
    <View
      style={[styles.container, { paddingBottom: Math.max(insets.bottom, 12) }]}
    >
      <View
        style={styles.content}
        accessibilityRole="tablist"
        onLayout={event => setDockWidth(event.nativeEvent.layout.width)}
      >
        <View style={styles.dock} />
        {dockWidth > 0 ? (
          <Animated.View
            style={[
              styles.indicator,
              {
                transform: [
                  {
                    translateX: position.interpolate({
                      inputRange: [0, 1],
                      outputRange: [
                        indicatorOffset,
                        indicatorOffset + tabWidth,
                      ],
                    }),
                  },
                ],
              },
            ]}
          />
        ) : null}

        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const label = descriptors[route.key].options.title ?? route.name;
          const icons = TAB_ICONS[route.name as keyof MainTabParamList];

          if (route.name === 'NewBill') {
            return (
              <Pressable
                key={route.key}
                testID={`tab-${route.name}`}
                accessibilityRole="button"
                accessibilityLabel={label}
                style={styles.actionTab}
                onPress={() => {
                  haptics.tap();
                  navigation.navigate('CreateBill');
                }}
              >
                {({ pressed }) => (
                  <>
                    <View
                      style={[styles.action, pressed && styles.actionPressed]}
                    >
                      <Icon
                        source={icons.focused}
                        size={32}
                        color={colors.onAccent}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.2}
                      style={[styles.label, styles.actionLabel]}
                    >
                      {label}
                    </Text>
                  </>
                )}
              </Pressable>
            );
          }

          return (
            <Pressable
              key={route.key}
              testID={`tab-${route.name}`}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              style={({ pressed }) => [
                styles.tab,
                pressed && styles.tabPressed,
              ]}
              onPress={() => {
                haptics.tap();
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.dispatch({
                    ...CommonActions.navigate(route.name, route.params),
                    target: state.key,
                  });
                }
              }}
              onLongPress={() =>
                navigation.emit({ type: 'tabLongPress', target: route.key })
              }
            >
              <View style={styles.icon}>
                <Icon
                  source={focused ? icons.focused : icons.unfocused}
                  size={23}
                  color={focused ? colors.accent : colors.onInkMuted}
                />
              </View>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={[styles.label, focused && styles.labelFocused]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 12,
    backgroundColor: colors.background,
  },
  // Includes the raised button: Android ignores touches outside a parent
  content: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 520,
    paddingHorizontal: DOCK_PADDING,
    height: DOCK_HEIGHT + ACTION_RISE,
  },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: DOCK_HEIGHT,
    borderRadius: 26,
    backgroundColor: colors.ink,
    elevation: 10,
    shadowColor: colors.ink,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: DOCK_HEIGHT - 10 - 32,
    width: INDICATOR_WIDTH,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.inkRaised,
    elevation: 10,
    shadowColor: 'transparent',
  },
  tab: {
    flex: 1,
    height: DOCK_HEIGHT,
    paddingTop: 10,
    alignItems: 'center',
    // Android draws by elevation, so tabs must match the dock to stay on top
    elevation: 10,
    shadowColor: 'transparent',
  },
  tabPressed: { opacity: 0.6 },
  icon: { height: 32, justifyContent: 'center' },
  label: {
    marginTop: 1,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.onInkMuted,
  },
  labelFocused: { color: colors.onInk, fontWeight: '700' },
  actionTab: {
    flex: 1,
    height: DOCK_HEIGHT + ACTION_RISE,
    alignItems: 'center',
    elevation: 10,
    shadowColor: 'transparent',
  },
  action: {
    width: ACTION_SIZE,
    height: ACTION_SIZE,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.background,
    backgroundColor: colors.accent,
  },
  actionPressed: { transform: [{ scale: 0.92 }] },
  actionLabel: { marginTop: 5, color: colors.onInk },
});
