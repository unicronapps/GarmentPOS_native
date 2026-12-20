import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import { colors } from '../../theme';
import { layout } from '../../theme/layout';
import { isRenderableUri } from '../../utils/stock';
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

        return (
          <View key={key} style={styles.row}>
            {photoUri && isRenderableUri(photoUri) ? (
              <Image
                testID={`photo-preview-${colour}`}
                source={{ uri: photoUri }}
                style={styles.preview}
                accessibilityLabel={`${colour} photo`}
              />
            ) : (
              <IconBubble icon="image-outline" tone="neutral" size={48} />
            )}
            <View style={layout.flex}>
              <Text variant="titleSmall" style={layout.bold}>
                {colour}
              </Text>
              <Text variant="bodySmall" style={layout.muted} numberOfLines={1}>
                {photoUri ? 'Photo added' : 'No photo selected'}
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
  preview: { width: 48, height: 48, borderRadius: 8 },
  remove: { margin: 0 },
});
