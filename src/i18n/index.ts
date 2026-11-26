import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import account from './fr/account.json'
import common from './fr/common.json'
import labs from './fr/labs.json'
import live from './fr/live.json'
import makharij from './fr/makharij.json'
import reader from './fr/reader.json'
import study from './fr/study.json'
import training from './fr/training.json'

export const resources = { fr: { account, common, labs, live, makharij, reader, study, training } } as const

void i18n.use(initReactI18next).init({
  resources,
  lng: 'fr',
  fallbackLng: 'fr',
  defaultNS: 'common',
  ns: ['account', 'common', 'labs', 'live', 'makharij', 'reader', 'study', 'training'],
  interpolation: { escapeValue: false },
})

export default i18n
