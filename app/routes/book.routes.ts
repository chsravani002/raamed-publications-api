import { FastifyPluginAsync } from 'fastify';
import {
  createBookHandler,
  deleteBookHandler,
  getBookAdminHandler,
  getShowcaseHandler,
  getSpecialtiesHandler,
  listBooksAdminHandler,
  updateBookHandler,
  uploadCoverHandler,
  uploadSamplePdfHandler,
} from '../controllers/book.controller';
import { requireAdmin } from '../lib/auth';

const bookRoutes: FastifyPluginAsync = async (fastify) => {

  fastify.get('/specialties', getSpecialtiesHandler);
  fastify.get('/books/showcase', getShowcaseHandler);

  fastify.register(async (adminApp) => {
    adminApp.addHook('preHandler', requireAdmin);

    adminApp.get('/books', listBooksAdminHandler);
    adminApp.get('/books/:id', getBookAdminHandler);
    adminApp.post('/books', createBookHandler);
    adminApp.patch('/books/:id', updateBookHandler);
    adminApp.delete('/books/:id', deleteBookHandler);
    adminApp.post('/books/:id/cover', uploadCoverHandler);
    adminApp.post('/books/:id/sample-pdf', uploadSamplePdfHandler);
  }, { prefix: '/admin' });
};

export default bookRoutes;
