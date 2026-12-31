import dotenv from 'dotenv';
import app from './app';
import { testDatabaseConnection } from './db';

dotenv.config();

const start = async () => {
  try {
    // Test PostgreSQL connection
    await testDatabaseConnection();

    // Start Fastify server
    await app.listen({
      port: Number(process.env.PORT) || 3000,
      host: '0.0.0.0',
    });

  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
};

start();