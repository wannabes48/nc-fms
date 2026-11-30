import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Check from 'lucide-react-native/icons/check';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import FileText from 'lucide-react-native/icons/file-text';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { Card, Divider } from '../../components/Primitives';
import { Footer, Screen } from '../../components/Screen';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, type } from '../../theme';
import { formatAmount, formatDateTime, formatKES } from '../../utils/format';

/** Payment received / not completed / under review. */
export default function ResultScreen({ navigation, route }: NativeStackScreenProps<RootParamList, 'Result'>) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { variant, reference, amount, lines, mpesaCode, paidAt, reason } = route.params;

  // Rebuild the tabs so the Give form starts empty after a gift.
  const goHome = () => navigation.reset({ index: 0, routes: [{ name: 'Tabs', params: { screen: 'Home' } }] });

  if (variant === 'failed') {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.badge, { backgroundColor: colors.dangerTint }]}><CircleAlert size={40} color={colors.danger} strokeWidth={2.2} /></View>
          <Text style={[type.h1, styles.center]} accessibilityRole="header">{t('result.failed_title')}</Text>
          <Text style={[type.body, styles.center]}>
            {reason || t('result.failed_body')} <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{t('result.no_money')}</Text>
          </Text>
          <Card style={{ alignSelf: 'stretch', marginTop: 16, gap: 10 }}>
            <Text style={[type.label, { color: colors.ink, fontFamily: fonts.bold, fontSize: 15 }]}>{t('result.reasons')}</Text>
            {['reason1', 'reason2', 'reason3'].map((k) => (
              <Text key={k} style={[type.body, { fontSize: 15, color: colors.ink2 }]}>•  {t(`result.${k}`)}</Text>
            ))}
          </Card>
          <Text style={[type.caption, styles.center]}>{t('result.saved_as', { ref: reference })}</Text>
        </ScrollView>
        <Footer>
          <Button title={t('result.try_again')} onPress={() => navigation.replace('Confirm', { lines })} />
          <Button title={t('result.other_number')} variant="secondary" size="md" onPress={() => navigation.replace('Confirm', { lines, editPhone: true })} />
        </Footer>
      </Screen>
    );
  }

  if (variant === 'review') {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.badge, { backgroundColor: colors.warnTint }]}><CircleAlert size={40} color={colors.warn} strokeWidth={2.2} /></View>
          <Text style={[type.h1, styles.center]} accessibilityRole="header">{t('result.review_title')}</Text>
          <Text style={[type.body, styles.center]}>{t('result.review_body')}</Text>
          <Text style={[type.caption, styles.center]}>Ref {reference}{mpesaCode ? ` · ${mpesaCode}` : ''}</Text>
        </ScrollView>
        <Footer><Button title={t('common.done')} onPress={goHome} /></Footer>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={[styles.badge, { backgroundColor: colors.primary }]}><Check size={44} color="#FFFFFF" strokeWidth={2.6} /></View>
        <Text style={[type.h1, styles.center, { marginTop: 12 }]} accessibilityRole="header">
          {profile?.first_name ? t('result.thanks', { name: profile.first_name }) : t('result.thanks_plain')}
        </Text>
        <Text style={[type.body, styles.center]}>
          {t('result.received', { amount: formatKES(amount), church: profile?.local_church_name ?? '' })}
          {profile?.sms_receipts ? ` ${t('result.sms_note')}` : ''}
        </Text>

        <Card padded={false} style={{ alignSelf: 'stretch', marginTop: 16, paddingHorizontal: 16 }}>
          {lines.map((l) => (
            <View key={l.categoryId}>
              <Row label={l.categoryName} value={formatAmount(l.amount, 2)} />
              <Divider />
            </View>
          ))}
          {mpesaCode ? (<><Row label={t('result.mpesa_code')} value={mpesaCode} mono /><Divider /></>) : null}
          <Row label={t('result.date')} value={formatDateTime(paidAt || new Date().toISOString())} />
        </Card>
      </ScrollView>
      <Footer>
        <Button
          title={t('result.view_receipt')}
          icon={<FileText size={20} color="#FFFFFF" strokeWidth={2} />}
          onPress={() => navigation.reset({ index: 1, routes: [{ name: 'Tabs', params: { screen: 'Home' } }, { name: 'Receipt', params: { reference } }] })}
        />
        <Button title={t('common.done')} variant="secondary" size="md" onPress={goHome} />
      </Footer>
    </Screen>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[type.body, { fontSize: 15 }]}>{label}</Text>
      <Text style={[styles.value, mono && { letterSpacing: 0.6 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: 72, alignItems: 'center', gap: 12, paddingBottom: 16 },
  badge: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13, gap: 12 },
  value: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
});
