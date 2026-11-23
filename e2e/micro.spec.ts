import { expect, test, type Page } from '@playwright/test'
import { dock, resetSessions, signIn, startSession } from './helpers.js'

/**
 * On entre dans l'appel même sans micro : micro refusé par le navigateur (quelques secondes
 * après la demande, comme une vraie personne), ou demande laissée sans réponse. On écoute,
 * chacun voit l'autre, et une ligne calme explique comment parler — pas de message d'erreur.
 */

/** Le navigateur refuse le micro et la caméra au bout de 2 s (clic sur « Bloquer »). */
async function denyDevices(page: Page) {
  await page.addInitScript(`navigator.mediaDevices.getUserMedia = () =>
    new Promise((_, no) => setTimeout(() => no(new DOMException('Permission denied', 'NotAllowedError')), 2000))`)
}

/** La demande d'autorisation reste affichée, sans réponse. */
async function pendingDevices(page: Page) {
  await page.addInitScript('navigator.mediaDevices.getUserMedia = () => new Promise(() => undefined)')
}

test('micro refusé ou sans réponse : on entre quand même dans l’appel', async ({ browser }) => {
  await resetSessions()
  const prof = await signIn(browser, 'prof@halaqa.test')
  await pendingDevices(prof)
  await prof.reload()
  const amina = await signIn(browser, 'eleve1@halaqa.test')
  await denyDevices(amina)
  await amina.goto('/')

  await startSession(prof)
  const call = amina.getByRole('alertdialog', { name: 'Ustadh Karim vous appelle' })
  await call.getByRole('button', { name: 'Rejoindre le cours' }).click()
  await expect(dock(amina)).toContainText('Salle principale', { timeout: 15_000 })

  // refus du micro : une ligne calme, pas d'erreur ; on reste dans l'appel
  const notice = dock(amina).getByRole('status').filter({ hasText: 'Micro bloqué · vous écoutez' })
  await expect(notice).toBeVisible({ timeout: 10_000 })
  await expect(dock(amina)).not.toContainText('refusé')
  await notice.getByRole('button', { name: 'Comment parler ?' }).click()
  await expect(notice).toContainText('autorisez le micro')

  // chacun voit l'autre dans l'appel (connexion audio/vidéo établie des deux côtés)
  await prof.getByRole('button', { name: "Revenir à l'appel" }).click()
  await expect(dock(prof).getByText('Amina', { exact: true }).first()).toBeVisible({ timeout: 20_000 })
  await expect(dock(amina).getByText('Ustadh Karim', { exact: true }).first()).toBeVisible({ timeout: 20_000 })
  await amina.screenshot({ path: 'test-results/micro-eleve.png' })

  // on masque la ligne ; toucher Micro réessaie ; toujours bloqué : elle revient, on est toujours dans l'appel
  await notice.getByRole('button', { name: 'Masquer' }).click()
  await expect(notice).toBeHidden()
  await dock(amina).getByRole('button', { name: 'Activer le micro' }).click()
  await expect(notice).toBeVisible({ timeout: 10_000 })
  await expect(dock(amina)).toContainText('Salle principale')
})
