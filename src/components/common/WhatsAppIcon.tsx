import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface WhatsAppIconProps {
  size?: number;
}

/**
 * Pure React Native WhatsApp speech-bubble icon (no external icon library required).
 */
export function WhatsAppIcon({ size = 20 }: WhatsAppIconProps) {
  const tailSize = Math.max(4, Math.round(size * 0.28));
  const glyphSize = Math.max(10, Math.round(size * 0.56));

  return (
    <View
      testID="whatsapp-icon"
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
        },
      ]}
    >
      <View
        style={[
          styles.bubble,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      >
        <Text style={[styles.glyph, { fontSize: glyphSize }]}>✆</Text>
      </View>
      <View
        style={[
          styles.tail,
          {
            borderTopWidth: tailSize,
            borderRightWidth: tailSize,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    backgroundColor: '#25D366',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: {
    color: '#FFFFFF',
    fontWeight: '700',
    lineHeight: undefined,
    includeFontPadding: false,
  },
  tail: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderTopColor: '#FFFFFF',
    borderRightColor: 'transparent',
    transform: [{ rotate: '15deg' }],
  },
});
