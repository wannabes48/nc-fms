import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { colors, fonts, radius } from '../theme';

type Variant = 'primary' | 'secondary' | 'inverse' | 'ghost' | 'danger';

interface Props {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  size?: 'lg' | 'md';
  accessibilityHint?: string;
}

const palette: Record<Variant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: '#FFFFFF' },
  secondary: { bg: colors.surface, fg: colors.ink, border: colors.borderStrong },
  inverse: { bg: '#FFFFFF', fg: colors.primaryDeep },
  ghost: { bg: 'transparent', fg: colors.primary },
  danger: { bg: colors.surface, fg: colors.danger, border: colors.border },
};

/** Standard button. While `loading`, it shows a spinner, keeps its size and ignores taps. */
export default function Button({ title, onPress, variant = 'primary', loading, disabled, icon, style, size = 'lg', accessibilityHint }: Props) {
  const p = palette[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        { minHeight: size === 'lg' ? 56 : 48, backgroundColor: p.bg },
        p.border ? { borderWidth: 1, borderColor: p.border } : null,
        disabled && !loading ? styles.disabled : null,
        pressed && !inactive ? styles.pressed : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <View style={styles.row}>
          {icon}
          <Text style={[styles.label, { color: p.fg, fontFamily: variant === 'primary' || variant === 'inverse' ? fonts.bold : fonts.semibold, fontSize: size === 'lg' ? 17 : 16 }]}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { textAlign: 'center' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
