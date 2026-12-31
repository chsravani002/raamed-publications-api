
import { FastifyPluginAsync } from 'fastify';

const healthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/health', async () => {
    return {
      success: true,
      message: 'Raamed Publications API is running',
    };
  });
};

export default healthRoutes;
