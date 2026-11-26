import { expect, test } from '@playwright/test'
import { CLASS_ID, dbSelect, dock, joinFromHome, resetSessions, signIn, startSession, SUPABASE, LOCAL_SECRET } from './helpers.js'

/**
 * Documents et bouche 3D : le prof dépose un PDF dans sa classe, le montre pendant la séance
 * (l'élève le voit en grand et suit les pages), puis montre une lettre sur la bouche 3D.
 */

/** Petit PDF de deux pages (texte « Page 1 », « Page 2 »), offsets calculés. */
function tinyPdf(): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>',
  ]
  const text = (s: string) => `BT /F1 24 Tf 40 90 Td (${s}) Tj ET`
  for (const s of ['Page 1', 'Page 2']) objects.push(`<< /Length ${text(s).length} >>\nstream\n${text(s)}\nendstream`)
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((o, i) => {
    offsets.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

async function clearDocuments() {
  const headers = { apikey: LOCAL_SECRET, Authorization: `Bearer ${LOCAL_SECRET}` }
  await fetch(`${SUPABASE}/rest/v1/class_documents?class_id=eq.${CLASS_ID}`, { method: 'DELETE', headers })
}

test('le prof montre un PDF puis une lettre sur la bouche 3D', async ({ browser }) => {
  test.setTimeout(120_000)
  await resetSessions()
  await clearDocuments()
  const prof = await signIn(browser, 'prof@halaqa.test')
  const amina = await signIn(browser, 'eleve1@halaqa.test')

  // ---- dépôt du PDF sur la page de la classe
  await prof.goto(`/prof/classe/${CLASS_ID}`)
  await prof.getByTestId('doc-input').setInputFiles({ name: 'Leçon_makharij.pdf', mimeType: 'application/pdf', buffer: tinyPdf() })
  await expect(prof.getByRole('button', { name: 'Ouvrir Leçon makharij' })).toBeVisible()
  await expect.poll(async () => (await dbSelect<unknown[]>(`class_documents?class_id=eq.${CLASS_ID}&select=id`)).length).toBe(1)

  // ---- l'élève le retrouve dans son espace
  await amina.goto('/eleve')
  await amina.getByRole('button', { name: 'Ouvrir Leçon makharij' }).click()
  await expect(amina.getByRole('dialog').getByText('Page 1 / 2')).toBeVisible({ timeout: 15_000 })
  await amina.keyboard.press('Escape')

  // ---- en séance : le prof montre le PDF, l'élève le voit en grand
  await startSession(prof)
  await joinFromHome([amina])
  await prof.getByRole('button', { name: "Revenir à l'appel" }).click()
  await dock(prof).getByRole('button', { name: 'Montrer un document ou la bouche 3D à la classe' }).click()
  await prof.getByRole('button', { name: /Leçon makharij/ }).click()
  const stage = amina.getByTestId('shared-stage')
  await expect(stage).toContainText('montre « Leçon makharij »', { timeout: 15_000 })
  await expect(stage).toContainText('Page 1 / 2', { timeout: 15_000 })
  // l'élève ne tourne pas les pages : il suit le prof
  await expect(stage.getByRole('button', { name: 'Page suivante' })).toHaveCount(0)
  await prof.getByTestId('shared-stage').getByRole('button', { name: 'Page suivante' }).click()
  await expect(stage).toContainText('Page 2 / 2', { timeout: 10_000 })
  await amina.screenshot({ path: 'test-results/captures/eleve-document.png' })

  // ---- bouche 3D : le prof choisit une lettre, l'élève voit la même
  await dock(prof).getByRole('button', { name: 'Montrer un document ou la bouche 3D à la classe' }).click()
  await prof.getByRole('button', { name: /Bouche 3D/ }).click()
  await expect(stage).toContainText('montre la prononciation des lettres', { timeout: 10_000 })
  await expect(stage.getByTestId('mouth-3d')).toBeVisible()
  await prof.getByTestId('shared-stage').getByRole('button', { name: 'qāf' }).click()
  await expect(stage.getByTestId('letter-info')).toContainText('qāf', { timeout: 10_000 })
  await amina.screenshot({ path: 'test-results/captures/eleve-bouche.png' })

  // ---- le prof lance l'animation : l'élève la voit aussi, sans pouvoir la commander
  await prof.getByTestId('shared-stage').getByRole('button', { name: 'Animation' }).click()
  await expect(stage.getByTestId('film-caption')).toContainText('qāf', { timeout: 10_000 })
  await expect(stage.getByRole('button', { name: 'Animation' })).toHaveCount(0)
  await expect(stage.getByTestId('film-caption')).toContainText('Le fond de la langue', { timeout: 15_000 })
  await amina.screenshot({ path: 'test-results/captures/eleve-animation.png' })
  await prof.getByTestId('shared-stage').getByRole('button', { name: 'Arrêter', exact: true }).click()
  await expect(stage.getByTestId('film-caption')).toHaveCount(0, { timeout: 10_000 })

  // ---- fin du partage
  await prof.getByTestId('shared-stage').getByRole('button', { name: 'Arrêter de montrer' }).click()
  await expect(stage).toHaveCount(0, { timeout: 10_000 })
})

test('la page des lettres montre la bouche et la fiche de chaque lettre', async ({ page }) => {
  await page.goto('/lettres')
  await expect(page.getByTestId('letter-info')).toContainText('bā’')
  await page.getByRole('button', { name: 'ṣād' }).click()
  await expect(page).toHaveURL(/l=sad/)
  await expect(page.getByTestId('letter-info')).toContainText('incisives du bas')
  await expect(page.getByTestId('mouth-3d').locator('canvas')).toBeVisible()
})

test('l’animation d’une lettre se joue et s’enregistre en vidéo', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/lettres?l=qaf')
  await page.getByRole('button', { name: 'Animation' }).click()
  const caption = page.getByTestId('film-caption')
  await expect(caption).toContainText('qāf')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'test-results/captures/film-1-titre.png' })
  await expect(caption).toContainText('voile du palais', { timeout: 6_000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'test-results/captures/film-2-point.png' })
  await expect(caption).toContainText('Le fond de la langue se colle', { timeout: 6_000 })
  await page.waitForTimeout(3000)
  await page.screenshot({ path: 'test-results/captures/film-3-langue.png' })
  await expect(caption).toContainText('qalqala', { timeout: 8_000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'test-results/captures/film-4-air.png' })
  await expect(caption).toContainText('À ton tour', { timeout: 6_000 })
  await expect(caption).toHaveCount(0, { timeout: 8_000 })

  // le même film en fichier vidéo
  const download = page.waitForEvent('download', { timeout: 45_000 })
  await page.getByRole('button', { name: 'Vidéo' }).click()
  await expect(page.getByRole('button', { name: 'Annuler l’enregistrement de la vidéo' })).toBeVisible()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^prononciation-qaf\.(mp4|webm)$/)
  const path = `test-results/captures/${file.suggestedFilename()}`
  await file.saveAs(path)
  const { statSync } = await import('node:fs')
  expect(statSync(path).size).toBeGreaterThan(50_000)
})
