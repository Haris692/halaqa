import { expect, test, type Page } from '@playwright/test'
import { dbSelect, joinFromHome, resetSessions, signIn, startSession } from './helpers.js'

/**
 * Gomme : le prof efface un trait de crayon et un surlignage ; l'effacement se voit chez
 * l'élève et reste effacé en base.
 */

const word = (page: Page, id: string) => page.locator(`main [data-w="${id}"]`).first()
const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Outils de la salle' })
const strokes = (page: Page) => page.locator('main [data-testid="strokes"] path')

test('gomme : efface les traits et les surlignages, chez tout le monde', async ({ browser }) => {
  await resetSessions()
  const prof = await signIn(browser, 'prof@halaqa.test')
  const amina = await signIn(browser, 'eleve1@halaqa.test')
  await startSession(prof)
  await joinFromHome([amina])
  for (const p of [prof, amina]) await expect(p).toHaveURL(/\/lire\/112/)

  // un trait de crayon sous un mot
  await toolbar(prof).getByRole('button', { name: 'Crayon' }).click()
  const box = (await word(prof, '112:1:2').boundingBox())!
  const y = box.y + box.height + 6
  await prof.mouse.move(box.x + 4, y)
  await prof.mouse.down()
  for (let i = 1; i <= 12; i++) await prof.mouse.move(box.x + 4 + i * 10, y + (i % 3))
  await prof.mouse.up()
  await expect(strokes(amina)).toHaveCount(1)
  await expect.poll(async () => (await dbSelect<unknown[]>('annotations?kind=eq.stroke&select=id')).length).toBe(1)

  // un surlignage
  await toolbar(prof).getByRole('button', { name: 'Marquer des mots' }).click()
  await word(prof, '112:1:3').click()
  await expect(word(amina, '112:1:3')).toHaveClass(/mark-highlight/)

  // gomme : on passe sur le trait, puis on touche le mot surligné
  await toolbar(prof).getByRole('button', { name: 'Gomme' }).click()
  await prof.mouse.move(box.x + 20, y - 8)
  await prof.mouse.down()
  for (let i = 0; i <= 8; i++) await prof.mouse.move(box.x + 20 + i, y - 8 + i * 2)
  await prof.mouse.up()
  await expect(strokes(prof)).toHaveCount(0)
  await expect(strokes(amina)).toHaveCount(0)
  await expect.poll(async () => (await dbSelect<unknown[]>('annotations?kind=eq.stroke&select=id')).length).toBe(0)

  const mbox = (await word(prof, '112:1:3').boundingBox())!
  await prof.mouse.click(mbox.x + mbox.width / 2, mbox.y + mbox.height / 2)
  await expect(word(prof, '112:1:3')).not.toHaveClass(/mark-highlight/)
  await expect(word(amina, '112:1:3')).not.toHaveClass(/mark-highlight/)
  await expect.poll(async () => (await dbSelect<unknown[]>('annotations?kind=eq.mark&select=id')).length).toBe(0)
})
