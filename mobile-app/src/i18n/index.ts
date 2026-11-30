import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';
import sw from './sw.json';

export type Language = 'en' | 'sw';
const STORE_KEY = 'nc-fms:language';

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, sw: { translation: sw } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});

export async function loadSavedLanguage() {
  try {
    const saved = await AsyncStorage.getItem(STORE_KEY);
    if (saved === 'en' || saved === 'sw') await i18n.changeLanguage(saved);
  } catch {
    // keep English
  }
}

export async function setLanguage(lang: Language) {
  await i18n.changeLanguage(lang);
  await AsyncStorage.setItem(STORE_KEY, lang);
}

export default i18n;
