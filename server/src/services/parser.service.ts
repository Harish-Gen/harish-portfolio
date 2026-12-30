import { extractText } from 'unpdf';
import mammoth from 'mammoth';

export interface ParsedDocument {
  text: string;
  pageCount?: number;
  needsOcr: boolean;
}

function normalizeWhitespace(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractTextFromBuffer(params: {
  buffer: Buffer;
  sourceType: 'resume' | 'pdf' | 'docx';
}): Promise<ParsedDocument> {
  if (params.sourceType === 'docx') {
    const result = await mammoth.extractRawText({ buffer: params.buffer });
    const text = normalizeWhitespace(result.value || '');
    return { text, needsOcr: text.length < 30 };
  }

  const parsed = await extractText(new Uint8Array(params.buffer), { mergePages: true });
  const rawText = Array.isArray(parsed.text) ? parsed.text.join('\n\n') : parsed.text || '';
  const text = normalizeWhitespace(rawText);
  const pageCount = parsed.totalPages || 1;
  const charsPerPage = pageCount > 0 ? text.length / pageCount : text.length;
  // Heuristic: scanned image PDFs typically have < 60 chars of selectable text per page.
  const needsOcr = charsPerPage < 60;
  return {
    text,
    pageCount,
    needsOcr,
  };
}

const KNOWN_SECTION_HEADINGS = [
  'summary',
  'profile',
  'objective',
  'experience',
  'work experience',
  'professional experience',
  'projects',
  'selected projects',
  'skills',
  'technical skills',
  'education',
  'certifications',
  'achievements',
  'awards',
  'contact',
  'languages',
];

/**
 * Splits extracted document text into labeled sections when common headings appear.
 */
export function detectSectionTitle(chunkText: string, fallback = 'General'): string {
  const lines = chunkText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines.slice(0, 3)) {
    const clean = line.replace(/[:\-–—•|]+$/g, '').trim();
    const lower = clean.toLowerCase();
    if (KNOWN_SECTION_HEADINGS.includes(lower)) {
      return clean;
    }
    if (
      clean.length >= 3 &&
      clean.length <= 36 &&
      clean === clean.toUpperCase() &&
      /^[A-Z\s&/]+$/.test(clean)
    ) {
      return clean
        .toLowerCase()
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
    }
  }

  return fallback;
}
