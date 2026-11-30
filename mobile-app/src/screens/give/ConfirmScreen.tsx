import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import ChurchIcon from 'lucide-react-native/icons/church';
import Smartphone from 'lucide-react-native/icons/smartphone';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { Card, Divider, Notice } from '../../components/Primitives';
import { Footer, Header, Screen } from '../../components/Screen';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, radius, type } from '../../theme';
import { formatAmount, formatKES } from '../../utils/format';
import { formatPhoneLocal, normalizePhone } from '../../utils/phone';

function newKey() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function ConfirmScreen({ navigation, route }: NativeStackScreenProps<RootParamList, 'Confirm'>) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { lines, editPhone } = route.params;
  const total = lines.reduce((s, l) => s + l.amount, 0);

  const [phone, setPhone] = useState(profile?.phone_number ?? '');
  const [editing, setEditing] = useState(!!editPhone);
  const [phoneInput, setPhoneInput] = useState(editPhone ? '' : formatPhoneLocal(profile?.phone_number ?? ''));
  const [phoneError, setPhoneError] = useState('');
  const [loading, setLoading] = useState(false);
  // One key per review: a double tap or a retry after a dropped connection cannot charge twice.
  const idempotencyKey = useMemo(newKey, []);

  const applyPhone = () => {
    const n = normalizePhone(phoneInput);
    if (!n) {
      setPhoneError(t('phone.invalid'));
      return false;
    }
    setPhone(n);
    setPhoneError('');
    setEditing(false);
    return true;
  };

  const pay = async () => {
    if (editing && !applyPhone()) return;
    const payPhone = editing ? normalizePhone(phoneInput)! : phone;
    setLoading(true);
    try {
      const res = await api<{ reference: string; phone_number: string }>('/api/payments/initiate/', {
        method: 'POST',
        body: {
          allocations: lines.map((l) => ({ category_id: l.categoryId, amount: String(l.amount), description: l.description ?? '' })),
          amount: String(total),
          phone: payPhone,
          idempotency_key: idempotencyKey,
        },
      });
      navigation.replace('Waiting', { reference: res.reference, amount: total, phone: res.phone_number, lines });
    } catch (e: any) {
      setLoading(false);
      if (e instanceof ApiError && e.status === 502 && e.data?.reference) {
        navigation.replace('Result', { variant: 'failed', reference: e.data.reference, amount: total, phone: payPhone, lines, reason: e.message });
      } else {
        Alert.alert(t('result.failed_title'), e.message);
      }
    }
  };

  return (
    <Screen>
      <Header title={t('confirm.title')} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 4, paddingVertical: 8 }}>
            <Text style={type.small}>{t('confirm.giving')}</Text>
            <Text style={type.amountXL} accessibilityRole="header">{formatKES(total)}</Text>
          </View>

          <Card padded={false} style={{ paddingHorizontal: 16 }}>
            {lines.map((l) => (
              <View key={l.categoryId}>
                <View style={styles.line}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lineText}>{l.categoryName}</Text>
                    {l.description ? <Text style={type.caption}>{l.description}</Text> : null}
                  </View>
                  <Text style={styles.lineAmount}>{formatAmount(l.amount, 2)}</Text>
                </View>
                <Divider />
              </View>
            ))}
            <View style={styles.line}>
              <Text style={[styles.lineText, { fontFamily: fonts.bold }]}>{t('confirm.total')}</Text>
              <Text style={styles.lineAmount}>{formatKES(total, 2)}</Text>
            </View>
          </Card>

          <Card padded={false} style={{ paddingHorizontal: 16 }}>
            <View style={styles.infoRow}>
              <ChurchIcon size={22} color={colors.primary} strokeWidth={1.8} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.caption}>{t('confirm.credited')}</Text>
                <Text style={styles.infoValue}>{profile?.local_church_name}{profile?.district_name ? `, ${t('church.district', { name: profile.district_name })}` : ''}</Text>
              </View>
            </View>
            <Divider />
            <View style={styles.infoRow}>
              <Smartphone size={22} color={colors.primary} strokeWidth={1.8} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.caption}>{t('confirm.pay_from')}</Text>
                {editing ? (
                  <TextInput
                    value={phoneInput}
                    onChangeText={(v) => { setPhoneInput(v); setPhoneError(''); }}
                    onSubmitEditing={applyPhone}
                    keyboardType="phone-pad"
                    autoFocus
                    placeholder="0712 345 678"
                    placeholderTextColor={colors.faint}
                    accessibilityLabel={t('confirm.phone_label')}
                    style={styles.phoneInput}
                  />
                ) : (
                  <Text style={styles.infoValue}>{formatPhoneLocal(phone)}</Text>
                )}
                {phoneError ? <Text style={[type.caption, { color: colors.danger }]}>{phoneError}</Text> : null}
              </View>
              {!editing && (
                <Pressable accessibilityRole="button" onPress={() => { setPhoneInput(formatPhoneLocal(phone)); setEditing(true); }} style={styles.change}>
                  <Text style={[type.label, { color: colors.primary, fontSize: 15 }]}>{t('confirm.change')}</Text>
                </Pressable>
              )}
            </View>
          </Card>

          <Notice>{t('confirm.note')}</Notice>
        </ScrollView>
        <Footer>
          <Button title={t('confirm.pay', { amount: formatKES(total) })} onPress={pay} loading={loading} />
        </Footer>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 16 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, gap: 12 },
  lineText: { fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  lineAmount: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  infoValue: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  phoneInput: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink, borderBottomWidth: 2, borderBottomColor: colors.primary, paddingVertical: 4, borderRadius: radius.sm },
  change: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
});
