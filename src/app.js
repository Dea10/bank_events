import express from 'express';
import { setupSwagger } from '../docs/swagger.js';
import { setupRoutes } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { info } from '../logger.js';

/**
 * Crea y configura la aplicación Express
 * @returns {express.Application} Aplicación Express configurada
 */
export function createApp() {
  const app = express();
  
  // Middleware para parsear JSON
  app.use(express.json());
  
  // Configurar Swagger
  setupSwagger(app);
  
  // Configurar rutas
  setupRoutes(app);
  
  // Middleware para rutas no encontradas (debe ir antes del error handler)
  app.use(notFoundHandler);
  
  // Middleware de manejo de errores (debe ser el último)
  app.use(errorHandler);
  
  return app;
}

