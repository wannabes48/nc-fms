import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import { Footer, Screen, StepHeader } from '../../components/Screen';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, radius, type } from '../../theme';
import { formatPhoneIntl } from '../../utils/phone';

// The backend currently accepts one fixed code (OTP_TEST_CODE). Change to 6 when SMS codes go live.
export const OTP_LENGTH = 4;
const RESEND_SECONDS = 45;

export default function OtpScreen({ navigation, route }: NativeStackScreenProps<RootParamList, 'Otp'>) {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const { phone } = route.params;
  const inputRef = useRef<TextInput>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [seconds, setSeconds] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  const verify = async (value = code) => {
    if (value.length !== OTP_LENGTH || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await api<{ token: string }>('/api/auth/verify-otp/', { method: 'POST', body: { phone_number: phone, otp: value }, auth: false });
      await signIn(res.token); // the navigator moves on by itself
    } catch (e: any) {
      setError(e.message);
      setCode('');
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const onChange = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, OTP_LENGTH);
    setCode(digits);
    setError('');
    if (digits.length === OTP_LENGTH) verify(digits);
  };

  const resend = async () => {
    setInfo('');
    try {
      await api('/api/auth/request-otp/', { method: 'POST', body: { phone_number: phone }, auth: false });
      setSeconds(RESEND_SECONDS);
      setInfo(t('otp.resent'));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const time = `0:${String(seconds).padStart(2, '0')}`;

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <StepHeader step={2} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={type.title} accessibilityRole="header">{t('otp.title')}</Text>
          <Text style={type.body}>
            {t('otp.body', { length: OTP_LENGTH })} <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{formatPhoneIntl(phone)}</Text>.{' '}
            <Text style={styles.link} onPress={() => navigation.goBack()} accessibilityRole="link">{t('otp.change')}</Text>
          </Text>

          <Pressable onPress={() => inputRef.current?.focus()} style={styles.boxes} accessibilityLabel={t('otp.label')}>
            {Array.from({ length: OTP_LENGTH }).map((_, i) => {
              const active = i === code.length && !loading;
              return (
                <View key={i} style={[styles.box, { borderColor: error ? colors.danger : active ? colors.primary : colors.borderStrong, borderWidth: active || error ? 2 : 1.5 }]}>
                  <Text style={styles.digit}>{code[i] ?? ''}</Text>
                </View>
              );
            })}
          </Pressable>
          <TextInput
            ref={inputRef}
            value={code}
            onChangeText={onChange}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            maxLength={OTP_LENGTH}
            autoFocus
            accessibilityLabel={t('otp.label')}
            style={styles.hidden}
          />
          <Text style={[type.small, error ? { color: colors.danger } : null]}>{error || info || t('otp.autofill')}</Text>

          <View style={styles.resend}>
            <Text style={[type.body, { fontSize: 15 }]}>{t('otp.didnt_get')}</Text>
            {seconds > 0 ? (
              <Text style={[type.label, { color: colors.muted }]}>{t('otp.resend_in', { time })}</Text>
            ) : (
              <Pressable accessibilityRole="button" onPress={resend} hitSlop={10}>
                <Text style={[type.label, { color: colors.primary }]}>{t('otp.resend')}</Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
        <Footer>
          <Button title={t('otp.cta')} onPress={() => verify()} loading={loading} disabled={code.length !== OTP_LENGTH} />
        </Footer>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: 32, gap: 12 },
  link: { fontFamily: fonts.semibold, color: colors.primary },
  boxes: { flexDirection: 'row', gap: 10, marginTop: 28 },
  box: { flex: 1, height: 64, maxWidth: 72, backgroundColor: colors.surface, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  digit: { fontFamily: fonts.bold, fontSize: 26, color: colors.ink },
  hidden: { position: 'absolute', opacity: 0, height: 1, width: 1 },
  resend: { marginTop: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48 },
});
