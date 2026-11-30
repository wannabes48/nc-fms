import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Lock from 'lucide-react-native/icons/lock';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '../../api/client';
import Button from '../../components/Button';
import { Notice } from '../../components/Primitives';
import { Footer, Screen, StepHeader } from '../../components/Screen';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, radius, type } from '../../theme';
import { groupNational, normalizePhone } from '../../utils/phone';

export default function PhoneScreen({ navigation }: NativeStackScreenProps<RootParamList, 'Phone'>) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(true);

  const canonical = normalizePhone(value);

  const submit = async () => {
    if (!canonical) {
      setError(t('phone.invalid'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api<{ phone_number: string }>('/api/auth/request-otp/', { method: 'POST', body: { phone_number: canonical }, auth: false });
      navigation.navigate('Otp', { phone: res.phone_number ?? canonical });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <StepHeader step={1} showBack={navigation.canGoBack()} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={type.title} accessibilityRole="header">{t('phone.title')}</Text>
          <Text style={type.body}>{t('phone.body')}</Text>

          <Text style={[type.label, { marginTop: 24 }]} nativeID="phoneLabel">{t('phone.label')}</Text>
          <View style={[styles.inputWrap, { borderColor: error ? colors.danger : focused ? colors.primary : colors.borderStrong }]}>
            <View style={styles.prefix}><Text style={styles.prefixText}>+254</Text></View>
            <TextInput
              accessibilityLabelledBy="phoneLabel"
              accessibilityLabel={t('phone.label')}
              value={groupNational(value)}
              onChangeText={(v) => { setValue(v); setError(''); }}
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              autoFocus
              placeholder="712 345 678"
              placeholderTextColor={colors.faint}
              maxLength={11}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={submit}
              returnKeyType="done"
              style={styles.input}
            />
          </View>
          <Text style={[type.small, error ? { color: colors.danger } : null]}>{error || t('phone.hint')}</Text>

          <View style={{ marginTop: 20 }}>
            <Notice icon={<Lock size={20} color={colors.primary} strokeWidth={1.8} />}>{t('phone.secure')}</Notice>
          </View>
        </ScrollView>
        <Footer>
          <Button title={t('phone.cta')} onPress={submit} loading={loading} disabled={!canonical} />
        </Footer>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: 32, gap: 12 },
  inputWrap: { flexDirection: 'row', backgroundColor: colors.surface, borderWidth: 2, borderRadius: radius.lg, overflow: 'hidden', minHeight: 60 },
  prefix: { justifyContent: 'center', paddingHorizontal: 14, borderRightWidth: 1, borderRightColor: colors.border, backgroundColor: colors.surfaceAlt },
  prefixText: { fontFamily: fonts.semibold, fontSize: 18, color: colors.ink2 },
  input: { flex: 1, paddingHorizontal: 16, fontFamily: fonts.semibold, fontSize: 20, letterSpacing: 0.4, color: colors.ink },
});
