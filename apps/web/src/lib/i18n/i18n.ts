// i18next setup. English only in the MVP; every user-facing string still goes through t() so more
// languages (and right-to-left ones) need only a locale file.
import i18n, { type i18n as I18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n as I18n;
