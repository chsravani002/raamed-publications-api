import { FastifyReply, FastifyRequest } from 'fastify';
import {
  parsePositiveInt,
  validateAdminQuery,
  validateCreateBook,
  validateUpdateBook,
} from '../lib/validation';
import {
  createBook,
  getBookById,
  getPublicShowcase,
  listBooksAdmin,
  listSpecialties,
  softDeleteBook,
  updateBook,
} from '../services/book.service';
import {
  AssetValidationError,
  MAX_COVER_IMAGE_BYTES,
  MAX_SAMPLE_PDF_BYTES,
  saveCoverImage,
  saveSamplePdf,
} from '../services/storage.service';

function handlePgError(err: any, reply: FastifyReply) {
  if (err?.code === '23503') {
    return reply.code(400).send({
      success: false,
      message: 'Invalid specialty_id: referenced specialty does not exist',
    });
  }
  if (err?.code === '23514') {
    return reply.code(400).send({
      success: false,
      message: `Database validation failed: ${err.constraint || err.message}`,
    });
  }
  throw err;
}

export async function getSpecialtiesHandler(_request: FastifyRequest, reply: FastifyReply) {
  const specialties = await listSpecialties();
  return reply.send({ success: true, data: specialties });
}

export async function getShowcaseHandler(_request: FastifyRequest, reply: FastifyReply) {
  const showcase = await getPublicShowcase();
  return reply.send({ success: true, data: showcase });
}

export async function listBooksAdminHandler(request: FastifyRequest, reply: FastifyReply) {
  const check = validateAdminQuery(request.query);
  if (!check.valid || !check.data) {
    return reply.code(400).send({ success: false, errors: check.errors });
  }

  const result = await listBooksAdmin(check.data);
  return reply.send({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
}

export async function getBookAdminHandler(request: FastifyRequest, reply: FastifyReply) {
  const id = parsePositiveInt((request.params as { id?: string }).id);
  if (id === null) {
    return reply.code(400).send({ success: false, message: 'Invalid book id' });
  }

  const book = await getBookById(id);
  if (!book) {
    return reply.code(404).send({ success: false, message: 'Book not found' });
  }

  return reply.send({ success: true, data: book });
}

export async function createBookHandler(request: FastifyRequest, reply: FastifyReply) {
  const check = validateCreateBook(request.body);
  if (!check.valid || !check.data) {
    return reply.code(400).send({ success: false, errors: check.errors });
  }

  try {
    const created = await createBook(check.data);
    return reply.code(201).send({ success: true, data: created });
  } catch (err) {
    return handlePgError(err, reply);
  }
}

export async function updateBookHandler(request: FastifyRequest, reply: FastifyReply) {
  const id = parsePositiveInt((request.params as { id?: string }).id);
  if (id === null) {
    return reply.code(400).send({ success: false, message: 'Invalid book id' });
  }

  const check = validateUpdateBook(request.body);
  if (!check.valid || !check.data) {
    return reply.code(400).send({ success: false, errors: check.errors });
  }

  try {
    const updated = await updateBook(id, check.data);
    if (!updated) {
      return reply.code(404).send({ success: false, message: 'Book not found' });
    }
    return reply.send({ success: true, data: updated });
  } catch (err) {
    return handlePgError(err, reply);
  }
}

export async function deleteBookHandler(request: FastifyRequest, reply: FastifyReply) {
  const id = parsePositiveInt((request.params as { id?: string }).id);
  if (id === null) {
    return reply.code(400).send({ success: false, message: 'Invalid book id' });
  }

  const deleted = await softDeleteBook(id);
  if (!deleted) {
    return reply.code(404).send({ success: false, message: 'Book not found' });
  }

  return reply.send({
    success: true,
    message: 'Book soft-deleted successfully',
    data: deleted,
  });
}

async function readUploadedFile(request: FastifyRequest, maxBytes: number) {
  const file = await request.file({ limits: { fileSize: maxBytes } });
  if (!file) {
    throw new AssetValidationError('No file provided in multipart request', 400);
  }
  const buffer = await file.toBuffer();
  return { buffer, mimeType: file.mimetype, filename: file.filename };
}

export async function uploadCoverHandler(request: FastifyRequest, reply: FastifyReply) {
  const id = parsePositiveInt((request.params as { id?: string }).id);
  if (id === null) {
    return reply.code(400).send({ success: false, message: 'Invalid book id' });
  }

  const existing = await getBookById(id);
  if (!existing) {
    return reply.code(404).send({ success: false, message: 'Book not found' });
  }

  try {
    const file = await readUploadedFile(request, MAX_COVER_IMAGE_BYTES);
    const saved = await saveCoverImage(file.buffer, file.mimeType, file.filename);
    const updated = await updateBook(id, { cover_image_url: saved.url });
    return reply.send({ success: true, asset: saved, data: updated });
  } catch (err: any) {
    if (err instanceof AssetValidationError) {
      return reply.code(err.statusCode).send({ success: false, message: err.message });
    }
    if (err?.code === 'FST_REQ_FILE_TOO_LARGE') {
      return reply.code(413).send({
        success: false,
        message: 'Cover image exceeds maximum allowed size of 5MB',
      });
    }
    throw err;
  }
}

export async function uploadSamplePdfHandler(request: FastifyRequest, reply: FastifyReply) {
  const id = parsePositiveInt((request.params as { id?: string }).id);
  if (id === null) {
    return reply.code(400).send({ success: false, message: 'Invalid book id' });
  }

  const existing = await getBookById(id);
  if (!existing) {
    return reply.code(404).send({ success: false, message: 'Book not found' });
  }

  try {
    const file = await readUploadedFile(request, MAX_SAMPLE_PDF_BYTES);
    const saved = await saveSamplePdf(file.buffer, file.mimeType, file.filename);
    const updated = await updateBook(id, { sample_pdf_url: saved.url });
    return reply.send({ success: true, asset: saved, data: updated });
  } catch (err: any) {
    if (err instanceof AssetValidationError) {
      return reply.code(err.statusCode).send({ success: false, message: err.message });
    }
    if (err?.code === 'FST_REQ_FILE_TOO_LARGE') {
      return reply.code(413).send({
        success: false,
        message: 'Sample PDF exceeds maximum allowed size of 15MB',
      });
    }
    throw err;
  }
}
