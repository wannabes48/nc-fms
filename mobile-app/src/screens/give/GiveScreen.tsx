import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Check from 'lucide-react-native/icons/check';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, LayoutAnimation, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '../../api/client';
import type { Category, GiftLine } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { Chip, EmptyState, ErrorState, Loading, TintChip } from '../../components/Primitives';
import { Header, Screen } from '../../components/Screen';
import { useFocusData } from '../../hooks/useApi';
import type { RootParamList, TabParamList } from '../../navigation/types';
import { colors, fonts, radius, type } from '../../theme';
import { formatAmount, formatDate, formatKES } from '../../utils/format';

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, 'Give'>, NativeStackScreenProps<RootParamList>>;

export const MIN_GIFT = 10;
type Entry = { amount: number; description: string };

export default function GiveScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { data: categories, error, refreshing, reload, retry } = useFocusData(() => api<Category[]>('/api/categories/'));
  const [entries, setEntries] = useState<Record<number, Entry>>({});
  const [formError, setFormError] = useState('');

  // Quick give from Home opens this tab with one fund ticked.
  const preselect = route.params?.preselect;
  useEffect(() => {
    if (preselect && categories?.some((c) => c.id === preselect)) {
      setEntries((prev) => (prev[preselect] ? prev : { ...prev, [preselect]: { amount: 0, description: '' } }));
      navigation.setParams({ preselect: undefined });
    }
  }, [preselect, categories, navigation]);

  // Drop funds that have since closed.
  useEffect(() => {
    if (!categories) return;
    setEntries((prev) => {
      const open = new Set(categories.map((c) => c.id));
      const next = Object.fromEntries(Object.entries(prev).filter(([id]) => open.has(Number(id))));
      return Object.keys(next).length === Object.keys(prev).length ? prev : next;
    });
  }, [categories]);

  const toggle = (c: Category) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setFormError('');
    setEntries((prev) => {
      const next = { ...prev };
      if (next[c.id]) delete next[c.id];
      else next[c.id] = { amount: 0, description: '' };
      return next;
    });
  };
  const setAmount = (id: number, amount: number) => setEntries((p) => ({ ...p, [id]: { ...p[id], amount: Math.min(amount, 999999) } }));
  const setDescription = (id: number, description: string) => setEntries((p) => ({ ...p, [id]: { ...p[id], description } }));

  const lines: GiftLine[] = useMemo(() => (categories ?? [])
    .filter((c) => entries[c.id]?.amount > 0)
    .map((c) => ({ categoryId: c.id, categoryName: c.name, amount: entries[c.id].amount, description: entries[c.id].description.trim() || undefined })), [categories, entries]);
  const total = lines.reduce((s, l) => s + l.amount, 0);

  const review = () => {
    const missing = (categories ?? []).find((c) => c.requires_description && entries[c.id]?.amount > 0 && !entries[c.id].description.trim());
    if (missing) return setFormError(t('give.need_description', { name: missing.name }));
    if (total < MIN_GIFT) return setFormError(t('give.min', { min: MIN_GIFT }));
    setFormError('');
    navigation.navigate('Confirm', { lines });
  };

  const totalLabel = lines.length === 0 ? t('give.total_none') : lines.length === 1 ? t('give.total_one') : t('give.total', { count: lines.length });

  return (
    <Screen edges={['top']}>
      <Header title={t('give.title')} subtitle={t('give.subtitle', { church: profile?.local_church_name ?? '' })} showBack={false} />
      {error && !categories ? (
        <ErrorState message={error} onRetry={retry} />
      ) : !categories ? (
        <Loading />
      ) : categories.length === 0 ? (
        <EmptyState title={t('give.no_categories')} />
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}
            keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.primary} colors={[colors.primary]} />}
          >
            {categories.map((c) => {
              const entry = entries[c.id];
              const on = !!entry;
              return (
                <View key={c.id} style={[styles.card, on && styles.cardOn]}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={c.name}
                    onPress={() => toggle(c)}
                    style={styles.cardHead}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={type.bodyStrong}>{c.name}</Text>
                      {c.description || c.ends_on ? (
                        <Text style={type.caption}>{c.ends_on ? t('give.until', { date: formatDate(c.ends_on) }) : c.description}</Text>
                      ) : null}
                    </View>
                    <View style={[styles.tick, on ? styles.tickOn : null]}>{on && <Check size={16} color="#FFFFFF" strokeWidth={3} />}</View>
                  </Pressable>

                  {on && (
                    <View style={{ gap: 12 }}>
                      {c.requires_description && (
                        <TextInput
                          value={entry.description}
                          onChangeText={(v) => setDescription(c.id, v)}
                          placeholder={t('give.describe')}
                          placeholderTextColor={colors.faint}
                          accessibilityLabel={t('give.describe')}
                          style={styles.describe}
                          maxLength={120}
                        />
                      )}
                      <View style={styles.amountBox}>
                        <Text style={styles.currency}>KES</Text>
                        <TextInput
                          value={entry.amount ? formatAmount(entry.amount) : ''}
                          onChangeText={(v) => setAmount(c.id, parseInt(v.replace(/\D/g, ''), 10) || 0)}
                          keyboardType="number-pad"
                          placeholder="0"
                          placeholderTextColor={colors.faint}
                          accessibilityLabel={t('give.amount_label', { name: c.name })}
                          autoFocus={!entry.amount}
                          style={styles.amountInput}
                        />
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {[100, 500, 1000].map((add) => (
                          <TintChip key={add} label={`+${formatAmount(add)}`} onPress={() => setAmount(c.id, (entry.amount || 0) + add)} />
                        ))}
                        <View style={{ marginLeft: 'auto' }}>
                          <Chip label={t('give.clear')} onPress={() => setAmount(c.id, 0)} />
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            {formError ? <Text style={[type.small, { color: colors.danger }]}>{formError}</Text> : null}
            <View style={styles.totalRow}>
              <Text style={[type.body, { fontSize: 15 }]}>{totalLabel}</Text>
              <Text style={styles.total}>{formatKES(total)}</Text>
            </View>
            <Button title={t('give.review')} onPress={review} disabled={total === 0} />
          </View>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, padding: 16, gap: 12 },
  cardOn: { borderWidth: 2, borderColor: colors.primary, paddingVertical: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
  tick: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  amountBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 52 },
  currency: { fontFamily: fonts.semibold, fontSize: 15, color: colors.muted },
  amountInput: { flex: 1, fontFamily: fonts.bold, fontSize: 24, color: colors.ink, paddingVertical: 8, fontVariant: ['tabular-nums'] },
  describe: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 16, color: colors.ink, backgroundColor: colors.bg },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14, gap: 12 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  total: { fontFamily: fonts.bold, fontSize: 24, letterSpacing: -0.2, color: colors.ink, fontVariant: ['tabular-nums'] },
});
