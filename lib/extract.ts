import type { PageText } from "@/lib/chunker";

export const SUPPORTED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

/** Extract per-page text from a PDF buffer using pdf-parse's page render hook. */
async function extractPdf(buffer: Buffer): Promise<PageText[]> {
  // Import the lib entry directly (not the package root) to avoid pdf-parse's
  // debug branch that tries to read a bundled test PDF when there is no parent
  // module. Also keeps the heavy parser out of edge/client bundles.
  type PdfParse = (
    data: Buffer,
    options?: Record<string, unknown>
  ) => Promise<{ text: string; numpages: number }>;
  const pdfParse = (
    (await import("pdf-parse/lib/pdf-parse.js")) as unknown as {
      default: PdfParse;
    }
  ).default;

  const pages: PageText[] = [];
  await pdfParse(buffer, {
    // Called once per page; we capture text in document order.
    pagerender: async (pageData: {
      getTextContent: (opts: {
        normalizeWhitespace: boolean;
        disableCombineTextItems: boolean;
      }) => Promise<{ items: Array<{ str: string }> }>;
    }) => {
      const content = await pageData.getTextContent({
        normalizeWhitespace: true,
        disableCombineTextItems: false,
      });
      const text = content.items.map((item) => item.str).join(" ");
      pages.push({ page: pages.length + 1, text });
      return text;
    },
  });

  return pages.filter((p) => p.text.trim().length > 0);
}

/** Extract text from a DOCX buffer. DOCX has no page concept, so page = 1. */
async function extractDocx(buffer: Buffer): Promise<PageText[]> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer });
  const text = value.trim();
  return text ? [{ page: 1, text }] : [];
}

/** Route a file to the correct extractor based on its MIME type. */
export async function extractPages(
  buffer: Buffer,
  mimeType: string
): Promise<PageText[]> {
  if (mimeType === "application/pdf") {
    return extractPdf(buffer);
  }
  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return extractDocx(buffer);
  }
  throw new Error(`Unsupported file type: ${mimeType}`);
}
