import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Sharing from 'expo-sharing';
import Download from 'lucide-react-native/icons/download';
import Share2 from 'lucide-react-native/icons/share-2';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { api, downloadPdf } from '../../api/client';
import type { Transaction } from '../../api/types';
import Button from '../../components/Button';
import { ErrorState, Loading, Notice, StatusPill } from '../../components/Primitives';
import { Footer, Header, Screen } from '../../components/Screen';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, radius, shadow, type } from '../../theme';
import { formatAmount, formatDate, formatKES } from '../../utils/format';
import { amountInWords } from '../../utils/words';
import { Monogram } from '../../components/Brand';

export default function ReceiptScreen({ route }: NativeStackScreenProps<RootParamList, 'Receipt'>) {
  const { t } = useTranslation();
  const { reference } = route.params;
  const [tx, setTx] = useState<Transaction | null>(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setTx(await api<Transaction>(`/api/transactions/history/${reference}/`));
    } catch (e: any) {
      setError(e.message);
    }
  }, [reference]);

  useEffect(() => { load(); }, [load]);

  const download = async () => {
    setDownloading(true);
    try {
      const uri = await downloadPdf(`/api/payments/receipt/${reference}/`, `NC_Receipt_${reference}.pdf`);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: t('receipt.title'), UTI: 'com.adobe.pdf' });
      }
    } catch (e: any) {
      Alert.alert(t('receipt.title'), e.message || t('receipt.download_failed'));
    } finally {
      setDownloading(false);
    }
  };

  const shareText = () => {
    if (!tx) return;
    Share.share({
      message: t('receipt.share_text', {
        ref: tx.reference,
        amount: formatKES(tx.total_amount),
        church: tx.church_name ?? '',
        date: formatDate(tx.paid_at || tx.created_at),
        code: tx.mpesa_receipt_number || '—',
      }),
    });
  };

  if (error) return <Screen><Header title={t('receipt.title')} /><ErrorState message={error} onRetry={load} /></Screen>;
  if (!tx) return <Screen><Header title={t('receipt.title')} /><Loading /></Screen>;

  const completed = tx.status === 'COMPLETED';

  return (
    <Screen bg={colors.receiptBg}>
      <Header title={t('receipt.title')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16, gap: 14 }}>
        {!completed && (
          <Notice tone={tx.status === 'FAILED' ? 'danger' : 'primary'}>
            {tx.status === 'FAILED' ? `${t('receipt.not_completed')}${tx.failure_reason ? ` (${tx.failure_reason})` : ''}` : t('receipt.pending')}
          </Notice>
        )}
        <View style={styles.paper} accessible accessibilityLabel={`${t('receipt.official')} ${tx.reference}, ${formatKES(tx.total_amount)}`}>
          <View style={styles.head}>
            <Monogram inverse />
            <Text style={[type.bodyStrong, { fontSize: 15, marginTop: 6, textAlign: 'center' }]}>{t('common.church_name')}</Text>
            <Text style={[type.caption, { color: colors.text2, textAlign: 'center' }]}>{t('common.conference')} · P.O. Box 285, Nyamira</Text>
            {completed ? <Text style={styles.official}>{t('receipt.official')}</Text> : <View style={{ marginTop: 8 }}><StatusPill status={tx.status} /></View>}
          </View>

          <View style={styles.meta}>
            <Meta label={t('receipt.received_from')} value={tx.member_name} />
            <Meta label={t('receipt.church')} value={tx.church_name ?? '—'} />
            <Meta label={t('receipt.date')} value={formatDate(tx.paid_at || tx.created_at)} />
            <Meta label={t('receipt.mpesa_code')} value={tx.mpesa_receipt_number || '—'} mono />
          </View>

          <View>
            {tx.allocations.map((a) => (
              <View key={a.category_id} style={styles.line}>
                <Text style={[styles.lineText, { flex: 1 }]}>
                  {a.category_name}{a.custom_description ? <Text style={{ color: colors.muted }}> — {a.custom_description}</Text> : null}
                </Text>
                <Text style={styles.lineText}>{formatAmount(a.amount, 2)}</Text>
              </View>
            ))}
            <View style={styles.totalLine}>
              <Text style={styles.totalText}>{t('receipt.total')}</Text>
              <Text style={styles.totalText}>{formatAmount(tx.total_amount, 2)}</Text>
            </View>
          </View>
          <Text style={[type.caption, { color: colors.text2 }]}>
            <Text style={{ color: colors.muted }}>{t('receipt.in_words')}</Text> {amountInWords(Number(tx.total_amount))}
          </Text>
          <View style={styles.foot}>
            <Text style={styles.footText}>{t('receipt.receipt_no', { ref: tx.reference })}</Text>
            <Text style={styles.footText}>{t('receipt.issued')}</Text>
          </View>
        </View>
      </ScrollView>
      {completed && (
        <Footer style={{ flexDirection: 'row', paddingHorizontal: 20 }}>
          <Button title={t('receipt.share')} variant="secondary" size="md" icon={<Share2 size={20} color={colors.ink} strokeWidth={2} />} onPress={shareText} style={{ flex: 1 }} />
          <Button title={t('receipt.download')} size="md" icon={<Download size={20} color="#FFFFFF" strokeWidth={2} />} onPress={download} loading={downloading} style={{ flex: 1 }} />
        </Footer>
      )}
    </Screen>
  );
}

function Meta({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={{ width: '50%', paddingRight: 8, marginBottom: 12 }}>
      <Text style={type.caption}>{label}</Text>
      <Text style={[styles.metaValue, mono && { letterSpacing: 0.6 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 20, gap: 16, ...shadow.card },
  head: { alignItems: 'center', gap: 2, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.borderStrong, borderStyle: 'dashed' },
  official: { marginTop: 8, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1, color: colors.primary },
  meta: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: -12 },
  metaValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink, marginTop: 2 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.divider },
  lineText: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  totalLine: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 2, borderTopColor: colors.ink },
  totalText: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
  foot: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderStrong, borderStyle: 'dashed', gap: 8 },
  footText: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, flexShrink: 1 },
});
