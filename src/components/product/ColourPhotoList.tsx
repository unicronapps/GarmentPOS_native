import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import { colors } from '../../theme';
import { layout } from '../../theme/layout';
import { IconBubble } from '../ui';

interface ColourPhotoListProps {
  colours: string[];
  photosByColour: Record<string, string>;
  disabled?: boolean;
  onPickPhoto: (colour: string) => void;
  onRemovePhoto: (colour: string) => void;
}

export function ColourPhotoList({
  colours,
  photosByColour,
  disabled = false,
  onPickPhoto,
  onRemovePhoto,
}: ColourPhotoListProps) {
  return (
    <View style={styles.container}>
      <Text variant="titleSmall">Photo per Colour (optional)</Text>
      {colours.map(colour => {
        const key = colour.trim().toLowerCase();
        const photoUri = photosByColour[key];
        const fileName = photoUri ? photoUri.split('/').pop() ?? photoUri : null;

        return (
          <View key={key} style={styles.row}>
            <IconBubble
              icon={photoUri ? 'image-check-outline' : 'image-outline'}
              tone={photoUri ? 'success' : 'neutral'}
              size={36}
            />
            <View style={layout.flex}>
              <Text variant="titleSmall" style={layout.bold}>
                {colour}
              </Text>
              <Text variant="bodySmall" style={layout.muted} numberOfLines={1}>
                {fileName ? `Attached: ${fileName}` : 'No photo selected'}
              </Text>
            </View>
            <Button
              testID={`pick-photo-${colour}`}
              compact
              disabled={disabled}
              onPress={() => onPickPhoto(colour)}
            >
              {photoUri ? 'Change' : 'Add Photo'}
            </Button>
            {photoUri ? (
              <IconButton
                testID={`remove-photo-${colour}`}
                icon="close"
                size={18}
                iconColor={colors.danger}
                style={styles.remove}
                accessibilityLabel={`Remove ${colour} photo`}
                disabled={disabled}
                onPress={() => onRemovePhoto(colour)}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  remove: { margin: 0 },
});
