import { expect, test } from '@playwright/test'
import { CLASS_ID, enter, LOCAL_SECRET, resetSessions, signIn, startSession, SUPABASE } from './helpers.js'

/**
 * Mises à jour en direct, sans recharger la page : un élève qui rejoint la classe apparaît chez
 * le prof ; la séance qui démarre apparaît chez l'élève, puis sa fin lui est annoncée.
 */

const admin = { apikey: LOCAL_SECRET, Authorization: `Bearer ${LOCAL_SECRET}` }

test('élève qui rejoint, séance qui démarre et se termine : visibles sans recharger', async ({ browser }) => {
  await resetSessions()
  const prof = await signIn(browser, 'prof@halaqa.test')
  await prof.goto(`/prof/classe/${CLASS_ID}`)
  await expect(prof.getByRole('link', { name: 'Amina' }).first()).toBeVisible()

  // un nouvel élève s'inscrit avec le lien de la classe
  const email = `direct-${Date.now()}@halaqa.test`
  const nouveau = await (await browser.newContext()).newPage()
  await nouveau.goto('/rejoindre/DEMYCXRS23')
  await nouveau.getByLabel('Votre nom').fill('Zaynab')
  await nouveau.getByLabel('Adresse e-mail').fill(email)
  await nouveau.getByLabel('Mot de passe').fill('mot-de-passe-test')
  await nouveau.getByText(/Je confirme être majeur/).click()
  await nouveau.getByRole('button', { name: 'Créer mon compte' }).click()
  await expect(nouveau).toHaveURL(/\/compte/)
  // … le prof le voit apparaître sans recharger
  await expect(prof.getByRole('link', { name: 'Zaynab' }).first()).toBeVisible({ timeout: 15_000 })

  // l'élève est sur l'accueil ; le prof démarre une séance
  const amina = await signIn(browser, 'eleve1@halaqa.test')
  await amina.goto('/')
  await startSession(prof)
  await expect(amina.getByRole('link', { name: /Séance en cours/ })).toBeVisible({ timeout: 15_000 })

  // l'élève entre, le prof termine : l'élève est prévenu sans recharger
  await amina.getByRole('link', { name: /Séance en cours/ }).click()
  await enter(amina)
  prof.on('dialog', (d) => void d.accept())
  await prof.keyboard.press('Alt+d')
  await prof.getByRole('dialog', { name: /Tableau de bord/ }).getByRole('button', { name: 'Terminer la séance' }).click()
  await expect(amina.getByRole('button', { name: 'Voir mon récapitulatif' })).toBeVisible({ timeout: 20_000 })

  // nettoyage
  const users = (await (await fetch(`${SUPABASE}/auth/v1/admin/users?per_page=200`, { headers: admin })).json()) as { users: { id: string; email: string }[] }
  const created = users.users.find((u) => u.email === email)
  if (created) await fetch(`${SUPABASE}/auth/v1/admin/users/${created.id}`, { method: 'DELETE', headers: admin })
})
