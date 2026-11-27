/**
 * Fabrique les vidéos de toutes les lettres (MP4, 1080p, 60 images/s) en pilotant la page
 * « Prononciation des lettres » : c'est le même rendu image par image que le bouton « Vidéo ».
 *
 *   node scripts/render-videos.mjs [url] [lettre…]
 *
 * url : par défaut http://localhost:5173 (npm run dev). Les fichiers vont dans videos/telephone
 * (vertical) et videos/ecran (horizontal) ; LAYOUTS=telephone pour un seul format.
 * Utilise Microsoft Edge ou Google Chrome installés (encodeur H.264 de la carte graphique).
 */
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const base = process.argv[2]?.startsWith('http') ? process.argv[2] : 'http://localhost:5173'
const only = process.argv.slice(2).filter((a) => !a.startsWith('http'))
const { LETTERS } = await import('../src/core/makharij/letters.ts').catch(() => ({ LETTERS: null }))
const ids = only.length ? only : (LETTERS?.map((l) => l.id) ?? [])
if (!ids.length) throw new Error('Aucune lettre : passez les identifiants (qaf ba …) ou lancez avec node --experimental-strip-types')

const LAYOUTS = { telephone: 'Téléphone (vertical)', ecran: 'Écran (horizontal)' }
const layouts = (process.env.LAYOUTS ?? 'telephone,ecran').split(',')
for (const l of layouts) mkdirSync(`videos/${l}`, { recursive: true })
const channel = process.env.CHANNEL ?? 'msedge'
const browser = await chromium.launch({ channel, headless: process.env.HEADLESS !== '0', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR', acceptDownloads: true })
for (const id of ids) {
  for (const l of layouts) {
    const t0 = Date.now()
    await page.goto(`${base}/lettres?l=${id}`)
    const download = page.waitForEvent('download', { timeout: 600_000 })
    await page.getByRole('button', { name: 'Vidéo', exact: true }).click()
    await page.getByRole('button', { name: LAYOUTS[l] }).click()
    const file = await download
    const path = `videos/${l}/prononciation-${id}.mp4`
    await file.saveAs(path)
    console.log(`${id.padEnd(9)} ${path}  ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  }
}
await browser.close()
