import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import healthRoutes from './app/routes/health.routes';
import bookRoutes from './app/routes/book.routes';

const app = Fastify({
  logger: true,
});

app.register(multipart, {
  limits: {
    files: 1,
    fileSize: 15 * 1024 * 1024, // global cap; cover route enforces stricter 5MB limit
  },
});

app.register(healthRoutes);
app.register(bookRoutes);

export default app;
