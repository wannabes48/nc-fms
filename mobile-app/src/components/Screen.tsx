import { useNavigation } from '@react-navigation/native';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, type } from '../theme';

export function Screen({ children, bg = colors.bg, edges = ['top', 'bottom'], style }: {
  children: React.ReactNode;
  bg?: string;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: bg }, style]}>
      {children}
    </SafeAreaView>
  );
}

export function BackButton({ onPress, color = colors.ink }: { onPress?: () => void; color?: string }) {
  const navigation = useNavigation();
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      hitSlop={8}
      onPress={onPress ?? (() => navigation.goBack())}
      style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
    >
      <ChevronLeft size={26} color={color} strokeWidth={2} />
    </Pressable>
  );
}

/** Back arrow + title row used on inner screens (Give, Review, Receipt…). */
export function Header({ title, subtitle, onBack, showBack = true }: { title: string; subtitle?: string; onBack?: () => void; showBack?: boolean }) {
  return (
    <View style={[styles.header, !showBack && { paddingLeft: 24 }]}>
      {showBack ? <BackButton onPress={onBack} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={type.h2} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={type.caption} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

/** Back arrow, "Step x of 4" and a progress bar, for sign-up. */
export function StepHeader({ step, total = 4, onBack, showBack = true }: { step: number; total?: number; onBack?: () => void; showBack?: boolean }) {
  const { t } = useTranslation();
  return (
    <View>
      <View style={styles.stepRow}>
        {showBack ? <BackButton onPress={onBack} /> : <View style={{ width: 44, height: 44 }} />}
        <Text style={styles.stepText}>{t('common.step_of', { step, total })}</Text>
      </View>
      <View style={styles.progress} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: step }}>
        {Array.from({ length: total }).map((_, i) => (
          <View key={i} style={[styles.progressPart, { backgroundColor: i < step ? colors.primary : colors.border }]} />
        ))}
      </View>
    </View>
  );
}

/** Content above a pinned footer button. */
export function Footer({ children, style, bordered }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; bordered?: boolean }) {
  return (
    <View style={[styles.footer, bordered && styles.footerBorder, style]}>{children}</View>
  );
}

const styles = StyleSheet.create({
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  stepText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted, paddingRight: 12 },
  progress: { flexDirection: 'row', gap: 6, paddingHorizontal: 24, marginTop: 8 },
  progressPart: { flex: 1, height: 4, borderRadius: 2 },
  footer: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 16, gap: 10 },
  footerBorder: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
});
