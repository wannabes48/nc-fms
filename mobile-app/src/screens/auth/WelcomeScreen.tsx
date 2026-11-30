import AsyncStorage from '@react-native-async-storage/async-storage';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Clock from 'lucide-react-native/icons/clock';
import FileText from 'lucide-react-native/icons/file-text';
import Smartphone from 'lucide-react-native/icons/smartphone';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';

import Button from '../../components/Button';
import { Footer, Screen } from '../../components/Screen';
import { LanguageToggle, Monogram } from '../../components/Brand';
import { SEEN_WELCOME_KEY } from '../../constants';
import type { RootParamList } from '../../navigation/types';
import { colors, fonts, type } from '../../theme';

export default function WelcomeScreen({ navigation }: NativeStackScreenProps<RootParamList, 'Welcome'>) {
  const { t } = useTranslation();
  const features = [
    { Icon: Smartphone, title: t('welcome.f1_title'), body: t('welcome.f1_body') },
    { Icon: FileText, title: t('welcome.f2_title'), body: t('welcome.f2_body') },
    { Icon: Clock, title: t('welcome.f3_title'), body: t('welcome.f3_body') },
  ];

  const start = async () => {
    await AsyncStorage.setItem(SEEN_WELCOME_KEY, 'true').catch(() => {});
    navigation.navigate('Phone');
  };

  return (
    <Screen bg={colors.primaryDeep}>
      <StatusBar barStyle="light-content" />
      <View style={styles.top}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <Monogram />
          <View style={{ flex: 1 }}>
            <Text style={styles.brand}>{t('common.conference')}</Text>
            <Text style={styles.brandSub}>{t('common.church_name')}</Text>
          </View>
        </View>
        <LanguageToggle dark />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <Text style={[type.display, { color: '#FFFFFF' }]} accessibilityRole="header">{t('welcome.headline')}</Text>
        <Text style={[type.body, { color: colors.onDeepSoft, fontSize: 17 }]}>{t('welcome.verse')}</Text>
        <View style={{ marginTop: 24, gap: 18 }}>
          {features.map(({ Icon, title, body }) => (
            <View key={title} style={{ flexDirection: 'row', gap: 14 }}>
              <View style={styles.featureIcon}><Icon size={22} color="#FFFFFF" strokeWidth={1.8} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.bodyStrong, { color: '#FFFFFF' }]}>{title}</Text>
                <Text style={[type.small, { color: colors.onDeepMuted }]}>{body}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <Footer>
        <Button title={t('welcome.cta')} variant="inverse" onPress={start} />
        <Text style={[type.caption, { color: colors.onDeepMuted, textAlign: 'center' }]}>{t('welcome.terms')}</Text>
      </Footer>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 12, gap: 12 },
  brand: { fontFamily: fonts.semibold, fontSize: 14, color: '#FFFFFF' },
  brandSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.onDeepMuted },
  body: { paddingHorizontal: 24, paddingTop: 48, gap: 20, paddingBottom: 24 },
  featureIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
});
