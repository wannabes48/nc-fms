import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Check from 'lucide-react-native/icons/check';
import Smartphone from 'lucide-react-native/icons/smartphone';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '../../api/client';
import type { PaymentStatus } from '../../api/types';
import Button from '../../components/Button';
import { Card, Divider } from '../../components/Primitives';
import { Footer, Screen } from '../../components/Screen';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, type } from '../../theme';
import { formatKES } from '../../utils/format';
import { formatPhoneLocal } from '../../utils/phone';

const COUNTDOWN = 60;
const POLL_MS = 3000;
const SLOW_POLL_MS = 6000;

export default function WaitingScreen({ navigation, route }: NativeStackScreenProps<RootParamList, 'Waiting'>) {
  const { t } = useTranslation();
  const { reference, amount, phone, lines } = route.params;
  const [seconds, setSeconds] = useState(COUNTDOWN);
  const [checking, setChecking] = useState(false);
  const done = useRef(false);
  const spin = useRef(new Animated.Value(0)).current;
  const slow = seconds <= 0;

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);

  const check = useCallback(async () => {
    if (done.current) return;
    try {
      const s = await api<PaymentStatus>(`/api/payments/status/${reference}/`);
      if (done.current) return;
      if (s.status === 'COMPLETED' || s.status === 'FAILED' || s.status === 'REVIEW') {
        done.current = true;
        navigation.replace('Result', {
          variant: s.status === 'COMPLETED' ? 'success' : s.status === 'REVIEW' ? 'review' : 'failed',
          reference, amount, phone, lines,
          mpesaCode: s.mpesa_receipt_number, paidAt: s.paid_at, reason: s.failure_reason,
        });
      }
    } catch {
      // Network blips are fine: we try again on the next tick.
    }
  }, [reference, amount, phone, lines, navigation]);

  useEffect(() => {
    check();
    const id = setInterval(check, slow ? SLOW_POLL_MS : POLL_MS);
    return () => clearInterval(id);
  }, [check, slow]);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  useEffect(() => () => { done.current = true; }, []);

  const checkNow = async () => {
    setChecking(true);
    await check();
    setChecking(false);
  };

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const time = `0:${String(Math.max(seconds, 0)).padStart(2, '0')}`;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.halo}>
          <Animated.View style={[styles.ring, { transform: [{ rotate }] }]} />
          <View style={styles.inner}><Smartphone size={36} color={colors.primary} strokeWidth={1.8} /></View>
        </View>
        <Text style={[type.h1, { fontSize: 26, textAlign: 'center', marginTop: 8 }]} accessibilityRole="header" accessibilityLiveRegion="polite">
          {slow ? t('waiting.slow_title') : t('waiting.title')}
        </Text>
        <Text style={[type.body, { textAlign: 'center' }]}>
          {slow ? t('waiting.slow_body') : t('waiting.body', { amount: formatKES(amount), phone: formatPhoneLocal(phone) })}
        </Text>

        <Card padded={false} style={{ alignSelf: 'stretch', marginTop: 16 }}>
          <StepRow state="done" n={1} label={t('waiting.step1')} />
          <Divider />
          <StepRow state="current" n={2} label={t('waiting.step2')} />
          <Divider />
          <StepRow state="todo" n={3} label={t('waiting.step3')} />
        </Card>
        <Text style={[type.small, { marginTop: 4 }]} accessibilityLiveRegion="polite">
          {slow ? t('waiting.still_waiting') : t('waiting.countdown', { time })}
        </Text>
      </ScrollView>

      <Footer>
        {slow ? (
          <>
            <Button title={t('waiting.check_again')} onPress={checkNow} loading={checking} />
            <Button title={t('waiting.go_history')} variant="ghost" size="md" onPress={() => { done.current = true; navigation.reset({ index: 0, routes: [{ name: 'Tabs', params: { screen: 'History' } }] }); }} />
          </>
        ) : (
          <>
            <Button title={t('waiting.entered_pin')} variant="secondary" size="md" onPress={checkNow} loading={checking} />
            <Button title={t('waiting.no_prompt')} variant="ghost" size="md" onPress={() => { done.current = true; navigation.replace('Confirm', { lines }); }} />
          </>
        )}
      </Footer>
    </Screen>
  );
}

function StepRow({ state, n, label }: { state: 'done' | 'current' | 'todo'; n: number; label: string }) {
  return (
    <View style={styles.step}>
      <View style={[styles.stepDot, state === 'done' && styles.dotDone, state === 'current' && styles.dotCurrent, state === 'todo' && styles.dotTodo]}>
        {state === 'done' ? <Check size={16} color="#FFFFFF" strokeWidth={3} /> : state === 'current' ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={styles.dotText}>{n}</Text>}
      </View>
      <Text style={[type.body, { fontSize: 15, flex: 1 }, state === 'current' && { fontFamily: fonts.semibold, color: colors.ink }, state === 'todo' && { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 24, paddingTop: 56, alignItems: 'center', gap: 14, paddingBottom: 16 },
  halo: { width: 132, height: 132, borderRadius: 66, backgroundColor: colors.primaryHalo, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 104, height: 104, borderRadius: 52, borderWidth: 4, borderColor: colors.primary, borderRightColor: colors.primaryTintBorder, borderBottomColor: colors.primaryTintBorder },
  inner: { width: 92, height: 92, borderRadius: 46, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  stepDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.primary },
  dotCurrent: { borderWidth: 2, borderColor: colors.primary },
  dotTodo: { borderWidth: 2, borderColor: colors.borderStrong },
  dotText: { fontFamily: fonts.bold, fontSize: 13, color: colors.muted },
});
