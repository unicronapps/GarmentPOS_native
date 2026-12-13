import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
      <Text style={styles.label}>Optional Photo per Colour</Text>
      {colours.map(colour => {
        const key = colour.trim().toLowerCase();
        const photoUri = photosByColour[key];
        const fileName = photoUri ? photoUri.split('/').pop() ?? photoUri : null;

        return (
          <View key={key} style={styles.row}>
            <View style={styles.info}>
              <Text style={styles.colourName}>{colour}</Text>
              <Text style={styles.photoStatus} numberOfLines={1}>
                {fileName ? `Attached: ${fileName}` : 'No photo selected'}
              </Text>
            </View>
            <View style={styles.actions}>
              <Pressable
                testID={`pick-photo-${colour}`}
                disabled={disabled}
                onPress={() => onPickPhoto(colour)}
                style={({ pressed }) => [
                  styles.pickButton,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.pickButtonText}>
                  {photoUri ? 'Change' : 'Add Photo'}
                </Text>
              </Pressable>
              {photoUri ? (
                <Pressable
                  testID={`remove-photo-${colour}`}
                  disabled={disabled}
                  onPress={() => onRemovePhoto(colour)}
                  style={({ pressed }) => [
                    styles.removeButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.removeButtonText}>Remove</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  colourName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  photoStatus: {
    fontSize: 12,
    color: '#64748B',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pickButton: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pickButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1D4ED8',
  },
  removeButton: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  removeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
  pressed: {
    opacity: 0.8,
  },
});
