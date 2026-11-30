import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Sharing from 'expo-sharing';
import Download from 'lucide-react-native/icons/download';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api, downloadPdf } from '../../api/client';
import type { Summary } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { Card, ErrorState, Loading } from '../../components/Primitives';
import { Footer, Header, Screen } from '../../components/Screen';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, radius, type } from '../../theme';
import { formatAmount, formatDate, formatKES, toNumber } from '../../utils/format';

export default function StatementScreen({ route }: NativeStackScreenProps<RootParamList, 'Statement'>) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const [year, setYear] = useState(route.params?.year ?? new Date().getFullYear());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    setError('');
    setSummary(null);
    try {
      setSummary(await api<Summary>('/api/me/summary/', { query: { year } }));
    } catch (e: any) {
      setError(e.message);
    }
  }, [year]);

  useEffect(() => { load(); }, [load]);

  const download = async () => {
    setDownloading(true);
    try {
      const uri = await downloadPdf(`/api/me/statement/pdf/?year=${year}`, `NC_Statement_${year}.pdf`);
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: t('statement.title'), UTI: 'com.adobe.pdf' });
    } catch (e: any) {
      Alert.alert(t('statement.title'), e.message);
    } finally {
      setDownloading(false);
    }
  };

  const years = (summary?.years ?? [year]).slice(0, 3);
  const isCurrent = year === new Date().getFullYear();
  const range = `${formatDate(`${year}-01-01`, { day: 'numeric', month: 'short' })} – ${isCurrent ? formatDate(new Date().toISOString()) : formatDate(`${year}-12-31`)}`;
  const total = toNumber(summary?.total);

  return (
    <Screen>
      <Header title={t('statement.title')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 14 }}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {years.map((y) => {
            const on = y === year;
            return (
              <Pressable key={y} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setYear(y)} style={[styles.tab, on && styles.tabOn]}>
                <Text style={[styles.tabText, on && { color: colors.ink, fontFamily: fonts.bold }]}>{y}</Text>
              </Pressable>
            );
          })}
        </View>

        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !summary ? (
          <View style={{ height: 240 }}><Loading /></View>
        ) : (
          <>
            <Card style={{ padding: 20, gap: 6 }}>
              <Text style={type.small}>{t('statement.total', { range })}</Text>
              <Text style={type.amountL}>{formatKES(summary.total)}</Text>
              <Text style={type.small}>
                {summary.count === 1 ? t('statement.gifts_one', { church: profile?.local_church_name ?? '' }) : t('statement.gifts', { count: summary.count, church: profile?.local_church_name ?? '' })}
              </Text>
            </Card>

            <Card style={{ paddingHorizontal: 20, paddingVertical: 18, gap: 16 }}>
              <Text style={type.h3}>{t('statement.by_fund')}</Text>
              {summary.by_category.length === 0 ? (
                <Text style={type.small}>{t('statement.empty', { year })}</Text>
              ) : summary.by_category.map((c) => {
                const pct = total > 0 ? Math.max((toNumber(c.total) / total) * 100, 1.5) : 0;
                return (
                  <View key={c.id} style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                      <Text style={[type.body, { fontSize: 15, color: colors.ink, flex: 1 }]}>{c.name}</Text>
                      <Text style={styles.amount}>{formatAmount(c.total)}</Text>
                    </View>
                    <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
                  </View>
                );
              })}
            </Card>
            <Text style={type.caption}>{t('statement.note')}</Text>
          </>
        )}
      </ScrollView>
      <Footer>
        <Button
          title={t('statement.download', { year })}
          icon={<Download size={20} color="#FFFFFF" strokeWidth={2} />}
          onPress={download}
          loading={downloading}
          disabled={!summary || summary.count === 0}
        />
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: radius.md, padding: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.surface, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  tabText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text2 },
  amount: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary },
});
