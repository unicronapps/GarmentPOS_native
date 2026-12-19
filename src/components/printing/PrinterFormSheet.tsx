import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { colors } from '../../theme';
import { layout } from '../../theme/layout';
import { LabelSize, PaperWidth, SavedPrinter } from '../../types/printer';
import { AppModal, FormField, SegmentedControl } from '../ui';

const LIMITS: Record<keyof LabelSize, [number, number]> = {
  widthMm: [25, 110],
  heightMm: [20, 150],
  gapMm: [0, 10],
};

interface PrinterFormSheetProps {
  /** Mount with a new `key` per printer: the fields start from this. */
  printer: SavedPrinter;
  isNew: boolean;
  onSave: (printer: SavedPrinter) => void;
  onRemove: () => void;
  onClose: () => void;
}

export function PrinterFormSheet({
  printer,
  isNew,
  onSave,
  onRemove,
  onClose,
}: PrinterFormSheetProps) {
  const [name, setName] = useState(printer.name);
  const [language, setLanguage] = useState(printer.language);
  const [paperWidth, setPaperWidth] = useState(printer.paperWidth);
  const [sizeText, setSizeText] = useState({
    widthMm: String(printer.labelSize.widthMm),
    heightMm: String(printer.labelSize.heightMm),
    gapMm: String(printer.labelSize.gapMm),
  });
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    const labelSize = {
      widthMm: Number(sizeText.widthMm),
      heightMm: Number(sizeText.heightMm),
      gapMm: Number(sizeText.gapMm),
    };
    if (language === 'tspl') {
      const isValid = (Object.keys(LIMITS) as Array<keyof LabelSize>).every(
        key =>
          sizeText[key].trim() !== '' &&
          labelSize[key] >= LIMITS[key][0] &&
          labelSize[key] <= LIMITS[key][1],
      );
      if (!isValid) {
        setError('Use width 25-110, height 20-150 and gap 0-10 mm.');
        return;
      }
    }
    onSave({
      ...printer,
      name: name.trim() || printer.name,
      language,
      paperWidth,
      labelSize: language === 'tspl' ? labelSize : printer.labelSize,
    });
  };

  const sizeField = (key: keyof LabelSize, label: string) => (
    <FormField
      testID={`printer-label-${key}`}
      label={label}
      style={layout.flex}
      value={sizeText[key]}
      onChangeText={text => {
        setSizeText(prev => ({ ...prev, [key]: text }));
        setError(null);
      }}
      keyboardType="decimal-pad"
    />
  );

  return (
    <AppModal
      visible
      variant="sheet"
      title={isNew ? 'Set up printer' : 'Edit printer'}
      testID="printer-form-sheet"
      closeTestID="printer-form-close"
      scrollable
      onClose={onClose}
      footer={
        <>
          {isNew ? null : (
            <Button
              testID="printer-remove"
              textColor={colors.danger}
              contentStyle={styles.button}
              onPress={onRemove}
            >
              Remove
            </Button>
          )}
          <Button
            testID="printer-save"
            mode="contained"
            style={layout.flex}
            contentStyle={styles.button}
            onPress={handleSave}
          >
            Save
          </Button>
        </>
      }
    >
      <FormField
        testID="printer-name-input"
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Counter printer"
      />

      <View style={layout.stack}>
        <Text variant="titleSmall">What kind of printer is it?</Text>
        <SegmentedControl
          value={language}
          onChange={setLanguage}
          options={[
            {
              value: 'escpos',
              label: 'Receipt roll',
              testID: 'printer-type-escpos',
            },
            {
              value: 'tspl',
              label: 'Label stickers',
              testID: 'printer-type-tspl',
            },
          ]}
        />
        <Text variant="bodySmall" style={layout.muted}>
          {language === 'escpos'
            ? 'Prints bills, and labels on plain roll paper. Uses ESC/POS.'
            : 'Prints barcode stickers only. Uses TSPL.'}
        </Text>
      </View>

      {language === 'escpos' ? (
        <View style={layout.stack}>
          <Text variant="titleSmall">Paper width</Text>
          <SegmentedControl
            value={String(paperWidth)}
            onChange={value => setPaperWidth(Number(value) as PaperWidth)}
            options={[
              {
                value: '58',
                label: '58 mm (2 inch)',
                testID: 'printer-paper-58',
              },
              {
                value: '80',
                label: '80 mm (3 inch)',
                testID: 'printer-paper-80',
              },
            ]}
          />
        </View>
      ) : (
        <View style={layout.stack}>
          <Text variant="titleSmall">Sticker size in mm</Text>
          <View style={layout.rowTop}>
            {sizeField('widthMm', 'Width')}
            {sizeField('heightMm', 'Height')}
            {sizeField('gapMm', 'Gap')}
          </View>
          {error ? (
            <Text
              variant="bodySmall"
              style={styles.error}
              testID="printer-form-error"
            >
              {error}
            </Text>
          ) : null}
        </View>
      )}
    </AppModal>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48 },
  error: { color: colors.danger },
});
