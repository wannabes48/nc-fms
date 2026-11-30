import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';

import { api } from '../../api/client';
import type { Paginated, Summary, Transaction } from '../../api/types';
import Button from '../../components/Button';
import { Chip, EmptyState, ErrorState, Loading } from '../../components/Primitives';
import { Screen } from '../../components/Screen';
import type { RootParamList, TabParamList } from '../../navigation/types';
import { colors, fonts, radius, type } from '../../theme';
import { formatKES, monthKey, monthLabel, toNumber } from '../../utils/format';
import { TxRow } from '../HomeScreen';

type Props = CompositeScreenProps<BottomTabScreenProps<TabParamList, 'History'>, NativeStackScreenProps<RootParamList>>;
type Filter = 'all' | 'tithe' | 'offerings' | 'failed';

const filterQuery: Record<Filter, Record<string, string>> = {
  all: {},
  tithe: { kind: 'TITHE' },
  offerings: { kind: 'OFFERING' },
  failed: { status: 'FAILED' },
};

export default function HistoryScreen({ navigation }: Props) {
  const { t } = useTranslation();
  const [years, setYears] = useState<number[]>([new Date().getFullYear()]);
  const [year, setYear] = useState(new Date().getFullYear());
  const [picking, setPicking] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [items, setItems] = useState<Transaction[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const request = useRef(0);

  const load = useCallback(async (page = 1, mode: 'replace' | 'append' | 'refresh' = 'replace') => {
    const id = ++request.current;
    if (mode === 'refresh') setRefreshing(true);
    if (mode === 'append') setLoadingMore(true);
    try {
      const res = await api<Paginated<Transaction>>('/api/transactions/history/', { query: { year, page, ...filterQuery[filter] } });
      if (id !== request.current) return;
      setItems((prev) => (mode === 'append' && prev ? [...prev, ...res.results] : res.results));
      setNext(res.next ? page + 1 : null);
      setError('');
    } catch (e: any) {
      if (id === request.current && mode !== 'append') setError(e.message);
    } finally {
      if (id === request.current) {
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [year, filter]);

  useEffect(() => { setItems(null); load(); }, [load]);
  useFocusEffect(useCallback(() => {
    api<Summary>('/api/me/summary/').then((s) => setYears(s.years)).catch(() => {});
    if (items) load(1, 'refresh');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]));

  const sections = useMemo(() => {
    const groups = new Map<string, { title: string; total: number; data: Transaction[] }>();
    (items ?? []).forEach((tx) => {
      const key = monthKey(tx.created_at);
      if (!groups.has(key)) groups.set(key, { title: monthLabel(tx.created_at), total: 0, data: [] });
      const g = groups.get(key)!;
      g.data.push(tx);
      if (tx.status === 'COMPLETED') g.total += toNumber(tx.total_amount);
    });
    return [...groups.values()];
  }, [items]);

  const open = (tx: Transaction) => navigation.navigate('Receipt', { reference: tx.reference });

  return (
    <Screen edges={['top']}>
      <View style={styles.header}>
        <Text style={type.h1} accessibilityRole="header">{t('history.title')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t('history.year')} ${year}`} onPress={() => setPicking(true)} style={styles.yearBtn}>
          <Text style={[type.label, { color: colors.ink }]}>{year}</Text>
          <ChevronDown size={16} color={colors.ink} strokeWidth={2} />
        </Pressable>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {(['all', 'tithe', 'offerings', 'failed'] as Filter[]).map((f) => (
            <Chip key={f} label={t(`history.${f === 'failed' ? 'not_completed' : f}`)} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </ScrollView>
      </View>

      {error && !items ? (
        <ErrorState message={error} onRetry={() => load()} />
      ) : !items ? (
        <Loading />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(tx) => tx.reference}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(1, 'refresh')} tintColor={colors.primary} colors={[colors.primary]} />}
          onEndReached={() => { if (next && !loadingMore) load(next, 'append'); }}
          onEndReachedThreshold={0.4}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHead}>
              <Text style={type.overline}>{section.title}</Text>
              <Text style={styles.sectionTotal}>{formatKES(section.total)}</Text>
            </View>
          )}
          renderItem={({ item, index, section }) => (
            <View style={[styles.rowWrap, index === 0 && styles.first, index === section.data.length - 1 && styles.last]}>
              <TxRow tx={item} onPress={() => open(item)} last={index === section.data.length - 1} />
            </View>
          )}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} style={{ marginTop: 16 }} /> : null}
          ListEmptyComponent={
            filter === 'all' ? (
              <EmptyState title={t('history.empty_title')} body={t('history.empty_body')} action={<Button title={t('home.give_now')} onPress={() => navigation.navigate('Give')} />} />
            ) : (
              <EmptyState title={t('history.empty_filter')} />
            )
          }
        />
      )}

      <Modal visible={picking} transparent animationType="fade" onRequestClose={() => setPicking(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPicking(false)} accessibilityLabel={t('common.cancel')}>
          <View style={styles.sheet}>
            <Text style={[type.h3, { marginBottom: 8 }]}>{t('history.year')}</Text>
            {years.map((y) => (
              <Pressable key={y} accessibilityRole="radio" accessibilityState={{ checked: y === year }} onPress={() => { setYear(y); setPicking(false); }} style={styles.yearRow}>
                <Text style={[type.bodyStrong, y === year && { color: colors.primary }]}>{y}</Text>
                {y === year && <Check size={20} color={colors.primary} strokeWidth={2.5} />}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16 },
  yearBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  filters: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4, gap: 8 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 18, paddingBottom: 8, paddingHorizontal: 2 },
  sectionTotal: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text2, fontVariant: ['tabular-nums'] },
  rowWrap: { backgroundColor: colors.surface, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  last: { borderBottomWidth: 1, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  backdrop: { flex: 1, backgroundColor: 'rgba(28,29,26,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 36 },
  yearRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderBottomColor: colors.divider },
});
