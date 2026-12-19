import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import {
  ActivityIndicator,
  Button,
  Chip,
  Icon,
  IconButton,
  Searchbar,
  Text,
  TouchableRipple,
} from 'react-native-paper';
import { colors, radius, spacing, Tone, tones } from '../../theme';
import { haptics } from '../../utils/feedback';

/** Marigold button reserved for starting or finishing a sale. */
export function SellButton({
  testID,
  icon,
  loading,
  disabled,
  style,
  onPress,
  children,
}: {
  testID?: string;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      testID={testID}
      mode="contained"
      icon={icon}
      buttonColor={colors.accent}
      textColor={colors.onAccent}
      loading={loading}
      disabled={disabled}
      style={[styles.sellButton, style]}
      contentStyle={styles.sellButtonContent}
      labelStyle={styles.sellButtonLabel}
      onPress={onPress}
    >
      {children}
    </Button>
  );
}

/** Two or three equal choices that switch what the screen shows. */
export function SegmentedControl<Value extends string>({
  value,
  options,
  onChange,
}: {
  value: Value;
  options: Array<{ value: Value; label: string; testID?: string }>;
  onChange: (value: Value) => void;
}) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            testID={option.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.segment, selected && styles.segmentSelected]}
            onPress={() => {
              haptics.tap();
              onChange(option.value);
            }}
          >
            <Text
              variant="titleSmall"
              numberOfLines={1}
              style={[
                styles.segmentLabel,
                selected && styles.segmentLabelSelected,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Row that opens another screen. */
export function LinkRow({
  testID,
  icon,
  title,
  description,
  onPress,
}: {
  testID?: string;
  icon: string;
  title: string;
  description?: string;
  onPress: () => void;
}) {
  return (
    <RowCard
      testID={testID}
      icon={icon}
      onPress={onPress}
      right={<Icon source="chevron-right" size={24} color={colors.textMuted} />}
    >
      <Text variant="titleSmall" style={styles.linkTitle}>
        {title}
      </Text>
      {description ? (
        <Text variant="bodySmall" style={styles.optionDescription}>
          {description}
        </Text>
      ) : null}
    </RowCard>
  );
}

/** Titled card that groups related content on a screen. */
export function Section({
  title,
  icon,
  right,
  testID,
  style,
  children,
}: {
  title?: string;
  icon?: string;
  right?: React.ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  return (
    <View style={[styles.card, styles.sectionContent, style]} testID={testID}>
      {title ? (
        <View style={styles.sectionHeader}>
          {icon ? (
            <Icon source={icon} size={20} color={colors.primary} />
          ) : null}
          <Text variant="titleMedium" style={styles.sectionTitle}>
            {title}
          </Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** List row card with a leading icon; tappable when `onPress` is given. */
export function RowCard({
  testID,
  icon,
  tone = 'primary',
  onPress,
  right,
  children,
}: {
  testID?: string;
  icon?: string;
  tone?: Tone;
  onPress?: () => void;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      android_ripple={{ color: colors.primaryContainer }}
      style={[styles.card, styles.rowContent]}
      onPress={onPress}
    >
      {icon ? <IconBubble icon={icon} tone={tone} /> : null}
      <View style={styles.rowBody}>{children}</View>
      {right}
    </Pressable>
  );
}

export function IconBubble({
  icon,
  tone = 'primary',
  size = 40,
}: {
  icon: string;
  tone?: Tone;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.bubble,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: tones[tone].container,
        },
      ]}
    >
      <Icon source={icon} size={size * 0.55} color={tones[tone].accent} />
    </View>
  );
}

/** Small coloured label. `testID` lands on the text so its content is queryable. */
export function Pill({
  tone = 'neutral',
  testID,
  children,
}: {
  tone?: Tone;
  testID?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.pill, { backgroundColor: tones[tone].container }]}>
      <Text
        testID={testID}
        variant="labelMedium"
        style={[styles.pillText, { color: tones[tone].foreground }]}
      >
        {children}
      </Text>
    </View>
  );
}

export function StatTile({
  label,
  tone = 'primary',
  valueTestID,
  children,
}: {
  label: string;
  tone?: Tone;
  valueTestID?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.stat, { backgroundColor: tones[tone].container }]}>
      <Text variant="labelMedium" style={{ color: tones[tone].foreground }}>
        {label}
      </Text>
      <Text
        testID={valueTestID}
        variant="titleMedium"
        numberOfLines={1}
        style={[styles.statValue, { color: tones[tone].foreground }]}
      >
        {children}
      </Text>
    </View>
  );
}

export function InfoRow({
  label,
  valueTestID,
  emphasis = false,
  valueColor,
  children,
}: {
  label: string;
  valueTestID?: string;
  emphasis?: boolean;
  valueColor?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.infoRow}>
      <Text
        variant={emphasis ? 'titleMedium' : 'bodyMedium'}
        style={emphasis ? styles.infoLabelStrong : styles.infoLabel}
      >
        {label}
      </Text>
      <Text
        testID={valueTestID}
        selectable
        variant={emphasis ? 'titleLarge' : 'bodyMedium'}
        style={[
          styles.infoValue,
          emphasis && styles.infoValueStrong,
          valueColor ? { color: valueColor } : null,
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

const NOTICE_ICONS: Record<Tone, string> = {
  primary: 'information-outline',
  success: 'check-circle-outline',
  warning: 'alert-outline',
  danger: 'alert-circle-outline',
  neutral: 'information-outline',
};

/** Inline message block for errors, warnings and hints. */
export function Notice({
  tone,
  testID,
  textTestID,
  icon,
  children,
}: {
  tone: Tone;
  testID?: string;
  textTestID?: string;
  icon?: string;
  children: React.ReactNode;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.notice, { backgroundColor: tones[tone].container }]}
    >
      <Icon
        source={icon ?? NOTICE_ICONS[tone]}
        size={20}
        color={tones[tone].accent}
      />
      <Text
        testID={textTestID}
        variant="bodyMedium"
        style={[styles.noticeText, { color: tones[tone].foreground }]}
      >
        {children}
      </Text>
    </View>
  );
}

/** Full-area loading, empty or error placeholder. */
export function StateView({
  testID,
  loading = false,
  icon = 'information-outline',
  tone = 'neutral',
  title,
  message,
  actionTestID,
  onRetry,
  children,
}: {
  testID?: string;
  loading?: boolean;
  icon?: string;
  tone?: Tone;
  title?: string;
  message?: string;
  actionTestID?: string;
  onRetry?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.state} testID={testID}>
      {loading ? (
        <ActivityIndicator size="large" />
      ) : (
        <IconBubble icon={icon} tone={tone} size={64} />
      )}
      {title ? (
        <Text variant="titleMedium" style={styles.stateTitle}>
          {title}
        </Text>
      ) : null}
      {message ? (
        <Text variant="bodyMedium" style={styles.stateMessage}>
          {message}
        </Text>
      ) : null}
      {onRetry ? (
        <Button
          testID={actionTestID}
          mode="contained-tonal"
          icon="refresh"
          onPress={onRetry}
        >
          Retry
        </Button>
      ) : null}
      {children}
    </View>
  );
}

export function SearchField({
  testID,
  value,
  onChangeText,
  placeholder,
}: {
  testID?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
}) {
  return (
    <Searchbar
      testID={testID}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoCapitalize="none"
      autoCorrect={false}
      style={styles.search}
      inputStyle={styles.searchInput}
    />
  );
}

/** Selectable chip with a light haptic tick. */
export function SelectChip({
  testID,
  selected,
  disabled,
  onPress,
  children,
}: {
  testID?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Chip
      testID={testID}
      mode="outlined"
      selected={selected}
      disabled={disabled}
      style={[styles.chip, selected && styles.chipSelected]}
      textStyle={selected ? styles.chipTextSelected : styles.chipText}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
    >
      {children}
    </Chip>
  );
}

/** Radio-style choice inside a dialog. */
export function OptionRow({
  testID,
  icon,
  title,
  description,
  selected,
  disabled,
  onPress,
}: {
  testID?: string;
  icon?: string;
  title: string;
  description?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableRipple
      testID={testID}
      borderless
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      style={[
        styles.option,
        selected && styles.optionSelected,
        disabled && styles.optionDisabled,
      ]}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
    >
      <View style={styles.optionContent}>
        {icon ? <Icon source={icon} size={24} color={colors.primary} /> : null}
        <View style={styles.optionText}>
          <Text variant="titleSmall">{title}</Text>
          {description ? (
            <Text variant="bodySmall" style={styles.optionDescription}>
              {description}
            </Text>
          ) : null}
        </View>
        <Icon
          source={selected ? 'radiobox-marked' : 'radiobox-blank'}
          size={22}
          color={selected ? colors.primary : colors.textMuted}
        />
      </View>
    </TouchableRipple>
  );
}

export function QtyStepper({
  value,
  valueTestID,
  decrementTestID,
  incrementTestID,
  decrementDisabled,
  incrementDisabled,
  onDecrement,
  onIncrement,
}: {
  value: number;
  valueTestID: string;
  decrementTestID: string;
  incrementTestID: string;
  decrementDisabled?: boolean;
  incrementDisabled?: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
}) {
  return (
    <View style={styles.stepper}>
      <IconButton
        testID={decrementTestID}
        icon="minus"
        size={18}
        style={styles.stepperButton}
        accessibilityLabel="Decrease quantity"
        disabled={decrementDisabled}
        onPress={() => {
          haptics.tap();
          onDecrement();
        }}
      />
      <Text
        testID={valueTestID}
        variant="titleMedium"
        style={styles.stepperText}
      >
        {value}
      </Text>
      <IconButton
        testID={incrementTestID}
        icon="plus"
        size={18}
        style={styles.stepperButton}
        accessibilityLabel="Increase quantity"
        disabled={incrementDisabled}
        onPress={() => {
          haptics.tap();
          onIncrement();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  segments: {
    flexDirection: 'row',
    padding: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.border,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  segmentSelected: { backgroundColor: colors.surface },
  segmentLabel: { fontWeight: '600', color: colors.textSecondary },
  segmentLabelSelected: { fontWeight: '700', color: colors.primary },
  linkTitle: { fontWeight: '700', color: colors.text },
  sellButton: { borderRadius: radius.md },
  sellButtonContent: { minHeight: 54, paddingHorizontal: spacing.sm },
  sellButtonLabel: { fontSize: 17, lineHeight: 24, fontWeight: '800' },
  card: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  sectionContent: { padding: spacing.lg, gap: spacing.md },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 28,
  },
  sectionTitle: { flex: 1, fontWeight: '700', color: colors.text },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBody: { flex: 1, gap: 3 },
  bubble: { alignItems: 'center', justifyContent: 'center' },
  pill: {
    alignSelf: 'center',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { fontWeight: '700' },
  stat: {
    flex: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  statValue: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  infoLabel: { color: colors.textMuted },
  infoLabelStrong: { color: colors.text, fontWeight: '700' },
  infoValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  infoValueStrong: { fontWeight: '700', color: colors.primary },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noticeText: { flex: 1 },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  stateTitle: { fontWeight: '700', textAlign: 'center' },
  stateMessage: { textAlign: 'center', color: colors.textMuted },
  search: {
    height: 50,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: { minHeight: 0, height: 46, fontSize: 15 },
  chip: { backgroundColor: colors.surface, borderColor: colors.border },
  chipSelected: {
    backgroundColor: colors.primaryContainer,
    borderColor: colors.primary,
  },
  chipText: { color: colors.textSecondary },
  chipTextSelected: { color: colors.onPrimaryContainer, fontWeight: '700' },
  option: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryContainer,
  },
  optionDisabled: { opacity: 0.5 },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: 14,
  },
  optionText: { flex: 1, gap: 2 },
  optionDescription: { color: colors.textSecondary },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  stepperButton: { margin: 0, width: 44, height: 44 },
  stepperText: {
    minWidth: 26,
    textAlign: 'center',
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
