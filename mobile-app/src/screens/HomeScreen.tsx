import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import ChurchIcon from 'lucide-react-native/icons/church';
import Heart from 'lucide-react-native/icons/heart';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';

import { api } from '../api/client';
import type { Category, Paginated, Summary, Transaction } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import Button from '../components/Button';
import { ErrorState, Loading, StatusPill } from '../components/Primitives';
import { Screen } from '../components/Screen';
import { useFocusData } from '../hooks/useApi';
import type { RootParamList, TabParamList } from '../navigation/types';
import { colors, fonts, radius, type } from '../theme';
import { formatAmount, formatKES, formatShortDayTime, initials, toNumber } from '../utils/format';

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, 'Home'>, NativeStackScreenProps<RootParamList>>;

export function TxRow({ tx, onPress, last }: { tx: Transaction; onPress: () => void; last?: boolean }) {
  const failed = tx.status === 'FAILED';
  const funds = tx.allocations.map((a) => a.category_name).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${funds}, ${formatKES(tx.total_amount)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.txRow, !last && styles.txDivider, pressed && { backgroundColor: colors.surfaceAlt }]}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[type.bodyStrong, { fontSize: 15 }, failed && { color: colors.text2 }]} numberOfLines={1}>{funds}</Text>
        <Text style={type.caption}>
          {formatShortDayTime(tx.created_at)}{tx.mpesa_receipt_number ? ` · ${tx.mpesa_receipt_number}` : ''}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Text style={[styles.txAmount, failed && { color: colors.muted, textDecorationLine: 'line-through' }]}>{formatAmount(tx.total_amount)}</Text>
        <StatusPill status={tx.status} />
      </View>
    </Pressable>
  );
}

export default function HomeScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { data, error, refreshing, reload, retry } = useFocusData(async () => {
    const [summary, history, categories] = await Promise.all([
      api<Summary>('/api/me/summary/'),
      api<Paginated<Transaction>>('/api/transactions/history/'),
      api<Category[]>('/api/categories/'),
    ]);
    return { summary, recent: history.results.slice(0, 3), categories };
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? t('home.morning') : hour < 17 ? t('home.afternoon') : t('home.evening');

  if (error && !data) return <Screen edges={['top']}><ErrorState message={error} onRetry={retry} /></Screen>;
  if (!data) return <Screen edges={['top']}><Loading /></Screen>;

  const { summary, recent, categories } = data;
  const total = toNumber(summary.total);
  const tithePct = total > 0 ? (toNumber(summary.tithe) / total) * 100 : 0;
  const quick = categories.filter((c) => !c.requires_description).slice(0, 3);
  const openReceipt = (tx: Transaction) => navigation.navigate('Receipt', { reference: tx.reference });

  return (
    <Screen edges={['top']}>
      <StatusBar barStyle="dark-content" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.primary} colors={[colors.primary]} />}
      >
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[type.body, { fontSize: 15 }]}>{greeting}</Text>
            <Text style={[type.h1, { fontSize: 26 }]} accessibilityRole="header">{profile ? `${profile.first_name} ${profile.last_name}` : ''}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('tabs.profile')} onPress={() => navigation.navigate('Profile')} style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(profile?.first_name, profile?.last_name)}</Text>
          </Pressable>
        </View>
        {profile?.local_church_name ? (
          <View style={styles.churchChip}>
            <ChurchIcon size={16} color={colors.primary} strokeWidth={2} />
            <Text style={styles.churchChipText} numberOfLines={1}>{profile.local_church_name} · {t('church.district', { name: profile.district_name })}</Text>
          </View>
        ) : null}

        <View style={styles.summary}>
          <View style={styles.summaryTop}>
            <Text style={[type.small, { color: colors.onDeepMuted }]}>{t('home.your_giving', { year: summary.year })}</Text>
            <Pressable accessibilityRole="link" hitSlop={10} onPress={() => navigation.navigate('Statement', { year: summary.year })}>
              <Text style={styles.summaryLink}>{t('home.statement')}</Text>
            </Pressable>
          </View>
          <Text style={[type.amountL, { color: '#FFFFFF' }]}>{formatKES(summary.total)}</Text>
          <View style={styles.bar}>
            <View style={{ width: `${tithePct}%`, backgroundColor: '#FFFFFF' }} />
            <View style={{ width: `${total > 0 ? 100 - tithePct : 0}%`, backgroundColor: colors.accentSoft }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 20 }}>
            <Legend color="#FFFFFF" label={t('home.tithe', { amount: formatAmount(summary.tithe) })} />
            <Legend color={colors.accentSoft} label={t('home.offerings', { amount: formatAmount(summary.offerings) })} />
          </View>
        </View>

        <View style={{ paddingHorizontal: 24, paddingTop: 16 }}>
          <Button title={t('home.give_now')} icon={<Heart size={22} color="#FFFFFF" strokeWidth={2} />} onPress={() => navigation.navigate('Give')} />
        </View>

        {quick.length > 0 && (
          <View style={styles.section}>
            <Text style={type.h3}>{t('home.quick_give')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {quick.map((c) => (
                <Pressable
                  key={c.id}
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('Give', { preselect: c.id })}
                  style={({ pressed }) => [styles.quick, pressed && { backgroundColor: colors.surfaceAlt }]}
                >
                  <Text style={[type.label, { color: colors.ink }]} numberOfLines={2}>{c.name}</Text>
                  {c.description ? <Text style={type.caption} numberOfLines={1}>{c.description}</Text> : null}
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={type.h3}>{t('home.recent')}</Text>
            {recent.length > 0 && (
              <Pressable accessibilityRole="link" hitSlop={10} onPress={() => navigation.navigate('History')}>
                <Text style={[type.label, { color: colors.primary }]}>{t('home.see_all')}</Text>
              </Pressable>
            )}
          </View>
          {recent.length === 0 ? (
            <Text style={[type.small, { paddingVertical: 8 }]}>{t('home.no_gifts')}</Text>
          ) : (
            <View style={styles.list}>
              {recent.map((tx, i) => <TxRow key={tx.reference} tx={tx} last={i === recent.length - 1} onPress={() => openReceipt(tx)} />)}
            </View>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: '#FFFFFF' }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 16 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 15, color: '#FFFFFF' },
  churchChip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginHorizontal: 24, marginTop: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, maxWidth: '88%' },
  churchChipText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink2, flexShrink: 1 },
  summary: { marginHorizontal: 24, marginTop: 20, backgroundColor: colors.primaryDeep, borderRadius: radius.xxl, padding: 22, gap: 16 },
  summaryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLink: { fontFamily: fonts.semibold, fontSize: 13, color: '#FFFFFF', textDecorationLine: 'underline' },
  bar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.15)' },
  section: { paddingHorizontal: 24, paddingTop: 22, gap: 10 },
  quick: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 12, gap: 6, minHeight: 72 },
  list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, overflow: 'hidden' },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  txDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  txAmount: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
});
