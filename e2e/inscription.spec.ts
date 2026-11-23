import { expect, test } from '@playwright/test'
import { LOCAL_SECRET, signIn, SUPABASE } from './helpers.js'

/** Inscription ouverte : compte en attente sans accès, validé par l'admin avec sa classe. */

const admin = { apikey: LOCAL_SECRET, Authorization: `Bearer ${LOCAL_SECRET}` }

test('inscription sans invitation, attente puis validation par l’admin', async ({ browser }) => {
  const email = `nouveau-${Date.now()}@halaqa.test`
  const context = await browser.newContext()
  const page = await context.newPage()

  await page.goto('/connexion')
  await page.getByRole('link', { name: 'créer un compte' }).click()
  await expect(page).toHaveURL(/\/inscription$/)
  await page.getByLabel('Votre nom').fill('Salma')
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel('Mot de passe').fill('mot-de-passe-test')
  await page.getByText(/Je confirme être majeur/).click()
  await page.getByRole('button', { name: 'Créer mon compte' }).click()

  // en attente : accès refusé aux espaces, message clair
  await expect(page.getByText('Compte en attente de validation').first()).toBeVisible()
  await page.goto('/eleve')
  await expect(page.getByRole('heading', { name: 'Compte en attente de validation' })).toBeVisible()

  // l'admin valide, avec la classe de démonstration
  const adminPage = await signIn(browser, 'admin@halaqa.test')
  await adminPage.goto('/admin')
  const row = adminPage.getByRole('listitem').filter({ hasText: email }).filter({ has: adminPage.getByRole('button', { name: 'Valider' }) })
  await expect(row).toBeVisible()
  await row.getByRole('combobox', { name: 'Classe' }).click()
  await adminPage.getByRole('option', { name: 'Groupe du jeudi' }).click()
  await row.getByRole('button', { name: 'Valider' }).click()
  await expect(row).toHaveCount(0)

  // l'élève a désormais accès à son espace et à sa classe
  await page.reload()
  await page.goto('/eleve')
  await expect(page.getByText('Assalâmu \'alaykum, Salma')).toBeVisible()
  await expect(page.getByText('Groupe du jeudi', { exact: true })).toBeVisible()

  // nettoyage : suppression du compte de test
  const users = (await (await fetch(`${SUPABASE}/auth/v1/admin/users?per_page=200`, { headers: admin })).json()) as { users: { id: string; email: string }[] }
  const created = users.users.find((u) => u.email === email)
  if (created) await fetch(`${SUPABASE}/auth/v1/admin/users/${created.id}`, { method: 'DELETE', headers: admin })
})
