import multer from 'multer';
import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { env } from '../config/env.js';

const MAX_BYTES = env.MAX_UPLOAD_MB * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  // Some browsers send generic octet-stream for .docx; magic bytes still enforce truth.
  'application/octet-stream',
]);

export const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Only .pdf and .docx documents are allowed.'));
      return;
    }
    cb(null, true);
  },
});

/**
 * Verifies the actual file magic bytes so renamed executables/scripts are rejected.
 */
export async function validateDocumentBytes(file: Express.Multer.File): Promise<{
  sourceType: 'pdf' | 'docx';
  mimeType: string;
}> {
  const ext = path.extname(file.originalname).toLowerCase();
  const detected = await fileTypeFromBuffer(file.buffer);

  if (ext === '.pdf') {
    if (!detected || detected.mime !== 'application/pdf') {
      throw new Error('File content is not a valid PDF document.');
    }
    return { sourceType: 'pdf', mimeType: 'application/pdf' };
  }

  if (ext === '.docx') {
    const isZipOrDocx =
      detected &&
      (detected.mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        detected.mime === 'application/zip');
    if (!isZipOrDocx) {
      throw new Error('File content is not a valid DOCX document.');
    }
    return {
      sourceType: 'docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }

  throw new Error('Unsupported document type. Upload a PDF or DOCX file.');
}
