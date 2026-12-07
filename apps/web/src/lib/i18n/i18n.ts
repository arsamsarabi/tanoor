// i18next setup. English only in the MVP; every user-facing string still goes through t().
import i18n, { type i18n as I18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';

// <html lang dir> follow the language; Radix and the dock read the direction from there (useDocumentDirection).
i18n.on('languageChanged', (lng: string): void => {
  document.documentElement.lang = lng;
  document.documentElement.dir = i18n.dir(lng);
});

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n as I18n;
