import express from 'express';
import mergeRoutes from './merge.routes.js';
import progressRoutes from './progress.routes.js';

const router = express.Router();

/**
 * Configura y monta todas las rutas de la aplicación
 * @param {express.Application} app - Instancia de Express
 */
export function setupRoutes(app) {
  // Montar rutas
  app.use('/merge', mergeRoutes);
  app.use('/progress', progressRoutes);
  
  // Ruta raíz opcional
  app.get('/', (req, res) => {
    res.json({
      message: 'Banks CSV Merge API',
      endpoints: {
        merge: 'POST /merge',
        progress: 'GET /progress',
        docs: 'GET /api-docs'
      }
    });
  });
}

