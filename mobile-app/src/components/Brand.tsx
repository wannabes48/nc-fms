import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { setLanguage, type Language } from '../i18n';
import { colors, fonts, radius } from '../theme';

export function LanguageToggle({ dark }: { dark?: boolean }) {
  const { i18n } = useTranslation();
  const options: Language[] = ['en', 'sw'];
  return (
    <View style={[styles.toggle, { backgroundColor: dark ? 'rgba(255,255,255,0.12)' : colors.track }]}>
      {options.map((lang) => {
        const on = i18n.language === lang;
        return (
          <Pressable
            key={lang}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={lang === 'en' ? 'English' : 'Kiswahili'}
            onPress={() => setLanguage(lang)}
            style={[styles.toggleBtn, on && { backgroundColor: '#FFFFFF' }]}
          >
            <Text style={[styles.toggleText, { color: on ? (dark ? colors.primaryDeep : colors.ink) : dark ? '#FFFFFF' : colors.text2 }]}>
              {lang.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Monogram({ size = 40, inverse }: { size?: number; inverse?: boolean }) {
  return (
    <View style={[styles.mono, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: inverse ? colors.primaryDeep : '#FFFFFF' }]}>
      <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.37, color: inverse ? '#FFFFFF' : colors.primaryDeep, letterSpacing: -0.3 }}>NC</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  toggleBtn: { minHeight: 32, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center' },
  toggleText: { fontFamily: fonts.semibold, fontSize: 13 },
  mono: { alignItems: 'center', justifyContent: 'center' },
});
