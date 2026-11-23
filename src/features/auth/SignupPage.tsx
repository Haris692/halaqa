import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Notice, PageShell } from '@/features/ui/PageShell'
import { SignUpForm } from './JoinPage'
import { useAuth } from './store'

/** Inscription ouverte (`/inscription`) : le compte reste en attente jusqu'à sa validation. */
export function SignupPage() {
  const { t } = useTranslation('account')
  const status = useAuth((s) => s.status)
  const [busy, setBusy] = useState(false)
  if (status === 'signedIn') return <Navigate to="/compte" replace />
  if (status === 'disabled') {
    return (
      <PageShell title={t('signup.title')} narrow>
        <Notice>{t('disabled')}</Notice>
      </PageShell>
    )
  }
  return (
    <PageShell title={t('signup.title')} narrow>
      <Card>
        <CardHeader>
          <CardTitle>{t('signup.heading')}</CardTitle>
          <CardDescription>{t('signup.intro')}</CardDescription>
        </CardHeader>
        <CardContent>
          <SignUpForm busy={busy} setBusy={setBusy} />
        </CardContent>
      </Card>
      <p className="text-sm text-muted-foreground">
        {t('signup.haveAccount')}{' '}
        <Link to="/connexion" className="font-medium text-green-deep underline">
          {t('login.short')}
        </Link>
        {' · '}
        <Link to="/rejoindre" className="underline">
          {t('login.haveInvite')}
        </Link>
        {' · '}
        <Link to="/confidentialite" className="underline">
          {t('privacy.link')}
        </Link>
      </p>
    </PageShell>
  )
}
