import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef, PDFStream } from 'pdf-lib';

export interface PdfAttachmentInput {
  fileName: string;
  fileUrl: string;
}

const NON_VISUAL_PAGE_KEYS = [
  'Annots',
  'StructParents',
  'B',
  'AA',
  'Metadata',
  'PieceInfo',
  'Thumb',
  'Trans',
  'PresSteps',
  'VP',
  'Navigation',
  'Tabs',
];

function sanitizePagesForCopy(pdfDoc: PDFDocument): void {
  for (const page of pdfDoc.getPages()) {
    for (const key of NON_VISUAL_PAGE_KEYS) {
      page.node.delete(PDFName.of(key));
    }
  }
}

function pruneDanglingRefs(pdfDoc: PDFDocument): void {
  const ctx = pdfDoc.context;
  const visited = new Set<string>();

  const walk = (obj: unknown): void => {
    if (!obj) return;

    if (obj instanceof PDFRef) {
      const key = obj.toString();
      if (visited.has(key)) return;
      visited.add(key);
      const target = ctx.lookup(obj);
      if (target) walk(target);
      return;
    }

    if (obj instanceof PDFDict) {
      for (const [key, value] of obj.entries()) {
        if (value instanceof PDFRef && !ctx.lookup(value)) {
          obj.delete(key);
        } else {
          walk(value);
        }
      }
      return;
    }

    if (obj instanceof PDFArray) {
      for (let i = obj.size() - 1; i >= 0; i--) {
        const value = obj.get(i);
        if (value instanceof PDFRef && !ctx.lookup(value)) {
          obj.remove(i);
        } else {
          walk(value);
        }
      }
      return;
    }

    if (obj instanceof PDFStream) {
      walk(obj.dict);
    }
  };

  if (ctx.trailerInfo.Root) walk(ctx.trailerInfo.Root);
  if (ctx.trailerInfo.Info) walk(ctx.trailerInfo.Info);
}

/**
 * Normalizes a generated Pre-Approval letter PDF and optionally merges
 * bank statement attachments into a clean, Adobe Acrobat-compatible PDF.
 */
export async function buildAcrobatSafePdf(
  letterBlob: Blob,
  attachments: PdfAttachmentInput[] = []
): Promise<Blob> {
  const mergedPdf = await PDFDocument.create();
  const letterBytes = await letterBlob.arrayBuffer();
  const letterPdf = await PDFDocument.load(letterBytes, { ignoreEncryption: true });
  sanitizePagesForCopy(letterPdf);

  const letterPages = await mergedPdf.copyPages(letterPdf, letterPdf.getPageIndices());
  letterPages.forEach((page) => mergedPdf.addPage(page));

  for (const att of attachments) {
    if (!att.fileUrl) continue;

    const response = await fetch(att.fileUrl);
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to download attachment ${att.fileName}: ${response.status} ${errText}`);
    }
    const attachmentBytes = await response.arrayBuffer();
    const lowerName = att.fileName.toLowerCase();

    if (lowerName.endsWith('.pdf')) {
      const attachmentPdf = await PDFDocument.load(attachmentBytes, { ignoreEncryption: true });
      sanitizePagesForCopy(attachmentPdf);
      const attachedPages = await mergedPdf.copyPages(attachmentPdf, attachmentPdf.getPageIndices());
      attachedPages.forEach((page) => mergedPdf.addPage(page));
    } else if (lowerName.endsWith('.png')) {
      const image = await mergedPdf.embedPng(attachmentBytes);
      const page = mergedPdf.addPage();
      const { width, height } = page.getSize();
      const dims = image.scaleToFit(width - 100, height - 100);
      page.drawImage(image, {
        x: 50,
        y: height - dims.height - 50,
        width: dims.width,
        height: dims.height,
      });
    } else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
      const image = await mergedPdf.embedJpg(attachmentBytes);
      const page = mergedPdf.addPage();
      const { width, height } = page.getSize();
      const dims = image.scaleToFit(width - 100, height - 100);
      page.drawImage(image, {
        x: 50,
        y: height - dims.height - 50,
        width: dims.width,
        height: dims.height,
      });
    }
  }

  pruneDanglingRefs(mergedPdf);
  const pdfBytes = await mergedPdf.save({ useObjectStreams: false });
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}
