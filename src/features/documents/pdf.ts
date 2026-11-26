import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

/** pdf.js, chargé seulement quand on ouvre un PDF (il pèse lourd). */
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export type PdfDoc = pdfjs.PDFDocumentProxy

export function openPdf(url: string): Promise<PdfDoc> {
  return pdfjs.getDocument({ url }).promise
}

const running = new WeakMap<HTMLCanvasElement, pdfjs.RenderTask>()

/** Dessine une page dans le canevas, à la taille de la boîte (sans déformer). */
export async function drawPage(pdf: PdfDoc, n: number, canvas: HTMLCanvasElement, box: { width: number; height: number }, zoom = 1) {
  // un seul dessin à la fois par canevas : le précédent est annulé
  const prev = running.get(canvas)
  if (prev) {
    prev.cancel()
    await prev.promise.catch(() => undefined)
  }
  const page = await pdf.getPage(Math.min(Math.max(1, n), pdf.numPages))
  const base = page.getViewport({ scale: 1 })
  const fit = Math.min(box.width / base.width, box.height / base.height) * zoom
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const viewport = page.getViewport({ scale: fit * dpr })
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  canvas.style.width = `${Math.floor(viewport.width / dpr)}px`
  canvas.style.height = `${Math.floor(viewport.height / dpr)}px`
  const task = page.render({ canvas, viewport })
  running.set(canvas, task)
  await task.promise
  if (running.get(canvas) === task) running.delete(canvas)
  return task
}
