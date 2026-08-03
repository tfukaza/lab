import type { RecipeDoc } from '../recipe-doc';
import type { jsPDF } from 'jspdf';

/**
 * Renders RecipeDocs into a downloadable PDF, client-side. jsPDF is ~350 KB, so callers import
 * THIS module dynamically on click and this module in turn lazy-imports jspdf — nothing here may
 * land in the main bundle or run on the server.
 *
 * Layout: US Letter portrait in points. One recipe always starts on a fresh page; long step lists
 * flow onto continuation pages. Every page carries the attribution the imagery requires.
 */

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN = 54;
const CONTENT_W = PAGE_W - MARGIN * 2;
/** Bottom of usable content — below this is the footer strip. */
const FLOOR = PAGE_H - MARGIN - 24;
const IMAGE_MAX_H = 250;

const GRAY: [number, number, number] = [110, 118, 112];
const INK: [number, number, number] = [20, 33, 25];

export type Embeddable = { data: ArrayBuffer; format: 'JPEG' | 'PNG' };

/** Fetches the photo through our origin. Any failure means "no photo", never "no PDF". */
async function fetchImage(proxyPath: string): Promise<Embeddable | null> {
  try {
    const response = await fetch(proxyPath, { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) return null;
    const type = response.headers.get('Content-Type') ?? '';
    const format = type.includes('png') ? 'PNG' : type.includes('jpeg') || type.includes('jpg') ? 'JPEG' : null;
    if (!format) return null;
    return { data: await response.arrayBuffer(), format };
  } catch {
    return null;
  }
}

class Cursor {
  y = MARGIN;
  constructor(private pdf: jsPDF) {}

  /** Ensures `needed` points fit above the footer, else starts a new page. */
  fit(needed: number) {
    if (this.y + needed > FLOOR) {
      this.pdf.addPage();
      this.y = MARGIN;
    }
  }
}

function renderRecipe(pdf: jsPDF, doc: RecipeDoc, image: Embeddable | null) {
  const cursor = new Cursor(pdf);

  pdf.setFont('helvetica', 'bold').setFontSize(20).setTextColor(...INK);
  const titleLines: string[] = pdf.splitTextToSize(doc.title, CONTENT_W);
  for (const line of titleLines) {
    pdf.text(line, MARGIN, cursor.y + 20);
    cursor.y += 24;
  }
  cursor.y += 4;

  pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(...GRAY);
  const source = doc.sourceUrl ? `${doc.sourceLine} — ${doc.sourceUrl}` : doc.sourceLine;
  for (const line of [doc.metaLine, ...(pdf.splitTextToSize(source, CONTENT_W) as string[])]) {
    pdf.text(line, MARGIN, cursor.y + 10);
    cursor.y += 14;
  }
  cursor.y += 8;

  if (image) {
    try {
      const props = pdf.getImageProperties(new Uint8Array(image.data));
      const scale = Math.min(CONTENT_W / props.width, IMAGE_MAX_H / props.height);
      const w = props.width * scale;
      const h = props.height * scale;
      cursor.fit(h + 12);
      pdf.addImage(new Uint8Array(image.data), image.format, MARGIN + (CONTENT_W - w) / 2, cursor.y, w, h);
      cursor.y += h + 20;
    } catch {
      // Unreadable bytes — the recipe still prints.
    }
  }

  cursor.fit(60);
  pdf.setFont('helvetica', 'bold').setFontSize(12).setTextColor(...INK);
  pdf.text('Ingredients', MARGIN, cursor.y + 12);
  cursor.y += 20;
  pdf.setFont('helvetica', 'normal').setFontSize(10);
  for (const ingredient of doc.ingredients) {
    const row = `•  ${ingredient.amountLabel} ${ingredient.label}${ingredient.optional ? ' — optional' : ''}`;
    const lines: string[] = pdf.splitTextToSize(row, CONTENT_W);
    for (const line of lines) {
      cursor.fit(14);
      pdf.text(line, MARGIN, cursor.y + 10);
      cursor.y += 14;
    }
  }
  cursor.y += 10;

  cursor.fit(60);
  pdf.setFont('helvetica', 'bold').setFontSize(12);
  pdf.text('Steps', MARGIN, cursor.y + 12);
  cursor.y += 20;

  if (!doc.steps.length) {
    pdf.setFont('helvetica', 'italic').setFontSize(10.5).setTextColor(...GRAY);
    const fallback = doc.sourceUrl
      ? `No verified cooking steps in this catalog — see the source: ${doc.sourceUrl}`
      : 'No verified cooking steps in this catalog yet.';
    for (const line of pdf.splitTextToSize(fallback, CONTENT_W) as string[]) {
      cursor.fit(15);
      pdf.text(line, MARGIN, cursor.y + 10);
      cursor.y += 15;
    }
    return;
  }

  const INDENT = 18;
  doc.steps.forEach((step, index) => {
    const lines: string[] = pdf.splitTextToSize(step, CONTENT_W - INDENT);
    // Keep the number and the first line together across a page break.
    cursor.fit(15 * Math.min(lines.length, 2) + 6);
    pdf.setFont('helvetica', 'bold').setFontSize(10.5).setTextColor(...INK);
    pdf.text(`${index + 1}.`, MARGIN, cursor.y + 11);
    pdf.setFont('helvetica', 'normal');
    for (const line of lines) {
      cursor.fit(15);
      pdf.text(line, MARGIN + INDENT, cursor.y + 11);
      cursor.y += 15;
    }
    cursor.y += 6;
  });
}

function renderFooters(pdf: jsPDF, attribution: string) {
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...GRAY);
    pdf.text(attribution, MARGIN, PAGE_H - MARGIN + 14);
    pdf.text(`Page ${page}`, PAGE_W - MARGIN, PAGE_H - MARGIN + 14, { align: 'right' });
  }
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function createPdf(): Promise<jsPDF> {
  const { jsPDF: JsPDF } = await import('jspdf');
  return new JsPDF({ unit: 'pt', format: 'letter' });
}

/**
 * The one composition path, shared by the download entry points and the Node-side verification
 * script. Images arrive pre-fetched so this stays environment-agnostic.
 */
export async function composePdf(docs: RecipeDoc[], images: (Embeddable | null)[]): Promise<jsPDF> {
  const pdf = await createPdf();
  docs.forEach((doc, index) => {
    if (index > 0) pdf.addPage();
    renderRecipe(pdf, doc, images[index] ?? null);
  });
  renderFooters(pdf, [...new Set(docs.map((doc) => doc.attribution))].join(' '));
  return pdf;
}

export async function downloadRecipePdf(doc: RecipeDoc): Promise<void> {
  const image = await fetchImage(doc.imageProxyPath);
  const pdf = await composePdf([doc], [image]);
  pdf.save(`${slug(doc.title)}.pdf`);
}

export async function downloadCombinedPdf(docs: RecipeDoc[]): Promise<void> {
  if (!docs.length) return;
  const images = await Promise.all(docs.map((doc) => fetchImage(doc.imageProxyPath)));
  const pdf = await composePdf(docs, images);
  const stamp = new Date().toISOString().slice(0, 10);
  pdf.save(`pantry-pilot-recipes-${stamp}.pdf`);
}
