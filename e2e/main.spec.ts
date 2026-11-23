import { expect, test, type Page } from '@playwright/test'
import { dock, joinFromHome, resetSessions, signIn, startSession } from './helpers.js'

/**
 * Prise de main, comme un partage d'écran : le prof touche « Partager », l'élève passe tout seul
 * en vue Coran sur la page du prof (même mode, lecture ou Mushaf) et ne peut plus rien toucher
 * dans le lecteur ; « Rendre la main » lui rend sa liberté.
 */

const nextSurahLink = (page: Page, n: number) => page.locator(`main nav a[href$="/lire/${n}"]`)
const lock = (page: Page) => page.getByTestId('leader-lock')

test('prise de main : l’élève suit le Coran du prof sans pouvoir rien toucher', async ({ browser }) => {
  await resetSessions()
  const prof = await signIn(browser, 'prof@halaqa.test')
  const amina = await signIn(browser, 'eleve1@halaqa.test')
  await startSession(prof)
  await joinFromHome([amina])

  // l'élève revient sur la grille de l'appel ; le prof avance à la sourate 113
  await amina.getByRole('button', { name: "Revenir à l'appel" }).click()
  await expect(dock(amina)).toHaveAttribute('data-view', 'call')
  await nextSurahLink(prof, 113).click()
  await expect(prof).toHaveURL(/\/lire\/113/)

  // le prof partage : l'élève bascule en vue Coran, sur la page du prof, verrouillé
  await dock(prof).getByRole('button', { name: 'Prendre la main : les élèves voient votre Coran' }).click()
  await expect(dock(prof).getByRole('button', { name: 'Rendre la main' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dock(amina)).toHaveAttribute('data-view', 'quran', { timeout: 10_000 })
  await expect(amina).toHaveURL(/\/lire\/113/, { timeout: 10_000 })
  await expect(lock(amina)).toContainText('Ustadh Karim a la main')
  await expect(dock(amina).getByRole('button', { name: "Revenir à l'appel" })).toHaveCount(0)
  // la barre de l'appel reste utilisable
  await expect(dock(amina).getByRole('button', { name: 'Lever la main' })).toBeEnabled()
  await amina.screenshot({ path: 'test-results/main-eleve.png' })

  // l'élève ne peut ni changer de sourate, ni faire défiler
  const link = (await nextSurahLink(amina, 114).boundingBox())!
  await amina.mouse.click(link.x + link.width / 2, link.y + link.height / 2)
  // (on laisse finir le défilement doux qui suit le prof)
  await amina.waitForTimeout(1500)
  const before = await amina.evaluate('window.scrollY')
  await amina.mouse.move(640, 400)
  await amina.mouse.wheel(0, 900)
  await amina.keyboard.press('PageDown')
  await amina.waitForTimeout(500)
  await expect(amina).toHaveURL(/\/lire\/113/)
  expect(await amina.evaluate('window.scrollY')).toBe(before)

  // le prof change de sourate puis passe en Mushaf : l'élève suit, mode compris
  await nextSurahLink(prof, 114).click()
  await expect(amina).toHaveURL(/\/lire\/114/, { timeout: 10_000 })
  await prof.getByTitle('Mode Mushaf (pages)').first().click()
  await expect(prof).toHaveURL(/\/page\/\d+/)
  const page = new URL(prof.url()).pathname
  await expect(amina).toHaveURL(new RegExp(`${page}$`), { timeout: 10_000 })

  // le prof rend la main : l'élève est libre
  await dock(prof).getByRole('button', { name: 'Rendre la main' }).click()
  await expect(lock(amina)).toHaveCount(0, { timeout: 10_000 })
  await expect(dock(amina).getByRole('button', { name: "Revenir à l'appel" })).toBeVisible()
})
