import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Info from 'lucide-react-native/icons/info';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';

import type { TxStatus } from '../api/types';
import { colors, fonts, radius, type } from '../theme';
import Button from './Button';

export function Card({ children, style, padded = true }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  return <View style={[styles.card, padded && { padding: 16 }, style]}>{children}</View>;
}

export function Divider({ inset = 0 }: { inset?: number }) {
  return <View style={{ height: 1, backgroundColor: colors.divider, marginLeft: inset }} />;
}

const pill: Record<TxStatus, { fg: string; bg: string }> = {
  COMPLETED: { fg: colors.primary, bg: colors.primaryTint },
  PENDING: { fg: colors.warn, bg: colors.warnTint },
  FAILED: { fg: colors.text2, bg: colors.neutralTint },
  REVIEW: { fg: colors.warn, bg: colors.warnTint },
};

export function StatusPill({ status }: { status: TxStatus }) {
  const { t } = useTranslation();
  const p = pill[status] ?? pill.PENDING;
  return (
    <View style={[styles.pill, { backgroundColor: p.bg }]}>
      <Text style={[styles.pillText, { color: p.fg }]}>{t(`common.status.${status}`)}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected ? styles.chipOn : styles.chipOff, pressed && { opacity: 0.8 }]}
    >
      <Text style={[styles.chipText, { color: selected ? '#FFFFFF' : colors.ink2 }]}>{label}</Text>
    </Pressable>
  );
}

export function TintChip({ label, onPress }: { label: string; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.chip, { backgroundColor: colors.primaryTint }, pressed && { opacity: 0.8 }]}>
      <Text style={[styles.chipText, { color: colors.primaryDeep }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, error, hint, style, inputStyle, ...input }: Omit<TextInputProps, 'style'> & { label: string; error?: string; hint?: string; style?: StyleProp<ViewStyle>; inputStyle?: TextInputProps['style'] }) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={[{ gap: 8 }, style]}>
      <Text style={type.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        {...input}
        onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        style={[styles.input, { borderColor: error ? colors.danger : focused ? colors.primary : colors.borderStrong, borderWidth: focused || error ? 2 : 1.5 }, inputStyle]}
      />
      {error ? <Text style={[type.small, { color: colors.danger }]}>{error}</Text> : hint ? <Text style={type.small}>{hint}</Text> : null}
    </View>
  );
}

export function Notice({ children, icon, tone = 'primary' }: { children: React.ReactNode; icon?: React.ReactNode; tone?: 'primary' | 'danger' }) {
  const danger = tone === 'danger';
  return (
    <View style={[styles.notice, danger && { backgroundColor: colors.dangerTint, borderColor: '#F5C6C0' }]}>
      {icon ?? (danger ? <CircleAlert size={20} color={colors.danger} /> : <Info size={20} color={colors.primary} />)}
      <Text style={[type.small, { flex: 1, color: danger ? colors.danger : colors.ink2, lineHeight: 21 }]}>{children}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={[styles.center, { paddingHorizontal: 32, gap: 16 }]}>
      <CircleAlert size={36} color={colors.danger} />
      <Text style={[type.body, { textAlign: 'center' }]}>{message}</Text>
      {onRetry ? <Button title={t('common.retry')} variant="secondary" size="md" onPress={onRetry} style={{ alignSelf: 'stretch' }} /> : null}
    </View>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <View style={[styles.center, { paddingHorizontal: 32, gap: 8, paddingVertical: 48 }]}>
      <Text style={[type.h3, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[type.small, { textAlign: 'center' }]}>{body}</Text> : null}
      {action ? <View style={{ marginTop: 12, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 }}>
      <Text style={type.overline}>{children}</Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, alignSelf: 'flex-end' },
  pillText: { fontFamily: fonts.semibold, fontSize: 12 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.primary },
  chipOff: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  chipText: { fontFamily: fonts.semibold, fontSize: 14 },
  input: { minHeight: 56, paddingHorizontal: 16, fontFamily: fonts.medium, fontSize: 18, color: colors.ink, backgroundColor: colors.surface, borderRadius: radius.lg },
  notice: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colors.primaryTint, borderWidth: 1, borderColor: colors.primaryTintBorder, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
