import { expect, test, type Page } from '@playwright/test'
import { CLASS_ID, dbSelect, LOCAL_SECRET, signIn, SUPABASE } from './helpers.js'

/**
 * Phase 5 : plan de la semaine, prochain cours daté, devoir audio enregistré au micro (simulé),
 * correction différée horodatée, réécoute avec l'erreur surlignée au bon moment, historique.
 */

const AMINA = '10000000-0000-0000-0000-000000000011'
const admin = { apikey: LOCAL_SECRET, Authorization: `Bearer ${LOCAL_SECRET}` }
const word = (page: Page, id: string) => page.locator(`[data-w="${id}"]`).first()

async function wipe(table: string, filter: string) {
  const res = await fetch(`${SUPABASE}/rest/v1/${table}?${filter}`, { method: 'DELETE', headers: admin })
  expect(res.ok).toBe(true)
}

/** Place la lecture de l'audio à la seconde voulue (attend que le fichier soit chargé). */
async function seekTo(page: Page, seconds: number) {
  const audio = page.locator('audio').first()
  await expect.poll(() => audio.evaluate((a) => (a as unknown as { readyState: number }).readyState)).toBeGreaterThanOrEqual(1)
  await audio.evaluate(async (a, s) => {
    const el = a as unknown as { currentTime: number; addEventListener: (type: string, fn: () => void, opts: object) => void }
    await new Promise<void>((resolve) => {
      el.addEventListener('seeked', () => resolve(), { once: true })
      el.currentTime = s
    })
  }, seconds)
}

test('entre les séances : plan, prochain cours, devoir audio corrigé en différé', async ({ browser }) => {
  await wipe('study_plans', `student_id=eq.${AMINA}`)
  await wipe('homework', `student_id=eq.${AMINA}`)
  await wipe('live_sessions', `class_id=eq.${CLASS_ID}`)

  // ---------------------------------------------------------------- le prof prépare la semaine
  const prof = await signIn(browser, 'prof@halaqa.test')
  await prof.goto(`/prof/eleve/${AMINA}`)
  const plan = prof.getByRole('region', { name: 'Sabaq' })
  await expect(plan).toBeVisible()
  for (const part of ['Sabaq', 'Sabqî', 'Manzil']) await prof.getByRole('region', { name: part }).getByRole('button', { name: 'Proposer' }).click()
  await prof.getByRole('button', { name: 'Enregistrer le plan' }).click()
  await expect(prof.getByText('Plan enregistré')).toBeVisible()
  await expect(prof.getByText(/0 sur \d+ sessions faites/)).toBeVisible()

  await prof.getByRole('button', { name: 'Donner un devoir audio' }).click()
  await prof.getByRole('textbox', { name: 'Consigne (facultatif)' }).fill('Récite calmement, de mémoire.')
  await prof.getByRole('button', { name: 'Donner le devoir' }).click()
  await expect(prof.getByRole('link', { name: /Al-'Ikhlāş 1-4.*À faire/ })).toBeVisible()

  // séance datée de demain 20 h
  await prof.goto(`/prof/classe/${CLASS_ID}`)
  await prof.getByRole('button', { name: 'Préparer une séance' }).click()
  const tomorrow = new Date(Date.now() + 86_400_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  await prof.getByLabel('Date et heure prévues').fill(`${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}T20:00`)
  await prof.getByText('Passage du jour').click()
  await prof.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(prof.getByText('Plan enregistré.', { exact: true })).toBeVisible()

  // ---------------------------------------------------------------- l'élève : espace, plan du jour, devoir
  const amina = await signIn(browser, 'eleve1@halaqa.test')
  await amina.goto('/')
  await amina.getByRole('link', { name: 'Mon espace élève' }).click()
  await expect(amina.getByText('Assalâmu \'alaykum, Amina')).toBeVisible()
  await expect(amina.getByText('Demain à 20:00')).toBeVisible()
  const firstTask = amina.getByRole('checkbox').first()
  await firstTask.click()
  await expect(firstTask).toBeChecked()
  await expect(async () => {
    const checks = await dbSelect<unknown[]>('plan_checks?select=task')
    expect(checks.length).toBe(1)
  }).toPass()

  await amina.getByRole('link', { name: /Al-'Ikhlāş 1-4/ }).click()
  await expect(amina.getByText('Récite calmement, de mémoire.')).toBeVisible()
  await amina.getByRole('button', { name: "S'enregistrer" }).click()
  await expect(amina.getByText(/Enregistrement…/)).toBeVisible()
  await amina.waitForTimeout(5500)
  await amina.getByRole('button', { name: 'Arrêter' }).click()
  await amina.getByRole('button', { name: 'Envoyer à mon professeur' }).click()
  await expect(amina.getByText('En attente de correction.')).toBeVisible()

  // ---------------------------------------------------------------- le prof corrige en différé
  await prof.goto('/prof')
  await prof.getByRole('link', { name: /Amina · Al-'Ikhlāş 1-4/ }).click()
  await expect(prof.getByTestId('homework-audio')).toBeVisible()
  await seekTo(prof, 1.5)
  await word(prof, '112:2:1').click()
  await expect(prof.getByRole('dialog')).toContainText('au moment 0:02')
  await prof.getByRole('dialog').getByRole('button', { name: 'Haraka' }).click()
  await seekTo(prof, 3)
  await word(prof, '112:3:2').click()
  await prof.getByRole('dialog').getByRole('textbox').fill('Allonge le madd')
  await prof.getByRole('dialog').getByRole('button', { name: 'Règle de tajwid' }).click()
  await prof.getByRole('dialog').getByRole('button', { name: 'Madd' }).click()
  await expect(prof.getByText('2 erreurs relevées')).toBeVisible()
  await prof.getByRole('button', { name: 'Versets « acquis »' }).click()
  await expect(prof.getByText(/Progression mise à jour/)).toBeVisible()
  await prof.getByPlaceholder('Mot pour l\'élève (facultatif)').fill('Très bien, attention au madd.')
  await prof.getByRole('button', { name: 'Terminer la correction' }).click()
  await expect(prof.getByText('Correction envoyée à l\'élève.')).toBeVisible()
  const saved = await dbSelect<{ at_ms: number; error_type: string }[]>('homework_corrections?select=at_ms,error_type&order=at_ms')
  expect(saved.map((c) => c.error_type)).toEqual(['haraka', 'tajweed'])
  expect(saved[0]!.at_ms).toBeGreaterThanOrEqual(1400)
  expect(saved[0]!.at_ms).toBeLessThanOrEqual(1700)

  // ---------------------------------------------------------------- l'élève réécoute
  await amina.reload()
  await expect(amina.getByText(/Corrigé le/)).toBeVisible()
  await expect(amina.getByText('Très bien, attention au madd.')).toBeVisible()
  await expect(amina.getByText('« Allonge le madd »')).toBeVisible()
  await seekTo(amina, 4.2)
  await expect(word(amina, '112:3:2')).toHaveClass(/corr-now/)
  await expect(word(amina, '112:2:1')).toHaveClass(/corr-past/)
  await amina.screenshot({ path: 'test-results/phase5-reecoute.png', fullPage: true })

  await amina.goto('/eleve')
  await expect(amina.getByText(/Devoirs : 1 rendus sur 1, 1 corrigés/)).toBeVisible()
  await amina.screenshot({ path: 'test-results/phase5-espace-eleve.png', fullPage: true })

  // ---------------------------------------------------------------- vue de groupe
  await prof.goto(`/prof/classe/${CLASS_ID}`)
  await expect(prof.getByText('Progression du groupe', { exact: true })).toBeVisible()
  await expect(prof.getByText('Règle de tajwid — Madd')).toBeVisible()
  await prof.screenshot({ path: 'test-results/phase5-groupe.png', fullPage: true })
})
