import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SegmentedControl } from '../components/ui';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { spacing } from '../theme';
import { layout } from '../theme/layout';
import { BillsScreen } from './BillsScreen';
import { ReturnsScreen } from './ReturnsScreen';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Bills'>,
  NativeStackScreenProps<RootStackParamList>
>;

/** Returns always start from a bill, so both lists share one tab. */
export function BillsTabScreen(props: Props) {
  const [segment, setSegment] = useState<'bills' | 'returns'>('bills');
  return (
    <View style={layout.screen}>
      <View style={styles.segments}>
        <SegmentedControl
          value={segment}
          onChange={setSegment}
          options={[
            { value: 'bills', label: 'Bills', testID: 'bills-segment-bills' },
            {
              value: 'returns',
              label: 'Returns',
              testID: 'bills-segment-returns',
            },
          ]}
        />
      </View>
      {segment === 'bills' ? (
        <BillsScreen {...props} />
      ) : (
        <ReturnsScreen {...props} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  segments: { paddingHorizontal: spacing.lg },
});
