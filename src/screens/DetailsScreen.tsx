import React from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button } from 'react-native-paper';
import { StateView } from '../components/ui';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Details'>;

export function DetailsScreen({ navigation }: Props) {
  return (
    <StateView title="Details">
      <Button
        mode="contained"
        icon="arrow-left"
        onPress={() => navigation.goBack()}
      >
        Go Back
      </Button>
    </StateView>
  );
}
