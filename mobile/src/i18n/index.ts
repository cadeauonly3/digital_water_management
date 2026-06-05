import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en.json';
import kin from './kin.json';

const LANGUAGE_KEY = 'ivomo_language';

export type Language = 'en' | 'kin';

export const languages: { code: Language; label: string }[] = [
  { code: 'en', label: 'ENG' },
  { code: 'kin', label: 'KINY' },
];

i18next.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    kin: { translation: kin },
  },
  lng: getStoredLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  compatibilityJSON: 'v4',
});

export function getStoredLanguage(): Language {
  try {
    const stored = (globalThis as any)?.localStorage?.getItem(LANGUAGE_KEY);
    if (stored === 'en' || stored === 'kin') return stored;
  } catch {}
  return 'en';
}

export function setStoredLanguage(lng: Language) {
  try {
    (globalThis as any)?.localStorage?.setItem(LANGUAGE_KEY, lng);
  } catch {}
}

export function changeLanguage(lng: Language) {
  setStoredLanguage(lng);
  i18next.changeLanguage(lng);
}

export default i18next;
