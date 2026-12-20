import { RefObject, useCallback, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/types';

/**
 * A started bill only lives on its screen, so leaving would lose it.
 * Returns a function to call right before leaving on purpose.
 */
export function useDiscardWarning<Name extends keyof RootStackParamList>(
  navigation: NativeStackNavigationProp<RootStackParamList, Name>,
  hasItems: boolean,
  submitLockRef: RefObject<boolean>,
): () => void {
  const allowLeaveRef = useRef(false);

  useEffect(() => {
    return navigation.addListener('beforeRemove', event => {
      if (!hasItems || allowLeaveRef.current) {
        return;
      }
      event.preventDefault();
      // The bill may already be saved, so wait for the answer
      if (submitLockRef.current) {
        return;
      }
      Alert.alert(
        'Discard this bill?',
        'The items you added will be removed.',
        [
          { text: 'Keep billing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => {
              allowLeaveRef.current = true;
              navigation.dispatch(event.data.action);
            },
          },
        ],
      );
    });
  }, [navigation, hasItems, submitLockRef]);

  return useCallback(() => {
    allowLeaveRef.current = true;
  }, []);
}
