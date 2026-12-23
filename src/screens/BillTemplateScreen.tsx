import React, { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, IconButton, Switch, Text } from 'react-native-paper';
import {
  FormField,
  KeyboardScreen,
  Section,
  StateView,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { RootStackParamList } from '../navigation/types';
import {
  BillTemplate,
  BillTemplateLine,
  DEFAULT_BILL_TEMPLATE,
  loadBillTemplate,
  MAX_TEMPLATE_LINE_LENGTH,
  MAX_TEMPLATE_LINES,
  newTemplateLine,
  printedLines,
  saveBillTemplate,
} from '../storage/billTemplateStorage';
import { colors, radius, spacing } from '../theme';
import { layout } from '../theme/layout';
import { haptics, notifyError, notifySuccess } from '../utils/feedback';

type Props = NativeStackScreenProps<RootStackParamList, 'BillTemplate'>;
type LinesKey = 'headers' | 'footers';
type FlagKey = 'showAddress' | 'showPhone' | 'showGstin';

/** Lets the shop choose the extra lines at the top and bottom of its bills. */
export function BillTemplateScreen({ navigation }: Props) {
  const { tenant, store } = useAuth();
  const [saved, setSaved] = useState<BillTemplate | null>(null);
  const [template, setTemplate] = useState<BillTemplate | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const allowLeaveRef = useRef(false);

  useEffect(() => {
    let active = true;
    loadBillTemplate().then(loaded => {
      if (active) {
        setSaved(loaded);
        setTemplate(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const isDirty =
    template !== null && JSON.stringify(template) !== JSON.stringify(saved);

  useEffect(() => {
    return navigation.addListener('beforeRemove', event => {
      if (!isDirty || allowLeaveRef.current) {
        return;
      }
      event.preventDefault();
      Alert.alert('Discard changes?', 'Your bill template is not saved.', [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            allowLeaveRef.current = true;
            navigation.dispatch(event.data.action);
          },
        },
      ]);
    });
  }, [navigation, isDirty]);

  if (!template) {
    return <StateView loading message="Loading bill template..." />;
  }

  const update = (change: Partial<BillTemplate>) =>
    setTemplate(prev => (prev ? { ...prev, ...change } : prev));

  const updateLines = (
    key: LinesKey,
    change: (lines: BillTemplateLine[]) => BillTemplateLine[],
  ) => setTemplate(prev => (prev ? { ...prev, [key]: change(prev[key]) } : prev));

  const addLine = (key: LinesKey) => {
    haptics.tap();
    updateLines(key, lines => [...lines, newTemplateLine()]);
  };
  const editLine = (key: LinesKey, id: string, text: string) =>
    updateLines(key, lines =>
      lines.map(line => (line.id === id ? { ...line, text } : line)),
    );
  const toggleLine = (key: LinesKey, id: string) => {
    haptics.tap();
    updateLines(key, lines =>
      lines.map(line =>
        line.id === id ? { ...line, visible: !line.visible } : line,
      ),
    );
  };
  const deleteLine = (key: LinesKey, id: string) => {
    haptics.tap();
    updateLines(key, lines => lines.filter(line => line.id !== id));
  };

  const handleSave = async () => {
    // Blank lines would only print as gaps
    const cleaned: BillTemplate = {
      ...template,
      headers: template.headers.filter(line => line.text.trim()),
      footers: template.footers.filter(line => line.text.trim()),
    };
    setIsSaving(true);
    try {
      await saveBillTemplate(cleaned);
      setSaved(cleaned);
      setTemplate(cleaned);
      notifySuccess('Bill template saved');
    } catch {
      notifyError('Not saved', 'The bill template could not be saved.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () =>
    Alert.alert(
      'Reset the template?',
      'Your header and footer lines will be replaced by the default.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => setTemplate(DEFAULT_BILL_TEMPLATE),
        },
      ],
    );

  const storeName = store?.name ?? tenant?.storeName ?? 'Your store';
  const storeLines = [
    template.showAddress ? store?.address : null,
    template.showPhone && (store?.phone ?? tenant?.phoneNumber)
      ? `Phone: ${store?.phone ?? tenant?.phoneNumber}`
      : null,
    template.showGstin && store?.gstin ? `GSTIN: ${store.gstin}` : null,
  ].filter((line): line is string => Boolean(line));

  const renderLines = (key: LinesKey, title: string, icon: string) => {
    const lines = template[key];
    const prefix = key === 'headers' ? 'header' : 'footer';
    return (
      <Section
        title={title}
        icon={icon}
        testID={`template-${prefix}s`}
        right={
          <Text variant="labelMedium" style={layout.muted}>
            {lines.length}/{MAX_TEMPLATE_LINES}
          </Text>
        }
      >
        {lines.length === 0 ? (
          <Text variant="bodySmall" style={layout.muted}>
            No {prefix} lines yet.
          </Text>
        ) : null}
        {lines.map((line, index) => (
          <View
            key={line.id}
            style={[styles.lineRow, !line.visible && styles.hiddenLine]}
          >
            <FormField
              testID={`template-${prefix}-input-${index}`}
              label={line.visible ? `Line ${index + 1}` : 'Hidden'}
              value={line.text}
              maxLength={MAX_TEMPLATE_LINE_LENGTH}
              autoCapitalize="sentences"
              onChangeText={text => editLine(key, line.id, text)}
              style={layout.flex}
            />
            <IconButton
              testID={`template-${prefix}-toggle-${index}`}
              icon={line.visible ? 'eye-outline' : 'eye-off-outline'}
              iconColor={line.visible ? colors.primary : colors.textMuted}
              accessibilityLabel={line.visible ? 'Hide line' : 'Show line'}
              style={styles.lineButton}
              onPress={() => toggleLine(key, line.id)}
            />
            <IconButton
              testID={`template-${prefix}-delete-${index}`}
              icon="delete-outline"
              iconColor={colors.danger}
              accessibilityLabel="Delete line"
              style={styles.lineButton}
              onPress={() => deleteLine(key, line.id)}
            />
          </View>
        ))}
        <Button
          testID={`template-${prefix}-add`}
          mode="outlined"
          icon="plus"
          disabled={lines.length >= MAX_TEMPLATE_LINES}
          style={styles.addButton}
          onPress={() => addLine(key)}
        >
          Add {prefix} line
        </Button>
      </Section>
    );
  };

  const renderFlag = (key: FlagKey, label: string, value?: string | null) => (
    <View style={styles.flagRow}>
      <View style={layout.flex}>
        <Text variant="titleSmall" style={layout.bold}>
          {label}
        </Text>
        <Text variant="bodySmall" style={layout.muted} numberOfLines={1}>
          {value || 'Not added in store details'}
        </Text>
      </View>
      <Switch
        testID={`template-${key}`}
        value={template[key]}
        onValueChange={on => {
          haptics.tap();
          update({ [key]: on });
        }}
      />
    </View>
  );

  return (
    <KeyboardScreen
      footer={
        <>
          <Button
            testID="template-reset"
            mode="text"
            disabled={isSaving}
            onPress={handleReset}
          >
            Reset
          </Button>
          <Button
            testID="template-save"
            mode="contained"
            icon="content-save-outline"
            loading={isSaving}
            disabled={!isDirty || isSaving}
            style={layout.flex}
            contentStyle={styles.saveContent}
            onPress={handleSave}
          >
            Save template
          </Button>
        </>
      }
    >
      {/* Live preview of the paper bill */}
      <View style={styles.paper} testID="template-preview">
        <Text variant="titleMedium" style={styles.paperTitle}>
          {storeName}
        </Text>
        {[...storeLines, ...printedLines(template.headers)].map(
          (line, index) => (
            <Text key={index} variant="bodySmall" style={styles.paperCenter}>
              {line}
            </Text>
          ),
        )}
        <View style={styles.paperRule} />
        <Text variant="bodySmall" style={styles.paperBold}>
          Bill No: 1024
        </Text>
        <View style={styles.paperPair}>
          <Text variant="bodySmall" style={styles.paperText}>
            2 x 499.00
          </Text>
          <Text variant="bodySmall" style={styles.paperText}>
            998.00
          </Text>
        </View>
        <View style={styles.paperRule} />
        <View style={styles.paperPair}>
          <Text variant="titleSmall" style={styles.paperBold}>
            TOTAL
          </Text>
          <Text variant="titleSmall" style={styles.paperBold}>
            ₹998
          </Text>
        </View>
        <View style={styles.paperRule} />
        {printedLines(template.footers).map((line, index) => (
          <Text key={index} variant="bodySmall" style={styles.paperCenter}>
            {line}
          </Text>
        ))}
      </View>
      <Text variant="bodySmall" style={[layout.muted, styles.previewNote]}>
        Preview. Used for printed and WhatsApp bills on this phone.
      </Text>

      <Section title="Store details" icon="storefront-outline">
        {renderFlag('showAddress', 'Address', store?.address)}
        {renderFlag(
          'showPhone',
          'Phone',
          store?.phone ?? tenant?.phoneNumber,
        )}
        {renderFlag('showGstin', 'GSTIN', store?.gstin)}
      </Section>

      {renderLines('headers', 'Header lines', 'format-align-top')}
      {renderLines('footers', 'Footer lines', 'format-align-bottom')}
    </KeyboardScreen>
  );
}

const styles = StyleSheet.create({
  paper: {
    gap: 2,
    padding: spacing.lg,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.outline,
  },
  paperTitle: { textAlign: 'center', fontWeight: '800', color: colors.text },
  paperCenter: { textAlign: 'center', color: colors.textSecondary },
  paperText: { color: colors.textSecondary, fontVariant: ['tabular-nums'] },
  paperBold: { fontWeight: '700', color: colors.text },
  paperPair: { ...layout.rowBetween },
  paperRule: {
    marginVertical: spacing.xs,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.outline,
  },
  previewNote: { textAlign: 'center', marginTop: -spacing.xs },
  flagRow: { ...layout.row, gap: spacing.md },
  lineRow: { ...layout.row, gap: 0 },
  hiddenLine: { opacity: 0.5 },
  lineButton: { margin: 0, width: 40, height: 40 },
  addButton: { borderRadius: radius.md, borderStyle: 'dashed' },
  saveContent: { minHeight: 48 },
});
