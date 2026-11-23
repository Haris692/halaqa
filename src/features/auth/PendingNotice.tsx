import { useTranslation } from 'react-i18next'
import { Notice } from '@/features/ui/PageShell'
import { useAuth } from './store'

/** Compte créé sans invitation et pas encore validé. */
export function PendingNotice() {
  const { t } = useTranslation('account')
  const profile = useAuth((s) => s.profile)
  if (!profile || profile.approved) return null
  return (
    <Notice>
      <strong className="block">{t('pending.title')}</strong>
      {t('pending.text')}
    </Notice>
  )
}
