import React from 'react';
import { View } from 'react-native';
import { Icon } from 'react-native-paper';

interface WhatsAppIconProps {
  size?: number;
  color?: string;
}

export function WhatsAppIcon({
  size = 20,
  color = '#FFFFFF',
}: WhatsAppIconProps) {
  return (
    <View testID="whatsapp-icon">
      <Icon source="whatsapp" size={size} color={color} />
    </View>
  );
}
