import { Alert } from 'react-native';

// Two alerts in a row, so a destructive action can't happen by accident
export function confirmTwice(title: string, message: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Continue',
      style: 'destructive',
      onPress: () =>
        Alert.alert('Are you sure?', 'This cannot be undone.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Yes, clear all', style: 'destructive', onPress: onConfirm },
        ]),
    },
  ]);
}